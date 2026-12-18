import { brotliDecompressSync, gunzipSync } from 'node:zlib';

import compress from '@fastify/compress';
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { compressionOptions } from '../../src/config/compression.js';

const big = { history: Array.from({ length: 2000 }, (_, i) => ({ action: 'hit', fid: i % 6, damage: i % 40 })) };
const app = Fastify();

beforeAll(async () => {
	await app.register(compress, compressionOptions);
	app.get('/big', async () => big);
	app.get('/small', async () => ({ ok: true }));
	app.post('/echo', async request => request.body);
	await app.ready();
});
afterAll(() => app.close());

describe('API response compression', () => {
	it('sends big answers in brotli to browsers that accept it, much smaller and intact', async () => {
		const res = await app.inject({ method: 'GET', url: '/big', headers: { 'accept-encoding': 'br, gzip' } });
		expect(res.headers['content-encoding']).toBe('br');
		const plain = JSON.stringify(big);
		expect(res.rawPayload.length).toBeLessThan(plain.length / 5);
		expect(JSON.parse(brotliDecompressSync(res.rawPayload).toString())).toEqual(big);
	});

	it('falls back to gzip', async () => {
		const res = await app.inject({ method: 'GET', url: '/big', headers: { 'accept-encoding': 'gzip' } });
		expect(res.headers['content-encoding']).toBe('gzip');
		expect(JSON.parse(gunzipSync(res.rawPayload).toString())).toEqual(big);
	});

	it('answers uncompressed to clients that do not ask for it', async () => {
		const res = await app.inject({ method: 'GET', url: '/big' });
		expect(res.headers['content-encoding']).toBeUndefined();
		expect(res.json()).toEqual(big);
	});

	it('leaves small answers alone', async () => {
		const res = await app.inject({ method: 'GET', url: '/small', headers: { 'accept-encoding': 'br, gzip' } });
		expect(res.headers['content-encoding']).toBeUndefined();
		expect(res.json()).toEqual({ ok: true });
	});
	it('preserves incoming payloads without enabling request decompression', async () => {
		const res = await app.inject({
			method: 'POST',
			url: '/echo',
			headers: { 'content-type': 'application/json', 'content-encoding': 'gzip' },
			payload: JSON.stringify({ original: true })
		});
		expect(res.json()).toEqual({ original: true });
	});
});
