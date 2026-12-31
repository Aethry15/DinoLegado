import * as limits from '../../src/Forum/Service/translationBudget.js';
import { expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { validatorCompiler } from 'fastify-type-provider-zod';
import { translateMessage, translationBody, warmRecentTranslation } from '../../src/Forum/Service/forumTranslation.js';
import { forumMessageParamSchema } from '../../src/Forum/Schema/forum.schema.js';
import { prisma } from '../../src/prisma.js';
import { assertTestDatabase } from '../helpers/assert-test-database.js';

it('shares translations of visible messages, invalidates edits and rejects deleted content', async () => {
	await assertTestDatabase();
	const server = Fastify();
	server.setValidatorCompiler(validatorCompiler);
	server.post(
		'/topics/:topicId/messages/:messageId/translate',
		{ schema: { params: forumMessageParamSchema, body: translationBody } },
		translateMessage
	);
	const topic = await prisma.forumTopic.create({
		data: { category: 'GAME', title: '[ES] QA', authorName: 'Test' },
		select: { id: true }
	});
	try {
		const m = await prisma.forumMessage.create({
			data: { topicId: topic.id, content: 'Hola', authorName: 'Test' },
			select: { id: true }
		});
		const call = (lang = 'fr', id = topic.id, poll = false) =>
			server.inject({
				method: 'POST',
				url: '/topics/' + id + '/messages/' + m.id + '/translate',
				payload: { lang, poll }
			});
		const fetchMock = vi.fn(async (url: string) =>
			Response.json(url.endsWith('/detect') ? [{ language: 'es' }] : { translatedText: ['Bonjour'] })
		);
		vi.stubGlobal('fetch', fetchMock);
		expect((await call('it')).statusCode).toBe(400);
		expect((await call('fr', topic.id + 1)).statusCode).toBe(404);
		const first = await call();
		expect(first.statusCode, first.body).toBe(200);
		expect(first.json()).toEqual({ original: 'Hola', content: 'Bonjour' });
		expect((await call()).json()).toEqual(first.json());
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect((await call('es')).json().content).toBe('Hola');
		const count = async () =>
			(
				await prisma.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int n FROM forum_translation WHERE "messageId"=${m.id}`
			)[0]?.n;
		expect(await count()).toBe(2);
		const edit = (data: { content?: string; deletedAt?: Date }) =>
			prisma.forumMessage.update({ where: { id: m.id }, data, select: { id: true } });
		await edit({ content: 'Buen día' });
		expect(await count()).toBe(0);
		fetchMock.mockRejectedValueOnce(new Error('offline'));
		expect((await call()).statusCode).toBe(503);
		expect(await count()).toBe(0);
		fetchMock.mockClear();
		fetchMock.mockImplementationOnce(async () => {
			await new Promise(resolve => setTimeout(resolve, 75));
			return Response.json([{ language: 'es' }]);
		});
		const both = await Promise.all([call(), call()]);
		expect(both.map(r => r.statusCode)).toEqual([200, 200]);
		expect(fetchMock).toHaveBeenCalledTimes(2);

		await edit({ content: 'Nuevo mensaje' });
		fetchMock.mockClear();
		// Delay a real cache miss until the second request has committed and removed its job.
		let release!: () => void, entered!: () => void;
		const gateRead = new Promise<void>(r => {
			release = r;
		});
		const readStarted = new Promise<void>(r => {
			entered = r;
		});
		const query = prisma.$queryRaw.bind(prisma);
		const spy = vi.spyOn(prisma, '$queryRaw').mockImplementationOnce(async (...args) => {
			const rows = await query(...args);
			entered();
			await gateRead;
			return rows;
		});
		const slow = call().then(r => r);
		try {
			await readStarted;
			expect((await call()).statusCode).toBe(200);
		} finally {
			release();
			spy.mockRestore();
		}
		expect((await slow).json().content).toBe('Bonjour');
		expect(fetchMock).toHaveBeenCalledTimes(2);
		await edit({ content: 'Un mensaje largo' });
		fetchMock.mockImplementationOnce(async () => {
			await new Promise(resolve => setTimeout(resolve, 3900));
			return Response.json([{ language: 'es' }]);
		});
		const busy = await call();
		expect(busy.statusCode).toBe(202);
		expect(busy.json()).toEqual({ pending: true });
		expect((await call('fr', topic.id, true)).json().content).toBe('Bonjour');
		expect(await count()).toBe(1);
		const body = 'Texto '.repeat(40);
		await edit({ content: 'Saludos\n' + body });
		let resume!: () => void;
		const gate = new Promise<void>(resolve => {
			resume = resolve;
		});
		fetchMock
			.mockResolvedValueOnce(Response.json([{ language: 'es' }]))
			.mockResolvedValueOnce(Response.json({ translatedText: ['Bonjour'] }))
			.mockImplementationOnce(async () => {
				await gate;
				return Response.json({ translatedText: ['Texte'] });
			});
		try {
			const firstPart = await call();
			expect(firstPart.statusCode).toBe(202);
			expect(firstPart.json()).toEqual({ pending: true, original: 'Saludos\n' + body, preview: 'Bonjour\n' + body });
			expect(await count()).toBe(0);
		} finally {
			resume();
		}
		expect((await call('fr', topic.id, true)).json().content).toBe('Bonjour\nTexte ');
		expect(await count()).toBe(1);
		await edit({ content: 'Hola'.repeat(310) });
		const now = Date.now();
		const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 180000);
		const budget = vi.spyOn(limits.resources, 'budget').mockReturnValue(1);
		try {
			await warmRecentTranslation();
			expect(await count()).toBe(0);
			budget.mockReturnValue(3);
			await warmRecentTranslation();
			expect(await count()).toBe(1);
		} finally {
			clock.mockRestore();
			budget.mockRestore();
		}
		await edit({ deletedAt: new Date() });
		expect(await count()).toBe(0);
		expect((await call()).statusCode).toBe(404);
	} finally {
		vi.unstubAllGlobals();
		await server.close();
		await prisma.forumTopic.delete({ where: { id: topic.id }, select: { id: true } });
	}
});
