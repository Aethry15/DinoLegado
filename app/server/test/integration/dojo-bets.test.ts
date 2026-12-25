import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { beforeEach, expect, it } from 'vitest';

import { betDojo, claimDojo, dojoBoard } from '../../src/Bank/Controller/dojoBet.controller.js';
import { freezeDojoSettlement } from '../../src/Dojo/Service/dojoBalance.service.js';
import { kickoff, resolveFixtures } from '../../src/Dojo/Service/dojoFixtures.js';
import { prisma } from '../../src/prisma.js';
import { TournamentManager } from '../../src/utils/tournamentManager.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(cleanDatabase);
async function setup() {
	const { id: userId } = await createTestUser();
	const { id: tournamentId } = await prisma.tournament.create({ data: { teamRace: '1' } });
	const team = async () => {
		const { id } = await createTestUser();
		const dojo = await prisma.dojo.create({ data: { userId: id } });
		const t = await prisma.tournamentTeam.create({ data: { tournamentId, dojoId: dojo.id } });
		await prisma.dojo.update({ where: { id: dojo.id }, data: { tournamentTeamId: t.id } });
		return { id: t.id, user: id };
	};
	const left = await team(),
		right = await team();
	const fixture = await prisma.dojoFixture.create({
		data: {
			step: 0,
			slot: 1,
			pool: 0,
			tournamentId,
			startAt: new Date(Date.now() + 60000),
			leftId: left.id,
			rightId: right.id
		}
	});
	const fund = (amount: number) => prisma.userWallet.updateMany({ where: { userId, type: 'GOLD' }, data: { amount } });
	await fund(10000);
	const pick = { matchId: fixture.id, pickLeft: true };
	return { userId, tournamentId, left, right, fixture, pick, fund };
}

it('charges once under retries, locks the choice and pays the winning account once', async () => {
	const { userId, tournamentId, pick, left, right } = await setup();
	expect((await dojoBoard(userId)).matches).toHaveLength(1);
	await Promise.all([betDojo(userId, pick), betDojo(userId, pick)]);
	await expect(betDojo(userId, { ...pick, pickLeft: false })).rejects.toThrow();
	expect(await dojoBoard(userId)).toMatchObject({
		gold: 5000,
		pot: 5000,
		history: [{ status: 'pending', eggRank: null }]
	});
	await expect(claimDojo(userId, pick.matchId)).rejects.toThrow();
	await prisma.dojoBet.updateMany({ data: { eggRank: 'F' } });
	await prisma.fightArchive.create({
		data: {
			tournamentId,
			tournamentStep: 0,
			tournamentTeamLeftId: left.id,
			tournamentTeamRightId: right.id,
			result: true,
			seed: 'test',
			fighters: '[]',
			steps: '[]'
		}
	});
	await prisma.$transaction(tx => resolveFixtures(tx, tournamentId, 0));
	await Promise.all([claimDojo(userId, pick.matchId), claimDojo(userId, pick.matchId)]);
	expect((await dojoBoard(userId)).history[0]).toMatchObject({ status: 'claimed', eggRank: 'F' });
	for (const itemId of [Item.BOX_RARE, Item.CLAN_EGG_F])
		expect(await prisma.userItems.findFirst({ where: { userId, itemId } })).toMatchObject({ quantity: 1 });
	expect((await prisma.$transaction(tx => freezeDojoSettlement(tx, tournamentId, [left.user], false))).base).toBe(5000);
});
it('forbids own fights, insufficient gold, byes and late bets', async () => {
	const { userId, pick, fund, left, right, fixture } = await setup();
	expect((await dojoBoard(left.user)).matches).toEqual([]);
	await expect(betDojo(right.user, pick)).rejects.toThrow();
	await fund(4999);
	await expect(betDojo(userId, pick)).rejects.toThrow();
	await fund(10000);
	await prisma.dojoFixture.update({ where: { id: fixture.id }, data: { rightId: null } });
	await expect(betDojo(userId, pick)).rejects.toThrow();
	await prisma.dojoFixture.update({ where: { id: fixture.id }, data: { rightId: right.id, startAt: new Date(0) } });
	await expect(betDojo(userId, pick)).rejects.toThrow();
	expect(await dojoBoard(userId)).toMatchObject({ gold: 10000, pot: 0, history: [] });
});
it('refunds cancelled matches exactly once and reconciles the pool', async () => {
	const { userId, tournamentId, pick } = await setup();
	await betDojo(userId, pick);
	for (let i = 0; i < 2; i++)
		expect((await prisma.$transaction(tx => freezeDojoSettlement(tx, tournamentId, [], true))).base).toBe(0);
	expect(await dojoBoard(userId)).toMatchObject({ gold: 10000, pot: 0, history: [{ status: 'draw' }] });
});
it('persists the draw before six, plays it once and opens the next round', async () => {
	const { tournamentId, start } = await edition(33);
	await TournamentManager.generatePoolBrackets(tournamentId, start);
	await TournamentManager.poolsRound0Job();
	expect(await prisma.fightArchive.count()).toBe(0);
	const { id } = await createTestUser();
	const board = await dojoBoard(id);
	expect(board.matches).toHaveLength(1);
	expect(board.matches[0].startAt).toBe(kickoff(start, 0).toISOString());
	await TournamentManager.poolsRound0Job(prisma, true);
	await TournamentManager.poolsRound0Job(prisma, true);
	expect(await prisma.fightArchive.count()).toBe(32);
	expect((await dojoBoard(id)).matches).toHaveLength(16);
	expect([0, 1, 2, 10, 11, 12, 13, 14].map(s => (+kickoff(start, s) - +start) / 3600000)).toEqual([
		6, 12, 36, 60, 84, 108, 132, 156
	]);
}, 90000);

