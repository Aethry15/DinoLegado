/**
 * El navegador guarda el cartel de un clan y las imágenes de una noticia mientras la dirección lleve su versión actual.
 * Con otra versión, o sin ella, se piden cada vez.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { officialNewsRoutes } from '../../src/News/Routes/officialNews.routes.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const KEPT = 'private, max-age=31536000, immutable';
const nobody = async () => {};
// Las noticias de producción: el servidor de las pruebas no las registra.
const news = Fastify();
let server: FastifyInstance;
let madeHere = false;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
	news.setValidatorCompiler(validatorCompiler).setSerializerCompiler(serializerCompiler);
	news.decorate('authenticate', nobody).decorate('noAuth', nobody);
	await news.register(officialNewsRoutes, { prefix: '/api/news', sources: ['christmas'] });
	// En el servidor real esta tabla se creó a mano: no hay migración que la haga.
	const [{ exists }] = await prisma.$queryRaw<{ exists: boolean }[]>`
		SELECT to_regclass('public.game_news_image') IS NOT NULL AS exists`;
	if (exists) return;
	await prisma.$executeRaw`
		CREATE TABLE public.game_news_image ("newsId" integer PRIMARY KEY, image bytea, digest bytea)`;
	madeHere = true;
});
afterAll(async () => {
	if (madeHere) await prisma.$executeRaw`DROP TABLE public.game_news_image`;
	await news.close();
	await server.close();
});
beforeEach(cleanDatabase);

async function seen(app: FastifyInstance, url: string) {
	const response = await app.inject({ method: 'GET', url });
	return [response.statusCode, response.body, response.headers['cache-control']];
}

it('el cartel de un clan', async () => {
	const leader = await createTestUser();
	const { id } = await prisma.clan.create({
		data: { name: 'Clan del cartel', leaderId: leader.id, banner: Buffer.from('uno') }
	});
	const headers = { cookie: await createFixturePlayerSession(leader.id) };
	const url = `/api/clan/${id}/banner`;
	/** La dirección que usa la página del clan. */
	const shown = async () =>
		`${url}?v=${(await server.inject({ method: 'GET', url: `/api/clan/${id}`, headers })).json().banner}`;

	const first = await shown();
	expect(await seen(server, first)).toEqual([200, 'uno', KEPT]);
	expect(await seen(server, url)).toEqual([200, 'uno', 'no-cache']);

	await prisma.clan.update({ where: { id }, data: { banner: Buffer.from('dos') } });
	const second = await shown();
	expect(second).not.toBe(first);
	expect(await seen(server, second)).toEqual([200, 'dos', KEPT]);
	expect(await seen(server, first)).toEqual([200, 'dos', 'no-cache']);

	await prisma.clan.update({ where: { id }, data: { banner: null } });
	const [status, , cache] = await seen(server, second);
	expect([status, cache]).toEqual([404, undefined]);
});

const publish = (slug: string, type: 'championship' | 'event_christmas') =>
	prisma.news.create({
		data: {
			slug: `official-event-${slug}`,
			type,
			isPublished: true,
			publishedAt: new Date(Date.now() - 86_400_000),
			translations: { create: { lang: 'ES', title: slug, content: slug } }
		}
	});
const listed = async (id: number) =>
	(await news.inject('/api/news/page/1'))
		.json<{ id: number; imageVersion: string; coverRevision: number }[]>()
		.find(article => article.id === id)!;

it('la miniatura y la portada de una noticia', async () => {
	const { id } = await publish('clan-championship-end-1', 'championship');
	const upload = (image: string, digest: string, revision: number) =>
		prisma.$transaction([
			prisma.$executeRaw`
				INSERT INTO public.game_news_image ("newsId", image, digest)
				VALUES (${id}, ${Buffer.from(image)}, decode(${digest}, 'hex'))
				ON CONFLICT ("newsId") DO UPDATE SET image = EXCLUDED.image, digest = EXCLUDED.digest`,
			prisma.$executeRaw`
				INSERT INTO public.game_news_cover ("newsId", image, revision, "updatedBy")
				VALUES (${id}, ${Buffer.from(`portada ${image}`)}, ${revision}, gen_random_uuid())
				ON CONFLICT ("newsId") DO UPDATE SET image = EXCLUDED.image, revision = EXCLUDED.revision`
		]);

	await upload('uno', 'aa01', 1);
	expect(await listed(id)).toMatchObject({ imageVersion: 'aa01', coverRevision: 1 });
	expect(await seen(news, `/api/news/${id}/image?v=aa01`)).toEqual([200, 'uno', KEPT]);
	expect(await seen(news, `/api/news/${id}/image`)).toEqual([200, 'uno', 'no-store']);
	expect(await seen(news, `/api/news/${id}/cover?v=1`)).toEqual([200, 'portada uno', KEPT]);
	expect(await seen(news, `/api/news/${id}/cover`)).toEqual([200, 'portada uno', 'no-store']);

	await upload('dos', 'bb02', 2);
	expect(await listed(id)).toMatchObject({ imageVersion: 'bb02', coverRevision: 2 });
	expect(await seen(news, `/api/news/${id}/image?v=bb02`)).toEqual([200, 'dos', KEPT]);
	expect(await seen(news, `/api/news/${id}/image?v=aa01`)).toEqual([200, 'dos', 'no-store']);
	expect(await seen(news, `/api/news/${id}/cover?v=2`)).toEqual([200, 'portada dos', KEPT]);
	expect(await seen(news, `/api/news/${id}/cover?v=1`)).toEqual([200, 'portada dos', 'no-store']);

	await prisma.news.update({ where: { id }, data: { isPublished: false } });
	expect(await seen(news, `/api/news/${id}/image?v=bb02`)).toEqual([404, '', 'no-store']);
	expect(await seen(news, `/api/news/${id}/cover?v=2`)).toEqual([404, '', 'no-store']);
	await prisma.$executeRaw`DELETE FROM public.game_news_image WHERE "newsId" = ${id}`;
});

it('la imagen de Navidad, que va con el juego', async () => {
	const { id } = await publish('christmas-start-2026', 'event_christmas');
	const { imageVersion } = await listed(id);
	expect(imageVersion).toMatch(/^[0-9a-f]{64}$/);
	expect((await seen(news, `/api/news/${id}/image?v=${imageVersion}`))[2]).toBe(KEPT);
	expect((await seen(news, `/api/news/${id}/image?v=otra`))[2]).toBe('no-store');
});
