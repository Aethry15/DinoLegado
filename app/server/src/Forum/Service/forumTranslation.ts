import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../prisma.js';
import { forumMessageParamSchema } from '../Schema/forum.schema.js';
import { translateText } from './translateText.js';

export const translationBody = z
	.object({ lang: z.enum(['es', 'fr', 'en', 'de']), poll: z.boolean().optional() })
	.strict();
const pending = new Map<string, { result: Promise<string | null>; preview?: string }>();

export async function translateMessage(req: FastifyRequest, reply: FastifyReply) {
	reply.header('Cache-Control', 'private, no-store');
	const { topicId, messageId } = forumMessageParamSchema.parse(req.params);
	const { lang, poll } = translationBody.parse(req.body);
	const visible = { id: messageId, topicId, deletedAt: null, topic: { deletedAt: null } };
	const message = await prisma.forumMessage.findFirst({ where: visible, select: { content: true } });
	if (!message) return reply.code(404).send();
	const original = message.content;
	const hash = createHash('sha256').update(original).digest('hex');
	const [cached] = await prisma.$queryRaw<{ body: string }[]>`
 SELECT body FROM public.forum_translation
 WHERE "messageId"=${messageId} AND lang=${lang} AND source_hash=${hash}`;
	if (cached) return reply.send({ original, content: cached.body });
	const key = [messageId, hash, lang].join(':');
	let work = pending.get(key);
	let firstPreview: Promise<undefined> | undefined;
	if (!work) {
		if (poll) return reply.code(503).send();
		if (pending.size >= 3) return reply.code(429).send();
		let notify!: () => void;
		firstPreview = new Promise<undefined>(resolve => {
			notify = () => resolve(undefined);
		});
		const job: { result: Promise<string | null>; preview?: string } = {
			result: translateText(original, lang, preview => {
				job.preview = preview;
				notify();
			})
				.then(async content => {
					// Never hold a database connection while waiting for the translator.
					const written = await prisma.$executeRaw`
 INSERT INTO public.forum_translation ("messageId",lang,source_hash,body)
 SELECT m.id, ${lang}, ${hash}, ${content} FROM public.forum_message m
 JOIN public.forum_topic t ON t.id=m."topicId"
 WHERE m.id=${messageId} AND t.id=${topicId} AND m.content=${original}
 AND m."deletedAt" IS NULL AND t."deletedAt" IS NULL
 FOR SHARE OF m
 ON CONFLICT ("messageId",lang) DO UPDATE SET source_hash=excluded.source_hash, body=excluded.body`;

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