async function edition(count: number) {
	const start = new Date(Date.now() - 3600000);
	const { id: tournamentId } = await prisma.tournament.create({
		data: { date: new Date(+start - 14 * 86400000), teamRace: String(RaceEnum.MOUEFFE) }
	});
	for (let i = 0; i < count; i++) {
		const { id: userId } = await createTestUser();
		const d = await createTestDinoz({ userId });
		const dojo = await prisma.dojo.create({ data: { userId } });
		await prisma.tournamentTeam.create({
			data: {
				Tournament: { connect: { id: tournamentId } },
				dojoId: dojo.id,
				dojo: { connect: { id: dojo.id } },
				dinoz: { connect: { id: d.id } }
			}
		});
	}
	return { start, tournamentId };
}
it('accepts one stake in each of eight rounds and reconciles the full bracket', async () => {
	const { start, tournamentId } = await edition(64);
	const { id: userId } = await createTestUser();
	await prisma.userWallet.updateMany({ where: { userId, type: 'GOLD' }, data: { amount: 50000 } });
	await TournamentManager.generatePoolBrackets(tournamentId, start);
	const sizes = [32, 32, 16, 16, 8, 4, 2, 1];
	for (let i = 0; i < 8; i++) {
		const board = await dojoBoard(userId);
		expect(board.round).toBe(i + 1);
		expect(board.matches).toHaveLength(sizes[i]);
		await betDojo(userId, { matchId: board.matches[0].matchId, pickLeft: i % 2 === 0 });
		if (i === 0) await TournamentManager.poolsRound0Job(prisma, true);
		else if (i === 1) await TournamentManager.poolsRound1Job(prisma, true);
		else if (i === 2) await TournamentManager.poolsRound2Job(prisma, true);
		else await TournamentManager.finalsRoundJob(i - 3, prisma, true);
		const latest = (await dojoBoard(userId)).history[0];
		expect(['won', 'missed']).toContain(latest.status);
		if (latest.status === 'missed') await expect(claimDojo(userId, latest.matchId)).rejects.toThrow();
	}
	expect(await dojoBoard(userId)).toMatchObject({ round: null, gold: 10000, pot: 40000 });
	expect(await prisma.dojoBet.count({ where: { userId, refunded: false } })).toBe(8);
}, 120000);
