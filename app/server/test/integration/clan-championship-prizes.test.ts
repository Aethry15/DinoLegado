import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import { expect, it } from 'vitest';

import { openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
import { advanceClanChampionships } from '../../src/Clan/Service/clanChampionship.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

it.each([0, 5000])(
	'with a pool of %i pays each member the full placement bonus once at closing, including when two workers finish the final',
	async pool => {
		await cleanDatabase();
		const startAt = new Date('2025-12-15T20:00:00Z');
		const { id: championshipId } = await prisma.clanChampionship.create({
			data: {
				predictionPool: pool,
				predictionCost: pool,
				registrationAt: startAt,
				registrationEndAt: startAt,
				startAt,
				round: 7,
				phase: 'finals'
			}
		});
		const clans: number[] = [];
		const players: string[] = [];
		for (let rank = 1; rank <= 9; rank++) {
			const { id: userId } = await createTestUser({ withWallets: rank !== 8 });
			const { id: clanId } = await prisma.clan.create({ data: { name: 'Clan' + rank, leaderId: userId, langs: [] } });
			await prisma.clanMember.create({ data: { clanId, userId } });
			await prisma.clanChampionshipEntry.create({ data: { championshipId, clanId } });
			clans.push(clanId);
			players.push(userId);
		}
		const { id: secondMember } = await createTestUser();
		await prisma.clanMember.create({ data: { clanId: clans[0], userId: secondMember } });
		players.push(secondMember);
		const itemId = Item.GOLDEN_NAPODINO;
		await prisma.userItems.create({ data: { userId: secondMember, itemId, quantity: itemList[itemId].maxQuantity } });

		const battle = await openClanBattle(prisma, clans[0], clans[1], startAt);
		const match = (round: number, slot: number, left: number, right: number) => ({
			championshipId,
			round,
			slot,
			leftClanId: clans[left - 1],
			rightClanId: clans[right - 1],
			winnerClanId: clans[left - 1],
			resolvedAt: startAt
		});
		await prisma.clanChampionshipMatch.createMany({
			data: [
				match(5, 1, 1, 8),
				match(5, 2, 4, 5),
				match(5, 3, 2, 7),
				match(5, 4, 3, 6),
				match(6, 1, 1, 4),
				match(6, 2, 2, 3),
				{ championshipId, round: 7, slot: 1, leftClanId: clans[0], rightClanId: clans[1], battleId: battle.id }
			]
		});
		const balances = async (type: 'GOLD' | 'TREASURE_TICKET' = 'GOLD') => {
			const wallets = await prisma.userWallet.findMany({ where: { type, userId: { in: players } } });
			return players.map(id => wallets.find(w => w.userId === id)?.amount ?? 0);
		};
		const inventory = async () => {
			const items = await prisma.userItems.findMany({ where: { itemId, userId: { in: players } } });
			return players.map(id => items.find(item => item.userId === id)?.quantity ?? 0);
		};
		const before = await balances();
		const ticketsBefore = await balances('TREASURE_TICKET');
		const itemsBefore = await inventory();
		await advanceClanChampionships();
		expect(await balances()).toEqual(before);
		expect(await balances('TREASURE_TICKET')).toEqual(ticketsBefore);
		expect(await inventory()).toEqual(itemsBefore);
		await prisma.clanBattle.update({
			where: { id: battle.id },
			data: { leftScore: 10, rightScore: 5, finishedAt: new Date() }
		});
		await Promise.all([advanceClanChampionships(), advanceClanChampionships()]);
		await advanceClanChampionships();

		const gold = [
			600_000 + pool / 2,
			500_000,
			400_000,
			400_000,
			300_000,
			300_000,
			300_000,
			300_000,
			200_000,
			600_000 + pool / 2
		];
		const tickets = [300, 250, 200, 200, 150, 150, 150, 150, 100, 300];
		// The last champion already has the maximum number of Golden Napodinos.
		const napodinos = [2, 2, 1, 1, 1, 1, 1, 1, 0, 0];
		expect((await balances('TREASURE_TICKET')).map((amount, i) => amount - ticketsBefore[i])).toEqual(tickets);
		expect((await inventory()).map((amount, i) => amount - itemsBefore[i])).toEqual(napodinos);
		expect((await balances()).map((amount, i) => amount - before[i])).toEqual(gold);
		const notices = await prisma.notification.findMany({ where: { type: NotificationType.CLAN_CHAMPIONSHIP_REWARD } });
		expect(notices).toHaveLength(players.length);
		for (const [i, userId] of players.entries()) {
			const notice = notices.find(n => n.userId === userId);
			const rewards = JSON.parse(String(notice?.content)) as { rewardType: string; value: number; quantity: number }[];
			expect(rewards.filter(r => r.rewardType === 'gold').map(r => r.value)).toEqual([gold[i]]);
			expect(rewards.filter(r => r.rewardType === 'item')).toEqual(
				napodinos[i] ? [{ rewardType: 'item', value: itemId, quantity: napodinos[i] }] : []
			);
			expect(rewards).toContainEqual(expect.objectContaining({ rewardType: 'epic', value: Reward.CH1X3A }));
			expect(rewards).toContainEqual(
				expect.objectContaining({
					rewardType: 'treasureTicket',
					value: tickets[i],
					quantity: tickets[i]
				})
			);
		}
		const logs = await prisma.gameLog.findMany({ where: { type: 'GoldWon', userId: { in: players } } });
		expect(logs).toHaveLength(players.length);
		expect(logs.find(log => log.userId === secondMember)?.metadata).toMatchObject({
			source: 'clanChampionship',
			championshipId,
			clanId: clans[0],
			placement: 'champion',
			amount: 600_000 + pool / 2,
			previousAmount: before[9],
			newAmount: before[9] + (600_000 + pool / 2)
		});
	}
);
