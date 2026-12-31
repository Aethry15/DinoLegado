import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../prisma.js';
import { forumMessageParamSchema } from '../Schema/forum.schema.js';
import { resources } from './translationBudget.js';
import { type ForumLanguage, translateText } from './translateText.js';

export const translationBody = z
	.object({ lang: z.enum(['es', 'fr', 'en', 'de']), poll: z.boolean().optional() })
	.strict();
const pending = new Map<string, { result: Promise<string | null>; preview?: string; promote?: () => void }>();

function sourceHash(content: string) {
	return createHash('sha256').update('glossary-v1:').update(content).digest('hex');
}
async function cachedBody(messageId: number, lang: ForumLanguage, hash: string) {
	const [cached] = await prisma.$queryRaw<
		{ body: string }[]
	>`SELECT body FROM public.forum_translation WHERE "messageId"=${messageId} AND lang=${lang} AND source_hash=${hash}`;
	return cached?.body;
}
export async function translateMessage(req: FastifyRequest, reply: FastifyReply) {
	reply.header('Cache-Control', 'private, no-store');
	const { topicId, messageId } = forumMessageParamSchema.parse(req.params);
	const { lang, poll } = translationBody.parse(req.body);
	const visible = { id: messageId, topicId, deletedAt: null, topic: { deletedAt: null } };
	const message = await prisma.forumMessage.findFirst({ where: visible, select: { content: true, authorName: true } });
	if (!message) return reply.code(404).send();
	const original = message.content;
	const hash = sourceHash(original);
	const cached = await cachedBody(messageId, lang, hash);
	if (cached !== undefined) return reply.send({ original, content: cached });
	lastRequest = Date.now();
	const key = [messageId, hash, lang].join(':');
	let work = pending.get(key);
	work?.promote?.();
	let firstPreview: Promise<undefined> | undefined;
	if (!work) {
		if (poll) {
			const completed = await cachedBody(messageId, lang, hash);
			return completed === undefined ? reply.code(503).send() : reply.send({ original, content: completed });
		}
		if (pending.size >= 3) return reply.code(429).send();
		let notify!: () => void;
		firstPreview = new Promise<undefined>(resolve => {
			notify = () => resolve(undefined);
		});
		const job: { result: Promise<string | null>; preview?: string } = {
			// Register before the second read. A prior job may have committed and
			// left pending while the first cache query was in flight.
			result: cachedBody(messageId, lang, hash)
				.then(async hit => {
					if (hit !== undefined) return hit;
					const content = await translateText(
						original,
						lang,
						preview => {
							job.preview = preview;
							notify();
						},
						messageId,
						false,
						message.authorName ?? ''
					);
					// Never hold a database connection while waiting for the translator.
					const written = await saveTranslation(messageId, topicId, lang, original, hash, content);
					return written ? content : null;
				})
				.finally(() => pending.delete(key))
		};
		work = job;
		pending.set(key, work);
	}

	// Return control to the reader while long posts are being translated.
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const content = await Promise.race([
			work.result,
			...(firstPreview ? [firstPreview] : []),
			new Promise<undefined>(resolve => {
				timer = setTimeout(() => resolve(undefined), 3500);
			})
		]);
		if (content === undefined)
			return reply
				.code(202)
				.send(work.preview ? { pending: true, original, preview: work.preview } : { pending: true });
		if (content === null) return reply.code(409).send();
		return reply.send({ original, content });
	} catch {
		return reply.code(503).send();
	} finally {
		clearTimeout(timer);
	}
}

async function saveTranslation(
	messageId: number,
	topicId: number,
	lang: ForumLanguage,
	original: string,
	hash: string,
	content: string
) {
	const written = await prisma.$executeRaw`
 INSERT INTO public.forum_translation ("messageId",lang,source_hash,body)
 SELECT m.id, ${lang}, ${hash}, ${content} FROM public.forum_message m
 JOIN public.forum_topic t ON t.id=m."topicId"
 WHERE m.id=${messageId} AND t.id=${topicId} AND m.content=${original}
 AND m."deletedAt" IS NULL AND t."deletedAt" IS NULL
 FOR SHARE OF m
 ON CONFLICT ("messageId",lang) DO UPDATE SET source_hash=excluded.source_hash, body=excluded.body`;

	return written;
}

let warming = false;
let lastRequest = Date.now();
export async function warmRecentTranslation() {
	if (warming || pending.size || Date.now() - lastRequest < 120000 || resources.budget() !== 3) return;
	warming = true;
	try {
		// Bound the scan to recent IDs, even on forums with years of history.
		const [item] = await prisma.$queryRaw<
			{ id: number; topicId: number; content: string; authorName: string; lang: ForumLanguage }[]
		>`
 WITH recent AS (SELECT id,"topicId",content,"authorName","updatedAt","deletedAt" FROM public.forum_message ORDER BY id DESC LIMIT 25)
 SELECT m.id,m."topicId",m.content,m."authorName",l.lang FROM recent m
 JOIN public.forum_topic t ON t.id=m."topicId"
 CROSS JOIN (VALUES ('fr'),('de'),('en'),('es')) AS l(lang)
 WHERE m."deletedAt" IS NULL AND t."deletedAt" IS NULL
 AND m."updatedAt">now()-interval '1 day' AND char_length(m.content)>=1200
 AND NOT EXISTS (SELECT 1 FROM public.forum_translation c WHERE c."messageId"=m.id AND c.lang=l.lang AND c.source_hash=encode(sha256(convert_to('glossary-v1:'||m.content,'UTF8')),'hex'))
 ORDER BY m.id DESC,l.lang LIMIT 1`;
		if (!item || pending.size || Date.now() - lastRequest < 120000) return;
		const hash = sourceHash(item.content);
		const key = [item.id, hash, item.lang].join(':');
		let speculative = true;
		const result = translateText(item.content, item.lang, undefined, item.id, () => speculative, item.authorName ?? '')
			.then(async content => {
				return (await saveTranslation(item.id, item.topicId, item.lang, item.content, hash, content)) ? content : null;
			})
			.finally(() => pending.delete(key));
		pending.set(key, {
			result,
			promote: () => {
				speculative = false;
			}
		});
		await result;
	} finally {
		warming = false;
	}
}
