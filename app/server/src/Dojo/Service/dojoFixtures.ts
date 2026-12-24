import type { Prisma } from '../../../../prisma/index.js';

type Tx = Prisma.TransactionClient;
export const roundNumber = (step: number) => (step < 10 ? step + 1 : step - 6);
export const kickoff = (start: Date, step: number) =>
	new Date(start.getTime() + [6, 12, 36, 60, 84, 108, 132, 156][roundNumber(step) - 1] * 3600000);

export async function closeFixtures(tx: Tx, tournamentId: string, step: number) {
	await tx.dojoFixture.updateMany({ where: { tournamentId, step, closed: false }, data: { closed: true } });
}

// Called under the edition lock after the round commits. Never pay a changed pairing.
export async function resolveFixtures(tx: Tx, tournamentId: string, step?: number) {
	const fixtures = await tx.dojoFixture.findMany({ where: { tournamentId, step, resolved: false } });
	if (!fixtures.length) return;
	const fights = await tx.fightArchive.findMany({
		where: { tournamentId, tournamentStep: step },
		select: { tournamentStep: true, tournamentTeamLeftId: true, tournamentTeamRightId: true, result: true, seed: true }
	});
	for (const f of fixtures) {
		const result =
			f.leftId && f.rightId
				? fights.find(
						a =>
							a.tournamentStep === f.step &&
							a.tournamentTeamLeftId === f.leftId &&
							a.tournamentTeamRightId === f.rightId &&
							a.seed !== 'bye'
					)?.result
				: null;
		await tx.dojoFixture.update({
			where: { id: f.id },
			data: { closed: true, resolved: true, leftWon: result ?? null }
		});
		if (result != null) continue;
		const bets = await tx.dojoBet.findMany({ where: { matchId: f.id, refunded: false }, orderBy: { userId: 'asc' } });
		for (const bet of bets) {
			await tx.userWallet.update({
				where: { userId_type: { userId: bet.userId, type: 'GOLD' } },
				data: { amount: { increment: bet.amount } }
			});
		}
		if (bets.length) {
			await tx.dojoBet.updateMany({ where: { matchId: f.id }, data: { refunded: true } });
			await tx.tournament.update({
				where: { id: tournamentId },
				data: { cashPrice: { decrement: bets.reduce((n, b) => n + b.amount, 0) } }
			});
		}
	}
}
