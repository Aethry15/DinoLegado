import type { FastifyInstance } from 'fastify';

import { getWandDuel, getWandDuelClock } from '../Service/wandDuelEvent.service.js';

export async function wandDuelRoutes(app: FastifyInstance) {
	app.get('/', { preHandler: app.authenticate, schema: { tags: ['WandDuel'] } }, req => getWandDuel(req.user.id));
	// Also for visitors: the teaser in the news counts down for everyone.
	app.get('/clock', { preHandler: app.noAuth, schema: { tags: ['WandDuel'] } }, req => getWandDuelClock(req.user?.id));
}
