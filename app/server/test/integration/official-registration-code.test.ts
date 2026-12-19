import { createHash, randomBytes } from 'node:crypto';

import { GAME_RULES_VERSION } from '@dinorpg/core/models/game/gameRules.js';
import fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { admissionLanguages, OFFICIAL_CAMPAIGN, type OfficialAdmissionPolicy } from '../../src/Admission/admission.js';
import { createProofOfWork, type ProofOfWorkChallenge } from '../../src/Admission/proofOfWork.js';
import { registrationCode } from '../../src/Admission/registrationCode.js';
import { officialAdmissionRoutes } from '../../src/Admission/routes.js';
import { prisma } from '../../src/prisma.js';
import { deleteUser } from '../../src/User/Controller/deleteUser.controller.js';
import { accountTokenHash } from '../../src/User/Service/accountToken.service.js';

const origin = 'https://www.dinolegado.com';
const apps: FastifyInstance[] = [];
const inbox: Parameters<OfficialAdmissionPolicy['mail']>[0][] = [];
const policy: OfficialAdmissionPolicy = {
	origin,
	attemptKey: randomBytes(32),
	limits: { windowMs: 60_000, identity: 5, origin: 30, volume: 40 },
	registrationEnabled: true,
	documentsSha256: randomBytes(32).toString('hex'),
	siteKey: 'synthetic-site-key',
	verifyChallenge: async token => token === 'synthetic-challenge',
	mail: async message => {
		inbox.push(message);
	}
};

let app: FastifyInstance;
let replica: FastifyInstance;
let documentSetId: string;

async function start() {
	const instance = fastify();
	apps.push(instance);
	vi.stubEnv('NODE_ENV', 'production');
	try {
		await instance.register(officialAdmissionRoutes, { policy });
		await instance.ready();
	} finally {
		vi.unstubAllEnvs();
	}
	return instance;
}

function send(instance: FastifyInstance, path: string, payload?: object) {
	return instance.inject({
		method: payload ? 'POST' : 'GET',
		url: path,
		payload,
		remoteAddress: '127.0.0.1',
		headers: { origin }
	});
}

function requestForm(name: string) {
	return {
		name,
		email: name + '@example.test',
		password: 'Synthetic-Password-734',
		gameRulesVersion: GAME_RULES_VERSION,
		documentSetId,
		language: 'ES',
		challenge: 'synthetic-challenge',
		confirmAdult: true,
		acceptTerms: true,
		acceptPrivacy: true,
		acceptBeta: true,
		acceptRules: true
	};
}

async function request(short = true) {
	const name = 'qacode' + randomBytes(5).toString('hex');
	const form = requestForm(name);
	const response = await send(app, '/request', { ...form, ...(short ? { codeLength: 6 } : {}) });
	expect(response.statusCode).toBe(202);
	const { handle } = response.json<{ handle: string }>();
	const getCode = () => inbox.findLast(message => message.to === form.email)!.token;
	return { handle, name, getCode, email: form.email };
}

const wrong = (code: string) => (code === '000000' ? '000001' : '000000');

