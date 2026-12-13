import { ClanHistoryType } from '@dinorpg/core/models/enums/ClanHistoryType.js';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setClanMemberOfficer } from '../../src/Clan/Service/clanMember.service.js';

const db = vi.hoisted(() => ({
	$queryRaw: vi.fn(),
	clanMember: { findUnique: vi.fn(), update: vi.fn() },
	clanHistory: { create: vi.fn() }
}));

vi.mock('../../src/prisma.js', () => ({ prisma: { $transaction: (operation: (tx: typeof db) => unknown) => operation(db) } }));
vi.mock('../../src/GameEvent/Service/gameEvent.service.js', () => ({ getActiveGameEvents: vi.fn() }));
vi.mock('../../src/Clan/Service/clanChampionship.service.js', () => ({ assertClanMembershipOpen: vi.fn() }));

async function setOfficer(officer: boolean) {
	const request = { user: { id: 'leader' }, params: { clanId: '2', memberId: '5' }, body: { officer } };
	const reply = { send: vi.fn() };
	await setClanMemberOfficer(
		request as unknown as Parameters<typeof setClanMemberOfficer>[0],
		reply as unknown as Parameters<typeof setClanMemberOfficer>[1]
	);
	return reply;
}

describe('clan officer authority', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		db.$queryRaw.mockResolvedValue([{ leaderId: 'leader' }]);
		db.clanMember.findUnique.mockResolvedValue({ userId: 'member', officer: false, user: { name: 'Member' } });
	});

	it('locks the clan before checking its leader and saves the appointment and its history together', async () => {
		await setOfficer(true);
		expect(db.$queryRaw.mock.calls[0][0].join(' ')).toContain('FOR UPDATE');
		expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.clanMember.update.mock.invocationCallOrder[0]);
		expect(db.clanMember.update).toHaveBeenCalledWith({
			where: { id: 5, clanId: 2 },
			data: { officer: true, rights: Object.values(ClanMemberRight) }
		});
		expect(db.clanHistory.create).toHaveBeenCalledWith({
			data: { clanId: 2, authorId: 'leader', type: ClanHistoryType.OFFICER_APPOINTED, authorMessage: 'Member' }
		});
	});

	it('rejects a former leader after the clan lock is acquired', async () => {
		db.$queryRaw.mockResolvedValue([{ leaderId: 'new-leader' }]);
		await expect(setOfficer(true)).rejects.toThrow('Permission denied');
		expect(db.clanMember.update).not.toHaveBeenCalled();
		expect(db.clanHistory.create).not.toHaveBeenCalled();
	});

	it('does not record another history entry when the member already has the requested role', async () => {
		const reply = await setOfficer(false);
		expect(reply.send).toHaveBeenCalledWith({ success: true, officer: false });
		expect(db.clanMember.update).not.toHaveBeenCalled();
		expect(db.clanHistory.create).not.toHaveBeenCalled();
	});
});
