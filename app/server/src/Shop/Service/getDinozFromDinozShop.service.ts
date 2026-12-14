import { FastifyReply, FastifyRequest } from 'fastify';

import { getOrCreateDinozShop } from '../Controller/getOrCreateDinozShop.controller.js';

export async function getDinozFromDinozShop(req: FastifyRequest, reply: FastifyReply) {
	reply.header('Cache-Control', 'private, no-store');
	return getOrCreateDinozShop(req.user.id);
}
