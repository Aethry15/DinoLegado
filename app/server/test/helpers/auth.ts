import type { FastifyInstance } from 'fastify';
import type { Role } from '../../../prisma/index.js';
import * as accountSessions from '../../src/User/Service/accountSession.service.js';
import { afterEach, vi } from 'vitest';

import { createTestUser as createAccount } from './factories/user.factory.js';
import { createFixturePlayerSession } from './player-session.js';

export { TEST_USER_PASSWORD } from './factories/user.factory.js';

// Only suites that request an authenticated fixture create a real AccountSession.
// Reuse that session across concurrent requests, including requests made under a lock.
const sessions = new Map<string, string>();
const staffFixtures = new Map<string, Role>();
// Handler-level staff scenarios use a synthetic staff principal after real session validation.
// The separate administrative-boundary suite uses the unmodified ordinary session resolver.
let restoreStaff: (() => void) | undefined;
function enableStaffFixtures() {
	const resolve = accountSessions.resolveOrdinarySession;
	const spy = vi.spyOn(accountSessions, 'resolveOrdinarySession').mockImplementation(async token => {
		const user = await resolve(token);
		if (!user) return user;
		const role = staffFixtures.get(user.id);
		return role ? { ...user, role } : user;
	});
	return () => spy.mockRestore();
}
afterEach(() => {
	sessions.clear();
	staffFixtures.clear();
	restoreStaff?.();
	restoreStaff = undefined;
});

export async function createTestUser(...args: Parameters<typeof createAccount>) {
	const account = await createAccount(...args);
	if (account.role !== 'PLAYER') {
		restoreStaff ??= enableStaffFixtures();
		staffFixtures.set(account.id, account.role);
	}
	sessions.set(account.id, await createFixturePlayerSession(account.id));
	return account;
}

export function createAuthCookie(_server: FastifyInstance, user: { id: string }): string {
	const cookie = sessions.get(user.id);
	if (!cookie) throw new Error('Missing authenticated test fixture');
	return cookie;
}