describe('official registration email codes', () => {
	beforeAll(async () => {
		const documents = await prisma.betaAdmissionDocumentSet.create({
			data: {
				termsVersion: 'qa',
				privacyVersion: 'qa',
				betaVersion: 'qa',
				sha256: policy.documentsSha256!,
				materials: Object.fromEntries(
					admissionLanguages.map(lang => [lang, { terms: 'QA terms', privacy: 'QA privacy', beta: 'QA registration' }])
				)
			}
		});
		documentSetId = documents.id;
		const settings = { open: true, capacity: 1_000_000, documentSetId };
		await prisma.betaAdmissionCampaign.upsert({
			where: { id: OFFICIAL_CAMPAIGN },
			create: { id: OFFICIAL_CAMPAIGN, ...settings },
			update: { ...settings, epoch: { increment: 1 } }
		});
		app = await start();
		replica = await start();
	});

	afterAll(async () => {
		await Promise.all(apps.map(instance => instance.close()));
	});

	it('returns the shared cooldown without invalidating the last code', async () => {
		const { handle, name, getCode } = await request();
		const resend = () => send(replica, '/reissue', { handle, challenge: 'synthetic-challenge' });
		for (let i = 0; i < 4; i++) expect((await resend()).statusCode).toBe(202);
		const code = getCode();
		const changed = await send(app, '/request', { ...requestForm(name), email: 'changed@example.test', codeLength: 6 });
		for (const response of [changed, await resend()]) {
			expect(response.statusCode).toBe(429);
			const seconds = Number(response.headers['retry-after']);
			expect(seconds).toBeGreaterThan(0);
			expect(seconds).toBeLessThanOrEqual(60);
			expect(response.json()).toEqual({ code: 'admissionWait', retryAfter: seconds });
		}
		expect((await send(app, '/confirm', { handle, code })).statusCode).toBe(200);
	});

	it('advertises six digits in all four languages and retains the Turnstile gate', async () => {
		for (const language of admissionLanguages) {
			const docs = await send(app, '/documents?language=' + language);
			expect(docs.statusCode).toBe(200);
			expect(docs.json()).toMatchObject({ codeLength: 6 });
		}
		expect(
			(await send(app, '/request', { ...requestForm('qacodeblocked'), codeLength: 6, challenge: 'invalid' })).statusCode
		).toBe(403);
	});

	it('requires the original handle and verifies and provisions only once under concurrent confirmation', async () => {
		const { handle, name, getCode, email } = await request();
		const code = getCode();
		expect(code).toMatch(/^[0-9]{6}$/);
		expect((await send(app, '/confirm', { token: code })).statusCode).toBe(403);
		expect((await send(app, '/confirm', { handle: randomBytes(32).toString('base64url'), code })).statusCode).toBe(403);
		const confirmations = await Promise.all(
			[app, replica].map(instance => send(instance, '/confirm', { handle, code }))
		);
		expect(confirmations.map(result => result.statusCode)).toEqual([200, 200]);
		expect(await prisma.betaAdmissionReceipt.count({ where: { request: { name } } })).toBe(1);
		expect(await prisma.accountIdentity.count({ where: { verifiedEmail: email, verifiedAt: { not: null } } })).toBe(1);
	});

	it('persists five failed attempts across app instances and resets the budget on reissue', async () => {
		const { handle, getCode } = await request();
		const previous = getCode();
		for (const result of await Promise.all(
			[app, replica, app, replica, app, replica, app].map(instance =>
				send(instance, '/confirm', { handle, code: wrong(previous) })
			)
		))
			expect(result.statusCode).toBe(403);
		const stored = await prisma.betaAdmissionRequest.findUniqueOrThrow({
			where: { handleHash: accountTokenHash(handle, 'beta-request')! }
		});
		expect(stored.credentialHash).toMatch(/^[a-f0-9]{64}$/);
		expect(registrationCode(policy.attemptKey, stored.handleHash, stored.credentialHash)?.attempts).toBe(5);
		expect((await send(replica, '/confirm', { handle, code: previous })).statusCode).toBe(403);
		expect((await send(app, '/reissue', { handle, challenge: 'synthetic-challenge' })).statusCode).toBe(202);
		const code = getCode();
		expect(code).toMatch(/^[0-9]{6}$/);
		expect(code).not.toBe(previous);
		expect((await send(app, '/confirm', { handle, code: previous })).statusCode).toBe(403);
		expect((await send(replica, '/confirm', { handle, code })).statusCode).toBe(200);
	});

	it('registers with the game own proof of work, without Cloudflare Turnstile', async () => {
		const pow = createProofOfWork({ key: randomBytes(32), maxNumber: 2_000 });
		const { siteKey: _siteKey, verifyChallenge: _verify, ...rest } = policy;
		const powPolicy: OfficialAdmissionPolicy = { ...rest, proofOfWork: pow };
		const instance = fastify();
		apps.push(instance);
		vi.stubEnv('NODE_ENV', 'production');
		try {
			await instance.register(officialAdmissionRoutes, { policy: powPolicy });
			await instance.ready();
		} finally {
			vi.unstubAllEnvs();
		}
		const docs = (await send(instance, '/documents?language=ES')).json();
		expect(docs).toMatchObject({ proofOfWork: true });
		expect(docs).not.toHaveProperty('challengeSiteKey');
		const solve = async () => {
			const puzzle = (await send(instance, '/challenge')).json<ProofOfWorkChallenge>();
			for (let n = 0; n <= puzzle.maxNumber; n++) {
				if (
					createHash('sha256')
						.update(puzzle.salt + n)
						.digest('hex') === puzzle.challenge
				) {
					const { algorithm, challenge, salt, signature } = puzzle;
					return Buffer.from(JSON.stringify({ algorithm, challenge, number: n, salt, signature })).toString('base64');
				}
			}
			throw new Error('no solution');
		};
		const form = requestForm('qapow' + randomBytes(5).toString('hex'));
		expect((await send(instance, '/request', { ...form, codeLength: 6 })).statusCode).toBe(403);
		const solved = await solve();
		expect((await send(instance, '/request', { ...form, codeLength: 6, challenge: solved })).statusCode).toBe(202);
		const again = requestForm('qapow' + randomBytes(5).toString('hex'));
		expect((await send(instance, '/request', { ...again, codeLength: 6, challenge: solved })).statusCode).toBe(403);
	});

	it('continues to accept previously issued long codes through the legacy API', async () => {
		const { getCode } = await request(false);
		const token = getCode();
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect((await send(app, '/confirm', { token })).statusCode).toBe(200);
	});

	it('releases a deleted official account email but preserves the receipt and permits only one new account', async () => {
		const first = await request();
		const original = { handle: first.handle, code: first.getCode() };
		expect((await send(app, '/confirm', original)).statusCode).toBe(200);
		const user = await prisma.user.findUniqueOrThrow({ where: { name: first.name } });
		const retry = async () => {
			const form = requestForm('retry' + randomBytes(5).toString('hex'));
			const response = await send(app, '/request', { ...form, email: first.email.toUpperCase(), codeLength: 6 });
			expect(response.statusCode).toBe(202);
			const message = inbox.findLast(item => item.to.toLowerCase() === first.email)!;
			return { handle: response.json().handle, code: message.token };
		};
		expect((await send(replica, '/confirm', await retry())).statusCode).toBe(403);
		await deleteUser(
			{ user: { id: user.id }, body: { password: requestForm(first.name).password } } as Parameters<
				typeof deleteUser
			>[0],
			{ clearCookie: vi.fn(), send: vi.fn() } as unknown as Parameters<typeof deleteUser>[1]
		);
		const receipt = await prisma.betaAdmissionReceipt.findFirstOrThrow({ where: { accountId: user.id } });
		expect(receipt.userId).toBeNull();
		const a = await retry();
		const b = await retry();
		const responses = await Promise.all([send(app, '/confirm', a), send(replica, '/confirm', b)]);
		expect(responses.map(r => r.statusCode).sort()).toEqual([200, 403]);
		expect((await send(app, '/confirm', original)).statusCode).toBe(403);
		const identities = await prisma.accountIdentity.findMany({
			where: { verifiedEmail: { equals: first.email, mode: 'insensitive' } }
		});
		expect(identities).toHaveLength(1);
		expect(identities[0].userId).not.toBe(user.id);
	});

	it('keeps a verified email protected even when the account originally registered with another address', async () => {
		const first = await request();
		expect((await send(app, '/confirm', { handle: first.handle, code: first.getCode() })).statusCode).toBe(200);
		const other = await request();
		const user = await prisma.user.findUniqueOrThrow({ where: { name: first.name } });
		await prisma.accountIdentity.update({ where: { userId: user.id }, data: { verifiedEmail: other.email } });
		expect((await send(replica, '/confirm', { handle: other.handle, code: other.getCode() })).statusCode).toBe(403);
	});
});
