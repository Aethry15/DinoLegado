import { Item } from '@dinorpg/core/models/items/itemList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { predictionEgg } from '../../src/Bank/Controller/prediction.controller.js';
import { openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
import gameConfig from '../../src/config/game.config.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

let app: FastifyInstance;
const enabled = gameConfig.world.clanChampionshipEnabled;
const url = '/api/bank/predictions';
beforeAll(async () => {
	gameConfig.world.clanChampionshipEnabled = true;
	app = await buildServer({ startBackgroundJobs: false });
	await app.ready();
});
afterAll(async () => {
	gameConfig.world.clanChampionshipEnabled = enabled;
	await app.close();
});
beforeEach(async () => {
	await cleanDatabase();
});

async function fixture() {
	const user = await createTestUser({ withTutorial: false });
	const userId = user.id;
	const headers = { cookie: await createFixturePlayerSession(userId) };
	const now = Date.now();
	const championship = await prisma.clanChampionship.create({
		data: {
			registrationAt: new Date(now - 30000),
			registrationEndAt: new Date(now - 20000),
			startAt: new Date(now - 10000),
			phase: 'groups',
			round: 2
		}
	});
	const championshipId = championship.id;
	async function pair(slot: number, round = 2) {
		const team = async (name: string) =>
			prisma.clan.create({ data: { name: name + slot, leaderId: (await createTestUser()).id, langs: [] } });
		const left = await team('Alpha'),
			right = await team('Bravo');
		const battle = await openClanBattle(prisma, left.id, right.id, new Date(Date.now() + 60000));
		const match = await prisma.clanChampionshipMatch.create({
			data: {
				championshipId,
				round,
				slot,
				battleId: battle.id,
				leftClanId: left.id,
				rightClanId: right.id
			}
		});
		return { pick: { matchId: match.id, clanId: left.id }, rightId: right.id, battleId: battle.id };
	}
	const first = await pair(0);
	const submit = (payload = first.pick) => app.inject({ method: 'POST', url, headers, payload });
	const board = () => app.inject({ url, headers });
	const claim = () =>
		app.inject({ method: 'POST', url: url + '/claim', headers, payload: { matchId: first.pick.matchId } });
	const resolve = (winnerClanId: number | null) =>
		prisma.clanChampionshipMatch.update({
			where: { id: first.pick.matchId },
			data: { winnerClanId, resolvedAt: new Date() }
		});
	const inventory = () =>
		prisma.userItems.findMany({
			where: { userId },
			orderBy: { itemId: 'asc' },
			select: { itemId: true, quantity: true }
		});
	return { userId, headers, championshipId, pair, submit, board, claim, resolve, inventory, ...first };
}

it('draws the bonus strictly below 20 percent and uses the CDC weights', () => {
	expect(predictionEgg(() => 0.2)).toBeNull();
	expect(predictionEgg(() => 0)).toBe('F');
	const rolls = [0.199999, 0.999999];
	expect(predictionEgg(() => rolls.shift()!)).toBe('SSS');
	expect(Array.from({ length: 100 }, (_, n) => predictionEgg(() => n / 100)).filter(Boolean)).toHaveLength(20);
});

it('hides own battles, byes and started matches, enforcing the same checks on direct requests', async () => {
	const f = await fixture();
	const other = await f.pair(1);
	await prisma.clanMember.create({ data: { userId: f.userId, clanId: f.rightId } });
	await prisma.clanChampionshipMatch.create({
		data: { championshipId: f.championshipId, round: 2, slot: 2, leftClanId: f.rightId }
	});
	expect((await app.inject({ url })).statusCode).toBeGreaterThanOrEqual(400);
	expect((await f.board()).json().matches.map((m: { matchId: number }) => m.matchId)).toEqual([other.pick.matchId]);
	expect((await f.submit()).statusCode).toBe(403);
	expect((await f.submit({ ...other.pick, clanId: f.rightId })).statusCode).toBe(409);
	await prisma.$executeRaw`UPDATE "ClanBattle" SET "startAt" = clock_timestamp() WHERE id=${other.battleId}`;
	expect((await f.board()).json().matches).toEqual([]);
	expect((await f.submit(other.pick)).statusCode).toBe(409);
	expect(await prisma.clanChampionshipPrediction.count()).toBe(0);
});

it('handles competing submissions, replays and the next round without modifying any currency', async () => {
	const f = await fixture();
	const before = await prisma.userWallet.findMany({ where: { userId: f.userId }, orderBy: { id: 'asc' } });
	const second = await f.pair(1);
	const results = await Promise.all([f.submit(), f.submit(second.pick)]);
	expect(results.map(r => r.statusCode).sort()).toEqual([200, 409]);
	const accepted = results[0].statusCode === 200 ? f.pick : second.pick;
	expect((await f.submit(accepted)).statusCode).toBe(200);
	const current = (await f.board()).json();
	expect(current.currentPickId).toBe(accepted.matchId);
	expect(current.matches).toEqual([]);
	expect(current.history).toHaveLength(1);
	expect(current.history[0].status).toBe('pending');
	const next = await f.pair(2, 3);
	expect((await f.submit(next.pick)).statusCode).toBe(409);
	await prisma.clanChampionship.update({ where: { id: f.championshipId }, data: { round: 3 } });
	expect((await f.submit(next.pick)).statusCode).toBe(200);
	expect(await prisma.userWallet.findMany({ where: { userId: f.userId }, orderBy: { id: 'asc' } })).toEqual(before);
});

it('waits for the official result and grants one rare box and at most one egg even after concurrent claims', async () => {
	const f = await fixture();
	expect((await f.submit()).statusCode).toBe(200);
	await prisma.clanChampionshipPrediction.updateMany({ data: { eggRank: 'SSS' } });
	expect((await f.board()).json().history[0].eggRank).toBeNull();
	expect((await f.claim()).statusCode).toBe(409);
	await f.resolve(f.pick.clanId);
	expect((await f.board()).json().history[0]).toMatchObject({ status: 'won', eggRank: 'SSS' });
	const other = await createTestUser({ withTutorial: false });
	const cookie = await createFixturePlayerSession(other.id);
	expect((await app.inject({ url, headers: { cookie } })).json().history).toEqual([]);
	expect(
		(
			await app.inject({
				method: 'POST',
				url: url + '/claim',
				headers: { cookie },
				payload: { matchId: f.pick.matchId }
			})
		).statusCode
	).toBe(409);
	const claims = await Promise.all([f.claim(), f.claim()]);
	expect(claims.map(c => c.statusCode)).toEqual([200, 200]);
	expect(await f.inventory()).toEqual([
		{ itemId: Item.CLAN_EGG_SSS, quantity: 1 },
		{ itemId: Item.BOX_RARE, quantity: 1 }
	]);
	expect((await f.board()).json().history[0].status).toBe('claimed');
});

it('rolls the whole prize back on full inventory and allows retry without rerolling', async () => {
	const f = await fixture();
	await f.submit();
	await prisma.clanChampionshipPrediction.updateMany({ data: { eggRank: 'F' } });
	await f.resolve(f.pick.clanId);
	await prisma.userItems.create({ data: { userId: f.userId, itemId: Item.CLAN_EGG_F, quantity: 99 } });
	expect((await f.claim()).statusCode).toBe(409);
	expect(await f.inventory()).toEqual([{ itemId: Item.CLAN_EGG_F, quantity: 99 }]);
	expect((await f.board()).json().history[0]).toMatchObject({ status: 'won', eggRank: 'F' });
	await prisma.userItems.updateMany({ where: { userId: f.userId }, data: { quantity: 98 } });
	expect((await f.claim()).statusCode).toBe(200);
	expect(await f.inventory()).toEqual([
		{ itemId: Item.CLAN_EGG_F, quantity: 99 },
		{ itemId: Item.BOX_RARE, quantity: 1 }
	]);
});

it.each(['draw', 'missed', 'won'])('settles a %s with no extra egg', async status => {
	const f = await fixture();
	await f.submit();
	await prisma.clanChampionshipPrediction.updateMany({ data: { eggRank: null } });
	await f.resolve(status === 'draw' ? null : status === 'won' ? f.pick.clanId : f.rightId);
	expect((await f.board()).json().history[0].status).toBe(status);
	expect((await f.claim()).statusCode).toBe(status === 'won' ? 200 : 409);
	expect(await f.inventory()).toEqual(status === 'won' ? [{ itemId: Item.BOX_RARE, quantity: 1 }] : []);
});

it('requires informed consent, checks gold, and funds only the CDC pool once', async () => {
	const f = await fixture();
	await prisma.clanChampionship.update({ where: { id: f.championshipId }, data: { predictionCost: 5000 } });
	const where = { userId: f.userId, type: 'GOLD' as const };
	await prisma.userWallet.updateMany({ where, data: { amount: 4999 } });
	const paid = { ...f.pick, acceptedCost: 5000 };
	expect((await f.submit()).statusCode).toBe(409);
	expect((await f.submit(paid)).statusCode).toBeGreaterThanOrEqual(400);
	expect((await f.board()).json()).toMatchObject({ cost: 5000, pot: 0, gold: 4999 });
	await prisma.userWallet.updateMany({ where, data: { amount: 10000 } });
	expect((await f.submit()).statusCode).toBe(409);
	const results = await Promise.all([f.submit(paid), f.submit(paid)]);
	expect(results.map(r => r.statusCode)).toEqual([200, 200]);
	expect((await f.board()).json()).toMatchObject({ cost: 5000, pot: 5000, gold: 5000 });
	expect(await prisma.dojoBet.count()).toBe(0);
});
