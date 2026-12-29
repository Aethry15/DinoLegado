import { expect, it } from 'vitest';
import { setOfficialNewsLike } from '../../src/News/Service/officialNewsPublic.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

it('allows reactions only on published, visible championship results without an editorial row', async () => {
	await cleanDatabase();
	const player = await createTestUser({ withTutorial: false });
	const { id: newsId } = await prisma.news.create({
		data: {
			slug: 'official-event-clan-championship-end-12345',
			type: 'championship',
			isPublished: true,
			publishedAt: new Date(Date.now() - 60000)
		}
	});
	const like = (liked: boolean) => setOfficialNewsLike(newsId, player.id, liked, []);
	for (const liked of [true, true, false, false]) {
		expect(await like(liked)).toEqual({ newsId, likedByMe: liked, likes: Number(liked) });
	}
	for (const data of [
		{ isPublished: false },
		{ isPublished: true, publishedAt: new Date(Date.now() + 86400000) },
		{ publishedAt: new Date(0), type: 'update' as const },
		{ type: 'championship' as const, slug: 'unlisted-12345' }
	]) {
		await prisma.news.update({ where: { id: newsId }, data });
		expect(await like(true)).toBeNull();
	}
	expect(await prisma.newsLike.count({ where: { newsId } })).toBe(0);
	await prisma.news.delete({ where: { id: newsId } });
});
