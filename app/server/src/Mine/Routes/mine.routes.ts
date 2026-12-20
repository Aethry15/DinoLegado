import { FastifyInstance } from 'fastify';

import { dinozIdParamsSchema } from '../../Dinoz/Schema/dinoz.schema.js';
import { mineLeaveBodySchema, mineStartBodySchema } from '../Schema/mine.schema.js';
import { getMineHandler, setMineLeavingHandler, startMineHandler } from '../Service/mine.service.js';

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
	app.put(
		'/:id/leave',
		{
			preHandler: app.authenticate,
			schema: { tags: ['Mine'], params: dinozIdParamsSchema, body: mineLeaveBodySchema }
		},
		setMineLeavingHandler
	);
}
