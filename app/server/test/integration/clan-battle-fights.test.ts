import { randomUUID } from 'node:crypto';

import { beforeEach, expect, it } from 'vitest';

import { getClanBattle, getClanBattleFights, openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(cleanDatabase);

async function call(handler: unknown, userId: string, battleId: number): Promise<any> {
	let sent: unknown;
	const reply = { header: () => reply, send: (value: unknown) => (sent = value) };
	await (handler as (req: unknown, reply: unknown) => Promise<unknown>)(
		{ user: { id: userId }, params: { battleId } },
		reply
	);
	return sent;
}

it('gives every fight of the battle, the latest first, while the board keeps only the last ones', async () => {
	const [user, rival] = [await createTestUser(), await createTestUser()];
	const left = await prisma.clan.create({ data: { name: 'Alpha', leaderId: user.id, langs: [] } });
	const right = await prisma.clan.create({ data: { name: 'Bravo', leaderId: rival.id, langs: [] } });
	const start = new Date(Date.now() - 60_000);
	const [battle, other] = [
		await openClanBattle(prisma, left.id, right.id, start),
		await openClanBattle(prisma, right.id, left.id, start)
	];
	const fight = (battleId: number, i: number) => ({
		battleId,
		archiveId: randomUUID(),
		attackerSide: 'left' as const,
		attackerWon: i % 2 === 0,
		x: 3,
		y: 4,
		attacker: `Dino ${i}`,
		defender: 'Rival',
		fighters: 2,
		losses: [{ id: 1, side: 'left', x: 3, y: 4, lost: 5, dead: false }]
	});
	await prisma.clanBattleFight.createMany({ data: Array.from({ length: 57 }, (_, i) => fight(battle.id, i)) });
	await prisma.clanBattleFight.create({ data: fight(other.id, 99) });

	const { fights } = await call(getClanBattleFights, user.id, battle.id);
	expect(fights.map((row: { attacker: string }) => row.attacker)).toEqual(
		Array.from({ length: 57 }, (_, i) => `Dino ${56 - i}`)
	);
	expect(fights[0]).not.toHaveProperty('losses');

	const view = await call(getClanBattle, user.id, battle.id);
	expect(view.fights).toHaveLength(20);
	expect(view.fights[0]).toEqual({ ...fights[0], losses: [expect.objectContaining({ lost: 5 })] });
});
