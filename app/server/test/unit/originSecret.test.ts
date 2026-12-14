import fastify from 'fastify';
import { describe, expect, it } from 'vitest';

import { ORIGIN_SECRET_HEADER, originSecretGuard, originSecretGuardFromEnv } from '../../src/utils/originSecret.js';

const secret = 'bunny-only-' + 'x'.repeat(40);

async function app() {
	const instance = fastify();
	instance.addHook('onRequest', originSecretGuard(secret));
	instance.get('/api/version', async () => ({ ok: true }));
	await instance.ready();
	return instance;
}

describe('origin reachable only through Bunny', () => {
	it('answers the requests that carry the Bunny secret', async () => {
		const res = await (await app()).inject({ url: '/api/version', headers: { [ORIGIN_SECRET_HEADER]: secret } });
		expect(res.statusCode).toBe(200);
	});

	it('refuses requests that skip Bunny or carry a wrong secret', async () => {
		const instance = await app();
		expect((await instance.inject({ url: '/api/version' })).statusCode).toBe(403);
		const wrong = await instance.inject({ url: '/api/version', headers: { [ORIGIN_SECRET_HEADER]: secret + 'x' } });
		expect(wrong.statusCode).toBe(403);
	});

	it('is off without DINOLEGADO_ORIGIN_SECRET and refuses a short secret', () => {
		expect(originSecretGuardFromEnv({})).toBeUndefined();
		expect(() => originSecretGuardFromEnv({ DINOLEGADO_ORIGIN_SECRET: 'short' })).toThrow();
	});
});
