import {
	DOJO_STAKE,
	type DojoBoard,
	type DojoPick,
	type PredictionRecord
} from '@dinorpg/core/models/bank/championshipPrediction.js';
import { isClanEggRank } from '@dinorpg/core/models/clan/clanEgg.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import type { DojoFixture, Prisma } from '../../../../prisma/index.js';
import { lockDojoEdition } from '../../Dojo/Service/dojoBalance.service.js';
import { roundNumber } from '../../Dojo/Service/dojoFixtures.js';
import { prisma } from '../../prisma.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { awardPrediction, nowUtc, predictionEgg } from './prediction.controller.js';

async function opponents(tx: Prisma.TransactionClient, userId: string, fixtures: DojoFixture[]) {
	const ids = fixtures.flatMap(m => [m.leftId, m.rightId]).filter((id): id is string => !!id);
	const teams = await tx.tournamentTeam.findMany({
		where: { id: { in: ids } },
		select: { id: true, tournamentId: true, dojo: { select: { user: { select: { id: true, name: true } } } } }
	});
	return fixtures.flatMap(m => {
		const owner = (id: string | null) => teams.find(t => t.id === id && t.tournamentId === m.tournamentId)?.dojo?.user;
		const a = owner(m.leftId),
			b = owner(m.rightId);
		if (!a || !b || a.id === b.id || a.id === userId || b.id === userId) return [];
		return [
			{ matchId: m.id, startAt: m.startAt.toISOString(), left: { id: 1, name: a.name }, right: { id: 2, name: b.name } }
		];
	});
}

export async function dojoBoard(userId: string): Promise<DojoBoard> {
	const [now, t, wallet, bets] = await Promise.all([
		nowUtc(prisma),
		prisma.tournament.findFirst({ orderBy: { date: 'desc' }, select: { id: true, cashPrice: true } }),
		prisma.userWallet.findUnique({ where: { userId_type: { userId, type: 'GOLD' } } }),
		prisma.dojoBet.findMany({ where: { userId }, include: { match: true }, orderBy: { createdAt: 'desc' } })
	]);
	const fixtures = t
		? await prisma.dojoFixture.findMany({
				where: { tournamentId: t.id, closed: false, resolved: false, startAt: { gt: now } },
				orderBy: [{ step: 'asc' }, { pool: 'asc' }, { slot: 'asc' }]
			})
		: [];
	const step = fixtures[0]?.step;
	const current = bets.find(b => b.tournamentId === t?.id && b.step === step);
	const history = bets.map((b): PredictionRecord => {
		const name = (left: boolean) => (left ? b.leftName : b.rightName);
		const winner = b.match.leftWon;
		const status = b.refunded
			? 'draw'
			: winner === null
				? 'pending'
				: winner !== b.pickLeft
					? 'missed'
					: b.claimedAt
						? 'claimed'
						: 'won';
		return {
			matchId: b.matchId,
			round: roundNumber(b.step),
			createdAt: b.createdAt.toISOString(),
			leftName: b.leftName,
			rightName: b.rightName,
			pickedName: name(b.pickLeft),
			winnerName: winner === null ? null : name(winner),
			status,
			eggRank: (status === 'won' || status === 'claimed') && isClanEggRank(b.eggRank) ? b.eggRank : null
		};
	});
	return {
		gold: wallet?.amount ?? 0,
		pot: t?.cashPrice ?? 0,
		serverTime: now.toISOString(),
		round: step === undefined ? null : roundNumber(step),
		currentPickId: current?.matchId ?? null,
		history,
		matches:
			current || !fixtures.length
				? []
				: await opponents(
						prisma,
						userId,
						fixtures.filter(f => f.step === step)
					)
	};
}

function closed(): never {
	throw new ExpectedError('predictionClosed', { statusCode: 409 });
}
export async function betDojo(userId: string, pick: DojoPick) {
	return withUserGameplayTransaction(userId, async tx => {
		const t = await tx.tournament.findFirst({ orderBy: { date: 'desc' }, select: { id: true } });
		if (!t) closed();
		const tournamentId = t.id;
		await lockDojoEdition(tx, tournamentId);
		await tx.$queryRaw`SELECT id FROM "Tournament" WHERE id=${tournamentId}::uuid FOR UPDATE`;
		const m = await tx.dojoFixture.findUnique({ where: { id: pick.matchId } });
		if (!m || m.tournamentId !== tournamentId) closed();
		const step = m.step;
		const previous = await tx.dojoBet.findUnique({
			where: { userId_tournamentId_step: { userId, tournamentId, step } }
		});
		if (previous) {
			if (previous.matchId === m.id && previous.pickLeft === pick.pickLeft) return;
			throw new ExpectedError('predictionAlreadyPicked', { statusCode: 409 });
		}
		if (m.closed || m.resolved) closed();
		const [pair] = await opponents(tx, userId, [m]);
		if (!pair) closed();
		const paid = await tx.userWallet.updateMany({
			where: { userId, type: 'GOLD', amount: { gte: DOJO_STAKE } },
			data: { amount: { decrement: DOJO_STAKE } }
		});
		if (!paid.count) throw new ExpectedError('notEnoughGold');
		if (m.startAt <= (await nowUtc(tx))) closed();
		await tx.dojoBet.create({
			data: {
				userId,
				tournamentId,
				step,
				...pick,
				amount: DOJO_STAKE,
				eggRank: predictionEgg(),
				leftName: pair.left.name,
				rightName: pair.right.name
			}
		});
		await tx.tournament.update({ where: { id: tournamentId }, data: { cashPrice: { increment: DOJO_STAKE } } });
	});
}

export async function claimDojo(userId: string, matchId: number) {
	return withUserGameplayTransaction(userId, async tx => {
		const bet = await tx.dojoBet.findFirst({ where: { userId, matchId }, include: { match: true } });
		if (!bet || bet.refunded || !bet.match.resolved || bet.match.leftWon !== bet.pickLeft)
			throw new ExpectedError('predictionNoPrize', { statusCode: 409 });
		const marked = await tx.dojoBet.updateMany({
			where: { userId, matchId, claimedAt: null },
			data: { claimedAt: new Date() }
		});
		if (marked.count) await awardPrediction(tx, userId, bet.eggRank);
	});
}
