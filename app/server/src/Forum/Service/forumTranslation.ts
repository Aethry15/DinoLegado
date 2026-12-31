import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../prisma.js';
import { forumMessageParamSchema } from '../Schema/forum.schema.js';
import { translateText } from './translateText.js';

export const translationBody = z.object({ lang: z.enum(['es', 'fr', 'en', 'de']) }).strict();
const pending = new Map<string, Promise<string>>();

export async function translateMessage(req: FastifyRequest, reply: FastifyReply) {
	reply.header('Cache-Control', 'private, no-store');
	const { topicId, messageId } = forumMessageParamSchema.parse(req.params);
	const { lang } = translationBody.parse(req.body);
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
	if (!work) {
		if (pending.size >= 3) return reply.code(429).send();
		work = translateText(original, lang).finally(() => pending.delete(key));
		pending.set(key, work);
	}
	const content = await work.catch(() => null);
	if (content === null) return reply.code(503).send();
	// Never hold a database connection while waiting for the translator.
	const written = await prisma.$executeRaw`
 INSERT INTO public.forum_translation ("messageId",lang,source_hash,body)
 SELECT m.id, ${lang}, ${hash}, ${content} FROM public.forum_message m
 JOIN public.forum_topic t ON t.id=m."topicId"
 WHERE m.id=${messageId} AND t.id=${topicId} AND m.content=${original}
 AND m."deletedAt" IS NULL AND t."deletedAt" IS NULL
 FOR SHARE OF m
 ON CONFLICT ("messageId",lang) DO UPDATE SET source_hash=excluded.source_hash, body=excluded.body`;
	if (!written) return reply.code(409).send();
	return reply.send({ original, content });
}
