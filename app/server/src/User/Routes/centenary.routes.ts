import type { FastifyInstance } from 'fastify';
import { centenaryAvailable, claimCentenary } from '../Service/centenary.service.js';

export async function centenaryRoutes(app: FastifyInstance) {
	app.get('/me/hundred-accounts', { preHandler: [app.authenticate] }, async (req, reply) => {
		reply.header('Cache-Control', 'private, no-store');
		return { available: await centenaryAvailable(req.user.id) };
	});
	app.post('/me/hundred-accounts', { preHandler: [app.authenticate] }, async (req, reply) => {
		reply.header('Cache-Control', 'private, no-store');
		return claimCentenary(req.user.id);
	});
}
