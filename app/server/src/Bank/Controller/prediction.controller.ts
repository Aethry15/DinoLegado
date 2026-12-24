import { randomInt } from 'node:crypto';

import {
	type ChampionshipPick,
	PREDICTION_EGG_PERCENT,
	type PredictionBoard,
	type PredictionRecord
} from '@dinorpg/core/models/bank/championshipPrediction.js';
import { CLAN_EGG_ITEM_IDS, drawClanEggRank, isClanEggRank } from '@dinorpg/core/models/clan/clanEgg.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import type { Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { getItemMaxQuantity } from '../../Inventory/Service/getAllItemsData.service.js';
import { prisma } from '../../prisma.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';

type Tx = Prisma.TransactionClient;
const battleSelect = {
	startAt: true,
	finishedAt: true,
	leftClan: { select: { id: true, name: true } },
	rightClan: { select: { id: true, name: true } }
} as const;
const activePhases = ['groups', 'finals'];

export async function nowUtc(db: Tx) {
	const [row] = await db.$queryRaw<
		{ ms: bigint }[]
	>`SELECT floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint AS ms`;
	return new Date(Number(row.ms));
}

async function ownClans(db: Tx, userId: string) {
	const user = await db.user.findUniqueOrThrow({
		where: { id: userId },
		select: { clanId: true, ClanMember: { select: { clanId: true } }, leaderOf: { select: { id: true } } }
	});
	return new Set([user.clanId, user.ClanMember?.clanId, user.leaderOf?.id]);
}

export function predictionEgg(random = () => randomInt(1000000) / 1000000) {
	return random() < PREDICTION_EGG_PERCENT / 100 ? drawClanEggRank(random) : null;
}

export async function predictionBoard(userId: string): Promise<PredictionBoard> {
	const [clans, championship, picks] = await Promise.all([
		ownClans(prisma, userId),
		gameConfig.world.clanChampionshipEnabled
			? prisma.clanChampionship.findFirst({
					where: { finishedAt: null, phase: { in: activePhases } },
					orderBy: { startAt: 'desc' },
					select: { id: true, round: true, predictionCost: true, predictionPool: true }
				})
			: null,
		prisma.clanChampionshipPrediction.findMany({
			where: { userId },
			orderBy: { createdAt: 'desc' },
			include: { match: { select: { id: true, resolvedAt: true, winnerClanId: true, leftClanId: true } } }
		})
	]);
	const current = picks.find(p => p.championshipId === championship?.id && p.round === championship.round);
	const candidates =
		championship && !current
			? await prisma.clanChampionshipMatch.findMany({
					where: {
						championshipId: championship.id,
						round: championship.round,
						resolvedAt: null,
						battleId: { not: null }
					},
					orderBy: { slot: 'asc' },
					select: { id: true, leftClanId: true, rightClanId: true, battle: { select: battleSelect } }
				})
			: [];
	const now = await nowUtc(prisma);
	const matches = candidates.flatMap(({ id, leftClanId, rightClanId, battle }) => {
		if (
			!battle ||
			battle.finishedAt ||
			battle.startAt <= now ||
			battle.leftClan.id !== leftClanId ||
			battle.rightClan.id !== rightClanId ||
			clans.has(leftClanId) ||
			clans.has(rightClanId)
		)
			return [];
		return [{ matchId: id, startAt: battle.startAt.toISOString(), left: battle.leftClan, right: battle.rightClan }];
	});
	const history = picks.map((p): PredictionRecord => {
		const { match } = p;
		const named = (id: number) => (id === match.leftClanId ? p.leftName : p.rightName);
		const winner = match.resolvedAt ? match.winnerClanId : null;
		const status = !match.resolvedAt
			? 'pending'
			: winner === null
				? 'draw'
				: winner !== p.pickedClanId
					? 'missed'
					: p.claimedAt
						? 'claimed'
						: 'won';
		return {
			matchId: match.id,
			round: p.round,
			leftName: p.leftName,
			rightName: p.rightName,
			pickedName: named(p.pickedClanId),
			createdAt: p.createdAt.toISOString(),
			winnerName: winner === null ? null : named(winner),
			status,
			eggRank: (status === 'won' || status === 'claimed') && isClanEggRank(p.eggRank) ? p.eggRank : null
		};
	});
	return {
		cost: championship?.predictionCost ?? 0,
		...(championship?.predictionCost
			? {
					pot: championship.predictionPool,
					gold:
						(
							await prisma.userWallet.findUnique({
								where: { userId_type: { userId, type: 'GOLD' } },
								select: { amount: true }
							})
						)?.amount ?? 0
				}
			: {}),
		serverTime: now.toISOString(),
		round: championship?.round ?? null,
		matches,
		currentPickId: current?.match.id ?? null,
		history
	};
}

function closed(): never {
	throw new ExpectedError('predictionClosed', { statusCode: 409 });
}

