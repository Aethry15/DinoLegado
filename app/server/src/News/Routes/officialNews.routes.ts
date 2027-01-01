import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { imageCache } from '../../utils/imageCache.js';
import { editorialLanguage } from '../Schema/officialNews.schema.js';
import type { OfficialEventSources } from '../Service/officialEventNews.catalog.js';
import {
	getPublicNewsCover,
	getPublicNewsImage,
	listOfficialNews,
	setOfficialNewsLike,
	voteOfficialNews
} from '../Service/officialNewsPublic.service.js';
import { gameNewsEditorRoutes } from './gameNewsEditor.routes.js';

const languageQuery = z.object({ lang: editorialLanguage.default('ES') });
const pathId = z.coerce.number().int().positive().max(2_147_483_647);

export async function officialNewsRoutes(app: FastifyInstance, { sources }: { sources: OfficialEventSources }) {
	await app.register(gameNewsEditorRoutes, { prefix: '/editor', sources });
	const routes = app.withTypeProvider<ZodTypeProvider>();
	routes.get(
		'/page/:page',
		{ preHandler: app.noAuth, schema: { params: z.object({ page: pathId.max(10_000) }), querystring: languageQuery } },
		async (req, reply) => {
			const { page } = req.params;
			const { lang } = req.query;
			reply.header('Cache-Control', 'private, no-store');
			return listOfficialNews(page, lang, sources, req.user?.id);
		}
	);
	routes.get('/:id/cover', { schema: { params: z.object({ id: pathId }) } }, async (req, reply) => {
		reply.header('Cache-Control', 'no-store');
		const cover = await getPublicNewsCover(req.params.id);
		if (!cover) return reply.code(404).send();
		return reply
			.type('image/webp')
			.header('Cache-Control', imageCache(req.query, cover.revision, 'no-store'))
			.header('X-Content-Type-Options', 'nosniff')
			.send(Buffer.from(cover.image));
	});
	routes.get('/:id/image', { schema: { params: z.object({ id: pathId }) } }, async (req, reply) => {
		reply.header('Cache-Control', 'no-store');
		const found = await getPublicNewsImage(req.params.id, sources);
		if (!found) return reply.code(404).send();
		return reply
			.type('image/webp')
			.header('Cache-Control', imageCache(req.query, found.version, 'no-store'))
			.header('X-Content-Type-Options', 'nosniff')
			.send(Buffer.from(found.image));
	});
	routes.put(
		'/:id/like',
		{
			preHandler: app.authenticate,
			schema: { params: z.object({ id: pathId }), body: z.object({ liked: z.boolean() }) }
		},
		async (req, reply) => {
			const result = await setOfficialNewsLike(req.params.id, req.user.id, req.body.liked, sources);
			if (!result) return reply.code(404).send();
			return result;
		}
	);
	routes.post(
		'/polls/:id/vote/:optionId',
		{
			preHandler: app.authenticate,
			schema: { params: z.object({ id: pathId, optionId: pathId }), querystring: languageQuery }
		},
		async (req, reply) => {
			const { id, optionId } = req.params;
			const { lang } = req.query;
			if (!(await voteOfficialNews(id, optionId, req.user.id, lang, sources))) return reply.code(404).send();
			return { success: true };
		}
	);
}
