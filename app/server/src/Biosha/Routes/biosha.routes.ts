import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { dinozIdParamsSchema } from '../../Dinoz/Schema/dinoz.schema.js';
import { prisma } from '../../prisma.js';
import { getBiosha, getBioshaClock } from '../Service/bioshaEvent.service.js';
import { attackBiosha } from '../Service/bioshaFight.service.js';

/** With a Dinoz, the answer also says what its attack costs. */
const dinozQuery = z.object({ dinozId: z.coerce.number().int().positive().optional() });
/** Potions of the Bruja Lola the player was told the attack takes. */
const attackBody = z.object({ potions: z.number().int().min(0).max(100) });

export async function bioshaRoutes(app: FastifyInstance) {
	app.get(
		'/',
		{ preHandler: app.authenticate, schema: { tags: ['Biosha'], querystring: dinozQuery } },
		(req: FastifyRequest<{ Querystring: z.infer<typeof dinozQuery> }>) =>
			getBiosha(req.user.id, new Date(), prisma, req.query.dinozId)
	);
	app.get('/clock', { preHandler: app.authenticate, schema: { tags: ['Biosha'] } }, () => getBioshaClock());
	app.post(
		'/fight/:id',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Biosha'], params: dinozIdParamsSchema, body: attackBody }
		},
		(req: FastifyRequest<{ Params: { id: string }; Body: z.infer<typeof attackBody> }>) =>
			attackBiosha(req.user.id, Number(req.params.id), req.body.potions)
	);
}