export async function submitPrediction(userId: string, pick: ChampionshipPick) {
	return withUserGameplayTransaction(userId, async tx => {
		if (!gameConfig.world.clanChampionshipEnabled) closed();
		// Lock the scheduled pairing before checking the database clock. A delayed request cannot slip in after kick-off.
		await tx.$queryRaw`SELECT m."id" FROM "ClanChampionshipMatch" m
			JOIN "ClanChampionship" c ON c."id"=m."championshipId"
			JOIN "ClanBattle" b ON b."id"=m."battleId"
			WHERE m."id"=${pick.matchId} FOR NO KEY UPDATE OF c FOR SHARE OF m,b`;
		const match = await tx.clanChampionshipMatch.findUnique({
			where: { id: pick.matchId },
			include: {
				battle: { select: battleSelect },
				championship: { select: { phase: true, round: true, finishedAt: true, predictionCost: true } }
			}
		});
		if (!match) closed();
		const { championshipId, round, slot, battle, championship, leftClanId, rightClanId } = match;
		const previous = await tx.clanChampionshipPrediction.findUnique({
			where: { userId_championshipId_round: { userId, championshipId, round } }
		});
		if (previous) {
			if (previous.slot === slot && previous.pickedClanId === pick.clanId) return;
			throw new ExpectedError('predictionAlreadyPicked', { statusCode: 409 });
		}
		if (
			!battle ||
			match.resolvedAt ||
			battle.finishedAt ||
			championship.finishedAt ||
			round !== championship.round ||
			!activePhases.includes(championship.phase) ||
			leftClanId !== battle.leftClan.id ||
			rightClanId !== battle.rightClan.id ||
			(pick.clanId !== leftClanId && pick.clanId !== rightClanId)
		)
			closed();
		const clans = await ownClans(tx, userId);
		if (clans.has(leftClanId) || clans.has(rightClanId))
			throw new ExpectedError('predictionOwnClan', { statusCode: 403 });
		// Old clients that offered a free pick must never cause a debit.
		const amount = championship.predictionCost;
		if ((pick.acceptedCost ?? 0) !== amount) closed();
		if (amount > 0) {
			const paid = await tx.userWallet.updateMany({
				where: { userId, type: 'GOLD', amount: { gte: amount } },
				data: { amount: { decrement: amount } }
			});
			if (!paid.count) throw new ExpectedError('notEnoughGold');
			await tx.clanChampionship.update({
				where: { id: championshipId },
				data: { predictionPool: { increment: amount } }
			});
		}
		const now = await nowUtc(tx);
		if (battle.startAt <= now) closed();
		// Draw once, privately. A full inventory or a lost response can never change this pick's prize.
		await tx.clanChampionshipPrediction.create({
			data: {
				userId,
				championshipId,
				round,
				slot,
				amount,
				pickedClanId: pick.clanId,
				leftName: battle.leftClan.name,
				rightName: battle.rightClan.name,
				eggRank: predictionEgg()
			}
		});
	});
}

export async function claimPrediction(userId: string, matchId: number) {
	return withUserGameplayTransaction(userId, async tx => {
		const pick = await tx.clanChampionshipPrediction.findFirst({
			where: { userId, match: { id: matchId } },
			include: { match: { select: { resolvedAt: true, winnerClanId: true } } }
		});
		if (!pick?.match.resolvedAt || pick.match.winnerClanId !== pick.pickedClanId) {
			throw new ExpectedError('predictionNoPrize', { statusCode: 409 });
		}
		if (pick.claimedAt) return;
		const { championshipId, round, eggRank } = pick;
		const marked = await tx.clanChampionshipPrediction.updateMany({
			where: { userId, championshipId, round, claimedAt: null },
			data: { claimedAt: new Date() }
		});
		if (!marked.count) return;
		await awardPrediction(tx, userId, eggRank);
	});
}
export async function awardPrediction(tx: Tx, userId: string, eggRank: string | null) {
	const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { shopKeeper: true } });
	const items: number[] = [Item.BOX_RARE];
	if (isClanEggRank(eggRank)) items.push(CLAN_EGG_ITEM_IDS[eggRank]);
	for (const itemId of items) {
		const limit = getItemMaxQuantity({ ...user, rewards: [] }, itemList[itemId as Item]);
		// Conditional increment is atomic even against other inventory grants. Roll back the whole claim on failure.
		const added = await tx.$executeRaw`INSERT INTO "user_items" ("userId","itemId","quantity")
				VALUES (${userId}::uuid,${itemId},1)
				ON CONFLICT ("itemId","userId") DO UPDATE SET "quantity"="user_items"."quantity"+1
				WHERE "user_items"."quantity" < ${limit}`;
		if (!added) throw new ExpectedError('predictionFull', { statusCode: 409 });
	}
}
