import { expect, it } from 'vitest';
import { forumRoutes } from '../../src/Forum/Routes/forum.routes.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { assertTestDatabase } from '../helpers/assert-test-database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

it('reopens manual closures only within the current player scope', async () => {
	await assertTestDatabase();
	const server = await buildServer({ startBackgroundJobs: false });
	let installed = false;
	try {
		server.register(forumRoutes, { prefix: '/qa/forum', playerModeration: true });
		await server.ready();
		const admin = await createTestUser({ name: 'QA' + crypto.randomUUID().replaceAll('-', '').slice(0, 12) }),
			mod = await createTestUser({ name: 'QA' + crypto.randomUUID().replaceAll('-', '').slice(0, 12) }),
			player = await createTestUser({ name: 'QA' + crypto.randomUUID().replaceAll('-', '').slice(0, 12) });
		const [a, m, p] = await Promise.all([admin, mod, player].map(u => createFixturePlayerSession(u.id)));
		const topic = (title: string, category: 'GAME' | 'CLANS' = 'GAME', messageCount = 2) =>
			prisma.forumTopic.create({ data: { category, title, authorName: player.name, isClosed: true, messageCount } });
		const own = await topic('[ES] Prueba'),
			other = await topic('[FR] Test'),
			clan = await topic('[ES] Clan', 'CLANS'),
			full = await topic('[ES] Completo', 'GAME', 500);
		// Stand-in for the external permissions schema in a disposable test database only.
		await prisma.$transaction(async tx => {
			await tx.$executeRaw`CREATE TABLE qa_reopen_scope (player uuid PRIMARY KEY, administrator boolean)`;
			await tx.$executeRaw`INSERT INTO qa_reopen_scope VALUES (${admin.id}::uuid,true),(${mod.id}::uuid,false)`;
			await tx.$executeRaw`CREATE FUNCTION public.player_forum_can_moderate(uuid,integer) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM public.forum_topic t JOIN qa_reopen_scope s ON s.player=$1 WHERE t.id=$2 AND (s.administrator OR (t.category='GAME' AND t.title LIKE '[ES] %'))) $$`;
		});
		installed = true;
		await prisma.forumMessage.createMany({
			data: [own, other, clan].flatMap(t =>
				[mod, player].map(user => ({ topicId: t.id, authorId: user.id, authorName: user.name, content: 'Test' }))
			)
		});
		const badges = async (id: number) => {
			const response = await server.inject({ method: 'GET', url: '/qa/forum/topics/' + id, headers: { cookie: p } });
			expect(response.statusCode, response.body).toBe(200);
			expect(response.json().playerModeration).toBe(false);
			return response.json().moderatorAuthorIds;
		};
		expect(await badges(own.id)).toEqual([mod.id]);
		expect(await badges(other.id)).toEqual([]);
		expect(await badges(clan.id)).toEqual([]);
		const open = (id: number, cookie?: string) =>
			server.inject({
				method: 'POST',
				url: '/qa/forum/topics/' + id + '/player-moderation/reopen',
				headers: cookie ? { cookie } : {}
			});
		const read = (id: number) => prisma.forumTopic.findUniqueOrThrow({ where: { id } });
		expect((await open(own.id)).statusCode).toBe(401);
		expect((await open(own.id, p)).statusCode).toBe(403);
		expect((await open(other.id, m)).statusCode).toBe(403);
		expect((await open(clan.id, m)).statusCode).toBe(403);
		expect((await read(clan.id)).isClosed).toBe(true);
		expect((await open(full.id, a)).statusCode).toBe(409);
		expect((await read(full.id)).isClosed).toBe(true);
		expect((await open(other.id, a)).statusCode).toBe(200);
		expect((await read(other.id)).isClosed).toBe(false);
		const responses = await Promise.all([open(own.id, m), open(own.id, m)]);
		expect(responses.map(r => r.statusCode)).toEqual([200, 200]);
		expect(await read(own.id)).toMatchObject({ ...own, updatedAt: expect.any(Date), isClosed: false });
		await prisma.forumTopic.update({ where: { id: own.id }, data: { isClosed: true } });
		const remove = (id: number, cookie?: string) =>
			server.inject({
				method: 'POST',
				url: '/qa/forum/topics/' + id + '/player-moderation/delete',
				headers: cookie ? { cookie } : {}
			});
		expect((await remove(own.id)).statusCode).toBe(401);
		expect((await remove(own.id, p)).statusCode).toBe(403);
		expect((await remove(other.id, m)).statusCode).toBe(403);
		expect((await remove(clan.id, m)).statusCode).toBe(403);
		expect((await read(clan.id)).deletedAt).toBeNull();
		const duplicate = await topic('[ES] Duplicado');
		await prisma.forumFavorite.create({ data: { userId: player.id, topicId: duplicate.id } });
		await prisma.forumMessage.create({
			data: { topicId: duplicate.id, authorId: player.id, authorName: player.name, content: 'Original' }
		});
		const deleted = await Promise.all([remove(duplicate.id, m), remove(duplicate.id, m)]);
		expect(deleted.map(r => r.statusCode)).toEqual([200, 200]);
		const saved = await read(duplicate.id);
		expect(saved).toMatchObject({ deletedAt: expect.any(Date), deletedBy: mod.id, isClosed: true });
		expect((await remove(duplicate.id, a)).statusCode).toBe(200);
		expect(await read(duplicate.id)).toEqual(saved);
		expect((await open(duplicate.id, m)).statusCode).toBe(403);
		const url = '/qa/forum/topics/' + duplicate.id;
		expect((await server.inject({ method: 'GET', url, headers: { cookie: p } })).statusCode).toBe(404);
		const reply = await server.inject({
			method: 'POST', url: url + '/messages', headers: { cookie: p }, payload: { content: 'Reply' }
		});
		expect(reply.statusCode, reply.body).toBe(404);
		const { forumService } = await import('../../src/Forum/Controller/forum.controller.js');
		expect((await forumService.searchTopics('Duplicado', 1, player.id)).total).toBe(0);
		expect((await forumService.listFavorites(player.id, 1)).total).toBe(0);
		expect((await forumService.listTopics('GAME', 1, player.id)).topics.some(t => t.id === duplicate.id)).toBe(false);
		expect(await prisma.forumMessage.count({ where: { topicId: duplicate.id, content: 'Original' } })).toBe(1);
		expect((await remove(other.id, a)).statusCode).toBe(200);
		expect((await read(other.id)).deletedBy).toBe(admin.id);
		await prisma.$executeRaw`DELETE FROM qa_reopen_scope WHERE player=${mod.id}::uuid`;
		expect((await open(own.id, m)).statusCode).toBe(403);
		expect(await badges(own.id)).toEqual([]);
		expect((await remove(own.id, m)).statusCode).toBe(403);
		expect((await read(own.id)).isClosed).toBe(true);
	} finally {
		if (installed) {
			await prisma.$executeRaw`DROP FUNCTION public.player_forum_can_moderate(uuid,integer)`;
			await prisma.$executeRaw`DROP TABLE qa_reopen_scope`;
		}
		await server.close();
	}
}, 45000);
