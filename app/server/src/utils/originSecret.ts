import { createHash, timingSafeEqual } from 'node:crypto';

import type { FastifyReply, FastifyRequest } from 'fastify';

/** Header that the Bunny pull zone adds to every request it sends to the origin. */
export const ORIGIN_SECRET_HEADER = 'x-dinolegado-origen';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Once the game is served by Bunny straight from this server (without Cloudflare), the origin
 * is reachable from the internet. Only requests carrying the secret that Bunny adds are
 * answered: nobody can skip Bunny, nor forge the X-Forwarded-For trusted by `trustProxy`.
 */
export function originSecretGuard(secret: string) {
	if (secret.length < 32) throw new Error('DINOLEGADO_ORIGIN_SECRET must have at least 32 characters');
	const expected = digest(secret);
	return async (request: FastifyRequest, reply: FastifyReply) => {
		const received = request.headers[ORIGIN_SECRET_HEADER];
		if (typeof received === 'string' && timingSafeEqual(digest(received), expected)) return;
		return reply.code(403).send({ code: 'originRejected' });
	};
}

/** Guard enabled by DINOLEGADO_ORIGIN_SECRET; without it nothing changes. */
export function originSecretGuardFromEnv(env: NodeJS.ProcessEnv = process.env) {
	const secret = env.DINOLEGADO_ORIGIN_SECRET;
	return secret ? originSecretGuard(secret) : undefined;
}
