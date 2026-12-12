import type { FastifyInstance } from 'fastify';

import {
	type SneakParams,
	sneakParamsSchema,
	type SneakReportBody,
	sneakReportBodySchema,
	type SneakStartBody,
	sneakStartBodySchema
} from '../Schema/sneak.schema.js';
import { caughtInSneak, finishSneak, readSneak, saveSneak, startSneak } from '../Service/sneak.service.js';

/** Nimbao infiltrations: the client plays the level, the server replays every reported route. */
export async function sneakRoutes(app: FastifyInstance) {
	app.get<{ Params: SneakParams }>(
		'/:id',
		{ preHandler: app.authenticate, schema: { tags: ['Sneak'], params: sneakParamsSchema } },
		async (req, reply) => reply.send({ run: await readSneak(req.user.id, req.params.id) })
	);
	app.post<{ Params: SneakParams; Body: SneakStartBody }>(
		'/:id/start',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Sneak'], params: sneakParamsSchema, body: sneakStartBodySchema }
		},
		async (req, reply) => reply.send(await startSneak(req.user.id, req.params.id, req.body.sneak))
	);
	app.post<{ Params: SneakParams; Body: SneakReportBody }>(
		'/:id/caught',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Sneak'], params: sneakParamsSchema, body: sneakReportBodySchema }
		},
		async (req, reply) => reply.send(await caughtInSneak(req.user.id, req.params.id, req.body))
	);
	app.post<{ Params: SneakParams; Body: SneakReportBody }>(
		'/:id/finish',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Sneak'], params: sneakParamsSchema, body: sneakReportBodySchema }
		},
		async (req, reply) => reply.send(await finishSneak(req.user.id, req.params.id, req.body))
	);

	app.post<{ Params: SneakParams; Body: SneakReportBody }>(
		'/:id/save',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Sneak'], params: sneakParamsSchema, body: sneakReportBodySchema }
		},
		async (req, reply) => reply.send(await saveSneak(req.user.id, req.params.id, req.body))
	);
}
