import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { Prisma } from '../../../../prisma/index.js';
import { bioshaNewsFilter } from '../../Biosha/Service/bioshaNews.service.js';
import { clanWarNewsFilter } from '../../Clan/Service/clanWarNews.service.js';
import { prisma } from '../../prisma.js';
import { wandDuelNewsFilter } from '../../WandDuel/Service/wandDuelNews.service.js';
import { editorialCommand, type EditorialLanguage, editorialLanguage } from '../Schema/officialNews.schema.js';
import { clanChampionshipNewsFilter } from '../Service/clanChampionshipNews.service.js';
import type { OfficialEventSources } from '../Service/officialEventNews.catalog.js';
import { officialEventNewsFilter } from '../Service/officialEventNews.service.js';
import { newsImageByteLimit, normalizeNewsImage, uploadedNewsImageJoin } from '../Service/officialNewsImage.service.js';
import { officialNewsThumbnail } from '../Service/officialNewsThumbnail.js';

const command = editorialCommand.refine(change => {
	if (change.action !== 'poll') return ['create', 'translation', 'publish'].includes(change.action);
	return editorialLanguage.options.every(lang => {
		const count = change.options.filter(option => option[lang] !== undefined).length;
		return count === 0 || count === change.options.length;
	});
});
const pathId = z.coerce.number().int().positive().max(2_147_483_647);
const expectedRevision = z.coerce.number().int().nonnegative().max(2_147_483_647);
type EditorArticle = {
	id: number;
	slug: string;
	revision: number;
	category: string;
	isPublished: boolean;
	publishedAt: Date | null;
	coverRevision?: number | null;
	hasImage: boolean;
	translations: { lang: string; title: string; content: string }[];
	poll: { endAt: string; editable: boolean; options: Partial<Record<EditorialLanguage, string>>[] } | null;
};

