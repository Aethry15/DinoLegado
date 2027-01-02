import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import type { NewsType } from '@dinorpg/core/models/news/news.js';

import { bioshaNewsFilter } from '../../Biosha/Service/bioshaNews.service.js';
import { clanWarNewsFilter } from '../../Clan/Service/clanWarNews.service.js';
import { prisma } from '../../prisma.js';
import { wandDuelNewsFilter } from '../../WandDuel/Service/wandDuelNews.service.js';
import type { EditorialLanguage } from '../Schema/officialNews.schema.js';
import { clanChampionshipNewsFilter } from './clanChampionshipNews.service.js';
import type { OfficialEventSources } from './officialEventNews.catalog.js';
import { officialEventNewsFilter } from './officialEventNews.service.js';
import { uploadedNewsImageJoin } from './officialNewsImage.service.js';
import { type OfficialNewsThumbnail, officialNewsThumbnail } from './officialNewsThumbnail.js';

const christmasImages = {
	start: '51a253d7bc616c4c21d4e07f513d4e6a4e8bbe3fc16a969b6d38848a58300f45',
	end: '2198fb62cf7cf5476f0a8e19e3428c499f20aded65cb8041abfe62835f459397'
} as const;

export function christmasImage(type: string, slug: string) {
	if (type !== 'event_christmas') return null;
	const phase = /^official-event-christmas-(start|end)-[0-9]{4}$/.exec(slug)?.[1];
	return phase === 'start' || phase === 'end' ? { phase, digest: christmasImages[phase] } : null;
}

type Published = {
	slug: string;
	id: number;
	type: NewsType;
	createdAt: Date;
	category: string;
	title: string;
	content: string;
	publishedAt: Date;
	likes: number;
	likedByMe: boolean;
	thumbnail: OfficialNewsThumbnail | null;
	coverRevision: number | null;
	imageVersion: string | null;
};
const GUEST_VOTER = '00000000-0000-0000-0000-000000000000';

export function listOfficialNews(
	page: number,
	lang: EditorialLanguage,
	sources: OfficialEventSources,
	userId?: string
) {
	return prisma.$transaction(
		async tx => {
			const articles = await tx.$queryRaw<Published[]>`
			SELECT n.id, n.slug, n.type, n."createdAt", COALESCE(o.category, 'event') AS category, t.title, t.content, n."publishedAt",
				CASE WHEN o."newsId" IS NOT NULL OR ${clanChampionshipNewsFilter} THEN (${officialNewsThumbnail}) END AS thumbnail,
				(SELECT revision FROM public.game_news_cover WHERE "newsId" = n.id) AS "coverRevision",
 encode(uploaded.digest, 'hex') AS "imageVersion",
				(SELECT count(*)::int FROM news_likes l WHERE l."newsId" = n.id) AS likes,
				EXISTS (SELECT 1 FROM news_likes l WHERE l."newsId" = n.id AND l."userId" = ${userId ?? null}::uuid) AS "likedByMe"
			FROM news n LEFT JOIN "OfficialNews" o ON n.id = o."newsId"
			${uploadedNewsImageJoin}
			JOIN news_translations t ON t."newsId" = n.id AND t.lang = ${lang}::"Language"
			WHERE n."isPublished" AND n."publishedAt" <= CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
			AND (o."newsId" IS NOT NULL OR ${officialEventNewsFilter(sources)} OR ${clanChampionshipNewsFilter} OR ${bioshaNewsFilter} OR ${wandDuelNewsFilter} OR ${clanWarNewsFilter})
			-- Place the December announcement immediately above update #4 only when both are visible.
			-- This runs before pagination and leaves publication timestamps unchanged.
			ORDER BY CASE WHEN n.slug = 'campeonato-de-clanes-2026-12' THEN
				GREATEST(n."publishedAt", MAX(n."publishedAt") FILTER (WHERE n.id = 4 AND o.category = 'update') OVER ())
				ELSE n."publishedAt" END DESC,
				(n.slug = 'campeonato-de-clanes-2026-12') DESC, n.id DESC
			LIMIT 10 OFFSET ${(page - 1) * 10}`;
			if (!articles.length) return [];
			const polls = await tx.poll.findMany({
				where: { newsId: { in: articles.map(article => article.id) } },
				select: {
					id: true,
					newsId: true,
					endAt: true,
					isActive: true,
					votes: { where: { userId: userId ?? GUEST_VOTER }, select: { pollOptionId: true } },
					options: {
						orderBy: { sortOrder: 'asc' },
						select: {
							id: true,
							translations: { where: { lang }, select: { label: true } },
							_count: { select: { votes: true } }
						}
					}
				}
			});
			const byArticle = new Map(
				polls
					.filter(poll => poll.options.length >= 2 && poll.options.every(option => option.translations.length))
					.map(poll => [
						poll.newsId,
						{
							id: poll.id,
							endAt: poll.endAt,
							isActive: poll.isActive && poll.endAt > new Date(),
							myVoteOptionId: poll.votes[0]?.pollOptionId ?? null,
							options: poll.options.map(option => ({
								id: option.id,
								label: option.translations[0].label,
								votes: option._count.votes
							}))
						}
					])
			);
			return articles.map(({ slug, ...article }) => ({
				...article,
				imageVersion: article.imageVersion ?? christmasImage(article.type, slug)?.digest ?? null,
				poll: byArticle.get(article.id) ?? null
			}));
		},
		{ isolationLevel: 'RepeatableRead' }
	);
}

