import type { FastifyReply, FastifyRequest } from 'fastify';
import { beforeEach, describe, expect, it } from 'vitest';

import { getClanMembersList } from '../../src/Clan/Service/clanMember.service.js';
import { prisma } from '../../src/prisma.js';
import { createAccountSessionTx } from '../../src/User/Service/accountSession.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(async () => {
	await cleanDatabase();
});

async function openSession(userId: string, lastSeenAt: Date, revoked = false) {
	await prisma.$transaction(tx => createAccountSessionTx(tx, userId));
	await prisma.accountSession.updateMany({
		where: { userId },
		data: { issuedAt: lastSeenAt, lastSeenAt, revokedAt: revoked ? new Date() : null }
	});
}

describe('lista de miembros del clan', () => {
	it('marca como conectados solo a quienes usaron el juego en los últimos minutos', async () => {
		const active = await createTestUser({ withTutorial: false });
		const idle = await createTestUser({ withTutorial: false });
		const loggedOut = await createTestUser({ withTutorial: false });
		const neverIn = await createTestUser({ withTutorial: false });
		const clan = await prisma.clan.create({ data: { name: 'Presencia', leaderId: active.id, langs: [] } });
		for (const user of [active, idle, loggedOut, neverIn]) {
			await prisma.clanMember.create({ data: { userId: user.id, clanId: clan.id } });
		}

		const now = Date.now();
		await openSession(active.id, new Date(now - 60_000));
		await openSession(idle.id, new Date(now - 10 * 60_000));
		await openSession(loggedOut.id, new Date(now - 60_000), true);

		const members = await listAs(clan.id, idle.id);

		const online = Object.fromEntries(members.map(member => [member.userId, member.online]));
		expect(online).toEqual({
			[active.id]: true,
			[idle.id]: false,
			[loggedOut.id]: false,
			[neverIn.id]: false
		});
	});

	it('no le dice a quien no es del clan quién está conectado', async () => {
		const member = await createTestUser({ withTutorial: false });
		const outsider = await createTestUser({ withTutorial: false });
		const clan = await prisma.clan.create({ data: { name: 'Reservado', leaderId: member.id, langs: [] } });
		await prisma.clanMember.create({ data: { userId: member.id, clanId: clan.id } });
		await openSession(member.id, new Date(Date.now() - 60_000));

		const members = await listAs(clan.id, outsider.id);

		expect(members).toHaveLength(1);
		expect(members[0]).not.toHaveProperty('online');
	});
});

async function listAs(clanId: number, viewerId: string) {
	const req = { params: { clanId }, user: { id: viewerId } } as unknown as FastifyRequest;
	const reply = { send: (body: unknown) => body } as unknown as FastifyReply;
	return (await getClanMembersList(req, reply)) as unknown as { userId: string; online?: boolean }[];
}