export async function gameNewsEditorRoutes(app: FastifyInstance, { sources }: { sources: OfficialEventSources }) {
	const routes = app.withTypeProvider<ZodTypeProvider>();
	const secured = { preHandler: app.authenticate };
	const visible = Prisma.sql`(o."newsId" IS NOT NULL OR (
		n."isPublished" AND n."publishedAt" <= CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
		AND (${officialEventNewsFilter(sources)} OR ${clanChampionshipNewsFilter} OR ${bioshaNewsFilter} OR ${wandDuelNewsFilter} OR ${clanWarNewsFilter})
	))`;
	app.addHook('onRequest', async (_req, reply) => {
		reply.header('Cache-Control', 'private, no-store');
	});

	async function allowed(playerId: string) {
		const [schema] = await prisma.$queryRaw<{ ready: boolean }[]>`
			SELECT to_regclass('public.game_event_news_revision') IS NOT NULL AS ready`;
		if (!schema.ready) return false;
		const [grant] = await prisma.$queryRaw<{ allowed: boolean }[]>`
			SELECT EXISTS (SELECT FROM public.game_administrator WHERE "playerId" = ${playerId}::uuid) AS allowed`;
		return grant.allowed;
	}

	async function editable(id: number) {
		const [article] = await prisma.$queryRaw<{ id: number }[]>`
			SELECT n.id FROM public.news n LEFT JOIN public."OfficialNews" o ON o."newsId" = n.id
			WHERE n.id = ${id} AND ${visible}`;
		return !!article;
	}

	routes.get('/access', secured, async req => {
		const access = await allowed(req.user.id);
		return { allowed: access, ready: access };
	});

	routes.get(
		'/articles',
		{
			...secured,
			schema: { querystring: z.object({ before: pathId.optional(), lang: editorialLanguage.default('ES') }) }
		},
		async (req, reply) => {
			if (!(await allowed(req.user.id))) return reply.code(403).send();
			return prisma.$queryRaw<(Omit<EditorArticle, 'translations' | 'poll' | 'hasImage'> & { listTitle: string })[]>`
				SELECT n.id, n.slug, n."isPublished", n."publishedAt", COALESCE(o.category, 'event') AS category,
					COALESCE(o.revision, r.revision, 0) AS revision, COALESCE(t.title, n.slug) AS "listTitle"
				FROM public.news n
				LEFT JOIN public."OfficialNews" o ON o."newsId" = n.id
				LEFT JOIN public.game_event_news_revision r ON r."newsId" = n.id
				LEFT JOIN public.news_translations t ON t."newsId" = n.id AND t.lang = ${req.query.lang}::public."Language"
				WHERE (${req.query.before ?? null}::integer IS NULL OR n.id < ${req.query.before ?? null}::integer)
				  AND ${visible}
				ORDER BY n.id DESC LIMIT 30`;
		}
	);

	routes.get('/articles/:id', { ...secured, schema: { params: z.object({ id: pathId }) } }, async (req, reply) => {
		if (!(await allowed(req.user.id))) return reply.code(403).send();
		const [article] = await prisma.$queryRaw<EditorArticle[]>`
				SELECT n.id, n.slug, n."isPublished", n."publishedAt", COALESCE(o.category, 'event') AS category,
					COALESCE(o.revision, r.revision, 0) AS revision,
					CASE WHEN ${clanChampionshipNewsFilter} THEN COALESCE((SELECT revision FROM public.game_news_cover WHERE "newsId"=n.id),0) END AS "coverRevision", (uploaded.digest IS NOT NULL OR (${officialNewsThumbnail}) IS NOT NULL) AS "hasImage",
					COALESCE((SELECT jsonb_agg(jsonb_build_object('lang', t.lang, 'title', t.title, 'content', t.content))
						FROM public.news_translations t WHERE t."newsId" = n.id), '[]'::jsonb) AS translations,
					(SELECT jsonb_build_object(
						'endAt', to_char(p."endAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
						'editable', NOT n."isPublished" AND NOT EXISTS (SELECT FROM public.poll_votes v WHERE v."pollId" = p.id),
						'options', COALESCE((
							SELECT jsonb_agg(COALESCE((
								SELECT jsonb_object_agg(t.lang, t.label) FROM public.poll_option_translations t WHERE t."pollOptionId" = opt.id
							), '{}'::jsonb) ORDER BY opt."sortOrder")
							FROM public.poll_options opt WHERE opt."pollId" = p.id
						), '[]'::jsonb)
					) FROM public.polls p WHERE p."newsId" = n.id) AS poll
				FROM public.news n
				LEFT JOIN public."OfficialNews" o ON o."newsId" = n.id
				LEFT JOIN public.game_event_news_revision r ON r."newsId" = n.id
				${uploadedNewsImageJoin}
				WHERE n.id = ${req.params.id} AND ${visible}`;
		if (!article) return reply.code(404).send();
		return article;
	});

	routes.post('/command', { ...secured, schema: { body: z.strictObject({ change: command }) } }, async (req, reply) => {
		if (!(await allowed(req.user.id))) return reply.code(403).send();
		const { change } = req.body;
		if ((change.action === 'translation' || change.action === 'poll') && !(await editable(change.id))) {
			return reply.code(404).send();
		}
		const player = req.user.id;
		const serialized = JSON.stringify(change);
		const operation =
			change.action === 'poll'
				? Prisma.sql`public.apply_game_news_poll(${player}::uuid, ${serialized}::jsonb)`
				: Prisma.sql`public.apply_game_news_edit_session(${player}::uuid, ${serialized}::jsonb)`;
		const [result] = await prisma.$queryRaw<{ change: { id: number; revision: number } | null }[]>`
				SELECT ${operation} AS change`;
		if (!result.change) return reply.code(409).send();
		return result.change;
	});

	routes.get(
		'/articles/:id/image',
		{ ...secured, schema: { params: z.object({ id: pathId }) } },
		async (req, reply) => {
			if (!(await allowed(req.user.id))) return reply.code(403).send();
			const [article] = await prisma.$queryRaw<{ image: Uint8Array }[]>`
			SELECT COALESCE(uploaded.image, n.image) AS image
			FROM public.news n LEFT JOIN public."OfficialNews" o ON o."newsId" = n.id
			${uploadedNewsImageJoin}
			WHERE n.id = ${req.params.id} AND ${visible}
			AND (uploaded.digest IS NOT NULL OR (${officialNewsThumbnail}) IS NOT NULL)`;
			if (!article) return reply.code(404).send();
			return reply.type('image/webp').header('X-Content-Type-Options', 'nosniff').send(Buffer.from(article.image));
		}
	);

	for (const kind of ['image', 'cover'] as const)
		routes.put(
			'/articles/:id/' + kind,
			{
				...secured,
				config: { rateLimit: { max: 12, timeWindow: '1 minute' } },
				schema: { params: z.object({ id: pathId }), querystring: z.object({ revision: expectedRevision }) }
			},
			async (req, reply) => {
				if (!(await allowed(req.user.id))) return reply.code(403).send();
				const { id } = req.params;
				if (!(await editable(id))) return reply.code(404).send();
				if (!req.isMultipart()) return reply.code(415).send();
				const part = await req.file({ limits: { files: 1, parts: 1, fileSize: newsImageByteLimit } });
				if (!part) return reply.code(400).send();
				const input = await part.toBuffer();
				if (part.file.truncated) return reply.code(413).send();
				if (part.fieldname !== 'image') return reply.code(400).send();
				const normalized = await normalizeNewsImage(input, kind === 'cover');
				if (!normalized) return reply.code(415).send();
				if (kind === 'cover') {
					const [row] = await prisma.$queryRaw<{ revision: number }[]>`
 INSERT INTO public.game_news_cover ("newsId",image,revision,"updatedBy")
 SELECT n.id, ${normalized}::bytea, 1, ${req.user.id}::uuid FROM public.news n
 WHERE n.id=${id} AND ${clanChampionshipNewsFilter} AND n."isPublished"
 AND n."publishedAt" <= CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
 AND EXISTS (SELECT FROM public.game_administrator WHERE "playerId"=${req.user.id}::uuid)
 AND (${req.query.revision}::integer=0 OR EXISTS(SELECT FROM public.game_news_cover WHERE "newsId"=n.id))
 ON CONFLICT ("newsId") DO UPDATE SET image=EXCLUDED.image, revision=game_news_cover.revision+1,
 "updatedBy"=EXCLUDED."updatedBy","updatedAt"=now()
 WHERE game_news_cover.revision=${req.query.revision}
 RETURNING revision`;
					if (!row) return reply.code(409).send();
					return row;
				}
				const [result] = await prisma.$queryRaw<{ change: { id: number; revision: number } | null }[]>`
   SELECT public.attach_game_news_image(${req.user.id}::uuid, ${id}::integer,
				${req.query.revision}::integer, ${normalized}::bytea) AS change`;
				if (!result.change) return reply.code(409).send();
				return result.change;
			}
		);
}