export async function getPublicNewsImage(id: number, sources: OfficialEventSources) {
	const [article] = await prisma.$queryRaw<
		{ image: Uint8Array | null; version: string | null; slug: string; type: string }[]
	>`
		SELECT n.slug, n.type, uploaded.image, encode(uploaded.digest, 'hex') AS version FROM public.news n LEFT JOIN public."OfficialNews" o ON o."newsId" = n.id
		${uploadedNewsImageJoin}
		WHERE n.id = ${id} AND n."isPublished" AND n."publishedAt" <= CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
		AND (uploaded.digest IS NOT NULL OR n.type = 'event_christmas')
		AND (o."newsId" IS NOT NULL OR ${officialEventNewsFilter(sources)} OR ${clanChampionshipNewsFilter} OR ${bioshaNewsFilter} OR ${wandDuelNewsFilter} OR ${clanWarNewsFilter})
	`;
	if (!article) return undefined;
	if (article.image) return { image: article.image, version: article.version };
	const fallback = christmasImage(article.type, article.slug);
	if (!fallback) return undefined;
	const image = await readFile(
		new URL(`../../../../client/src/assets/news/christmas-${fallback.phase}.webp`, import.meta.url)
	);
	if (createHash('sha256').update(image).digest('hex') !== fallback.digest)
		throw new Error('Invalid Christmas thumbnail');
	return { image, version: fallback.digest };
}

export function setOfficialNewsLike(newsId: number, userId: string, liked: boolean, sources: OfficialEventSources) {
	return prisma.$transaction(async tx => {
		const [article] = await tx.$queryRaw<{ id: number }[]>`
			SELECT n.id FROM news n LEFT JOIN "OfficialNews" o ON n.id = o."newsId"
			WHERE n.id = ${newsId} AND n."isPublished" AND n."publishedAt" <= clock_timestamp() AT TIME ZONE 'UTC'
			AND (o."newsId" IS NOT NULL OR ${officialEventNewsFilter(sources)} OR ${clanChampionshipNewsFilter} OR ${bioshaNewsFilter} OR ${wandDuelNewsFilter} OR ${clanWarNewsFilter})
			FOR SHARE OF n`;
		if (!article) return null;

		const reaction = { newsId, userId };
		if (liked) {
			await tx.newsLike.createMany({ data: reaction, skipDuplicates: true });
		} else {
			await tx.newsLike.deleteMany({ where: reaction });
		}
		return { newsId, likes: await tx.newsLike.count({ where: { newsId } }), likedByMe: liked };
	});
}

export function voteOfficialNews(
	pollId: number,
	optionId: number,
	userId: string,
	lang: EditorialLanguage,
	sources: OfficialEventSources = []
) {
	return prisma.$transaction(async tx => {
		const [article] = await tx.$queryRaw<{ id: number }[]>`
			SELECT n.id FROM polls p JOIN news n ON n.id = p."newsId" LEFT JOIN "OfficialNews" o ON o."newsId" = n.id
			WHERE p.id = ${pollId} AND n."isPublished" AND n."publishedAt" <= clock_timestamp() AT TIME ZONE 'UTC'
			AND (o."newsId" IS NOT NULL OR ${officialEventNewsFilter(sources)} OR ${clanChampionshipNewsFilter})
			AND EXISTS (SELECT 1 FROM news_translations t WHERE t."newsId" = n.id AND t.lang = ${lang}::"Language")
			FOR UPDATE OF n`;
		if (!article) return false;
		const [poll] = await tx.$queryRaw<{ eligible: boolean }[]>`SELECT EXISTS (
			SELECT 1 FROM polls p JOIN poll_options option ON option."pollId" = p.id
			WHERE p.id = ${pollId} AND option.id = ${optionId} AND p."isActive" AND p."endAt" > clock_timestamp() AT TIME ZONE 'UTC'
			AND NOT EXISTS (SELECT 1 FROM poll_options o WHERE o."pollId" = p.id AND NOT EXISTS (
				SELECT 1 FROM poll_option_translations t WHERE t."pollOptionId" = o.id AND t.lang = ${lang}::"Language"
			))) AS eligible`;
		if (!poll.eligible) return false;
		await tx.pollVote.upsert({
			where: { unique_user_vote_per_poll: { pollId, userId } },
			create: { pollId, pollOptionId: optionId, userId },
			update: { pollOptionId: optionId, votedAt: new Date() }
		});
		return true;
	});
}

export async function getPublicNewsCover(id: number) {
	const [row] = await prisma.$queryRaw<{ image: Uint8Array; revision: number }[]>`
 SELECT c.image, c.revision FROM public.news n JOIN public.game_news_cover c ON c."newsId" = n.id
 WHERE n.id = ${id} AND n."isPublished" AND n."publishedAt" <= CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
 AND ${clanChampionshipNewsFilter}`;
	return row;
}
