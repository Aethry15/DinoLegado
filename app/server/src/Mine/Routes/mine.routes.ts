import { FastifyInstance } from 'fastify';

import { dinozIdParamsSchema } from '../../Dinoz/Schema/dinoz.schema.js';
import { mineStartBodySchema } from '../Schema/mine.schema.js';
import { getMineHandler, leaveMineHandler, startMineHandler } from '../Service/mine.service.js';

export async function mineRoutes(app: FastifyInstance) {
	app.get(
		'/:id',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Mine'], params: dinozIdParamsSchema }
		},
		getMineHandler
	);
	app.post(
		'/:id/start',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Mine'], params: dinozIdParamsSchema, body: mineStartBodySchema }
		},
		startMineHandler
	);
	app.post(
		'/:id/leave',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Mine'], params: dinozIdParamsSchema }
		},
		leaveMineHandler
	);
}
