import { randomBytes, randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { nextNicknameChange } from '../../src/User/Service/nickname.service.js';
import { createTestUser, TEST_USER_PASSWORD } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession, startPlayerSession } from '../helpers/player-session.js';

let app: Awaited<ReturnType<typeof buildServer>>;
const alias = () => 'Nick' + randomBytes(5).toString('hex');
const hash = () => randomBytes(32).toString('hex');
const endpoint = '/api/users/me/nickname';

async function player() {
	const user = await createTestUser({ name: alias() });
	return { user, cookie: await createFixturePlayerSession(user.id) };
}

function rename(cookie: string, name: string) {
	return app.inject({ method: 'PATCH', url: endpoint, headers: { cookie }, payload: { name } });
}

// Isolate the HTTP rate limiter across scenarios without disabling it.
beforeEach(async () => {
	app = await buildServer({ startBackgroundJobs: false });
	await app.ready();
});
afterEach(async () => {
	await app?.close();
});

describe('profile nickname', () => {
	it('clamps at the end of the month and preserves UTC time', () => {
		expect(nextNicknameChange(null)).toBeNull();
		for (const [start, end] of [
			['2023-08-31', '2024-02-29'],
			['2024-08-31', '2025-02-28'],
			['2026-12-31', '2027-06-30'],
			['2026-12-23', '2027-06-23']
		]) {
			const time = 'T23:59:59.123Z';
			expect(nextNicknameChange(new Date(start + time))?.toISOString()).toBe(end + time);
		}
	});

	it('requires authentication and rejects injected fields, invalid names and no-ops without spending the change', async () => {
		const { user, cookie } = await player();
		expect((await app.inject({ method: 'PATCH', url: endpoint, payload: { name: alias() } })).statusCode).toBe(401);
		expect(
			(
				await app.inject({
					method: 'PATCH',
					url: endpoint,
					headers: { cookie },
					payload: { name: alias(), id: randomUUID(), nicknameChangedAt: null }
				})
			).statusCode
		).toBe(400);
		for (const name of [' ab ', 'a'.repeat(21), '   ', '<b>abc</b>', 'Hi\u200Bthere']) {
			expect((await rename(cookie, name)).statusCode).toBe(400);
		}
		expect((await rename(cookie, ' ' + user.name + ' ')).json().code).toBe('unchanged');
		const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
		expect(saved.nicknameChangedAt).toBeNull();
		expect(saved.name).toBe(user.name);
	});

	it('updates only the owner and keeps the session, login, profile fields and private date consistent', async () => {
		const { user, cookie } = await player();
		const other = await player();
		const name = 'Sol ' + alias();
		const result = await rename(cookie, '  ' + name + '  ');
		expect(result.statusCode).toBe(200);
		const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
		const availableAt = nextNicknameChange(saved.nicknameChangedAt)?.toISOString();
		expect(result.json()).toEqual({ code: 'changed', name, availableAt });
		expect(saved).toMatchObject({ id: user.id, password: user.password, role: user.role, name });
		const profile = '/api/users/me/profile';
		const own = await app.inject({ method: 'GET', url: profile, headers: { cookie } });
		expect(own.json()).toMatchObject({ id: user.id, name, nicknameAvailableAt: availableAt });
		const visible = await app.inject({
			method: 'GET',
			url: '/api/users/' + user.id + '/profile',
			headers: { cookie: other.cookie }
		});
		expect(visible.statusCode).toBe(200);
		expect(visible.json()).not.toHaveProperty('nicknameAvailableAt');
		const updated = await app.inject({
			method: 'PUT',
			url: profile,
			headers: { cookie },
			payload: { description: 'Otra descripción', name: alias(), nicknameChangedAt: null }
		});
		expect(updated.statusCode).toBe(200);
		const fresh = await startPlayerSession(app, name);
		const old = await app.inject({
			method: 'POST',
			url: '/api/users/login',
			payload: { name: user.name, password: TEST_USER_PASSWORD }
		});
		expect(old.statusCode).toBe(401);
		expect((await rename(fresh, alias())).json()).toEqual({ code: 'cooldown', availableAt });
		expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({
			name,
			nicknameChangedAt: saved.nicknameChangedAt
		});
	});

	it('serializes two requests on one account and permits another change after six months', async () => {
		const { user, cookie } = await player();
		const pair = await Promise.all([rename(cookie, alias()), rename(cookie, alias())]);
		expect(pair.map(r => r.statusCode).sort()).toEqual([200, 409]);
		expect(pair.find(r => r.statusCode === 409)?.json().code).toBe('cooldown');
		await prisma.user.update({ where: { id: user.id }, data: { nicknameChangedAt: new Date('2020-08-31T12:30:00Z') } });
		expect((await rename(cookie, alias())).statusCode).toBe(200);
	});

	it('prevents two accounts from choosing case variants of the same nickname', async () => {
		const a = await player();
		const b = await player();
		const name = alias();
		const pair = await Promise.all([rename(a.cookie, name), rename(b.cookie, name.toLowerCase())]);
		expect(pair.map(r => r.statusCode).sort()).toEqual([200, 409]);
		expect(pair.find(r => r.statusCode === 409)?.json().code).toBe('taken');
		const retry = pair[0].statusCode === 409 ? a : b;
		expect((await rename(retry.cookie, alias())).statusCode).toBe(200);
	});

	it('protects an outstanding registration until it expires', async () => {
		const { cookie } = await player();
		const name = alias();
		const now = new Date();
		const document = await prisma.betaAdmissionDocumentSet.create({
			data: {
				termsVersion: '1',
				privacyVersion: '1',
				betaVersion: '1',
				materials: { ES: {}, FR: {}, EN: {}, DE: {} },
				sha256: hash()
			}
		});
		const campaign = await prisma.betaAdmissionCampaign.create({
			data: { id: randomUUID(), documentSetId: document.id }
		});
		const pending = await prisma.betaAdmissionRequest.create({
			data: {
				campaignId: campaign.id,
				documentSetId: document.id,
				epoch: 0,
				name,
				email: 'qa@example.invalid',
				passwordHash: hash(),
				identityHash: hash(),
				originHash: hash(),
				handleHash: hash(),
				credentialHash: hash(),
				issuedAt: now,
				acceptedAt: now,
				expiresAt: new Date(+now + 86400000),
				language: 'ES',
				gameRulesVersion: '1',
				reissuedAt: []
			}
		});
		expect((await rename(cookie, name.toLowerCase())).json().code).toBe('taken');
		const before = new Date(+now - 172800000);
		await prisma.betaAdmissionRequest.update({
			where: { id: pending.id },
			data: { issuedAt: before, acceptedAt: before, expiresAt: new Date(+before + 86400000) }
		});
		expect((await rename(cookie, name)).statusCode).toBe(200);
	});
});
