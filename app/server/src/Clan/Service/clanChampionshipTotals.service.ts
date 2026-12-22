import type { ClanBattleLoss } from '@dinorpg/core/models/clan/clanBattle.js';
import { isClanChampionshipShown } from '@dinorpg/core/models/clan/clanChampionship.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';

import type { Prisma } from '../../../../prisma/index.js';
import { prisma } from '../../prisma.js';
import { clanBattleDamage } from './clanBattleDamage.js';

/** Replays read at once when completing old fights: each one is a long text. */
const REPLAY_BATCH = 20;

type RecordedFight = { id: number; archiveId: string; losses: ClanBattleLoss[] };

/** Fights recorded before the damage was kept: works it out from their replay, once, and saves it. */
async function completeDamage(fights: RecordedFight[], dinozOfUnit: ReadonlyMap<number, number>) {
	const pending = fights.filter(fight => fight.losses.some(loss => loss.dealt === undefined));
	for (let start = 0; start < pending.length; start += REPLAY_BATCH) {
		const batch = pending.slice(start, start + REPLAY_BATCH);
		const archives = await prisma.fightArchive.findMany({
			where: { id: { in: batch.map(fight => fight.archiveId) } },
			select: { id: true, steps: true, fighters: true }
		});
		for (const fight of batch) {
			const archive = archives.find(candidate => candidate.id === fight.archiveId);
			const dealt = archive
				? clanBattleDamage(JSON.parse(archive.steps) as FightStep[], JSON.parse(archive.fighters))
				: new Map<number, number>();
			for (const loss of fight.losses) loss.dealt = dealt.get(dinozOfUnit.get(loss.id) ?? 0) ?? 0;
			await prisma.clanBattleFight.update({
				where: { id: fight.id },
				data: { losses: fight.losses as unknown as Prisma.InputJsonArray }
			});
		}
	}
}

/**
 * Damage dealt and life lost by each player's Dinoz in the battles their clan has fought since the current
 * championship started. Null when there is none, or the clan does not take part in it.
 */
export async function clanChampionshipTotals(
	clanId: number,
	now: Date
): Promise<Map<string, { dealt: number; lost: number }> | null> {
	const championship = await prisma.clanChampionship.findFirst({
		orderBy: { startAt: 'desc' },
		select: { id: true, phase: true, finishedAt: true, entries: { where: { clanId }, select: { id: true } } }
	});
	if (!championship || championship.phase === 'registration' || championship.entries.length === 0) return null;
	if (!isClanChampionshipShown(championship.finishedAt, now)) return null;

	const battles = await prisma.clanBattle.findMany({
		where: {
			championshipMatch: { championshipId: championship.id },
			OR: [{ leftClanId: clanId }, { rightClanId: clanId }]
		},
		select: {
			leftClanId: true,
			dinoz: { select: { id: true, side: true, dinozId: true, dinoz: { select: { userId: true } } } },
			fights: { select: { id: true, archiveId: true, losses: true } }
		}
	});
	const units = battles.flatMap(battle => battle.dinoz);
	const fights = battles.flatMap(battle =>
		battle.fights.map(fight => ({ ...fight, losses: fight.losses as unknown as ClanBattleLoss[] }))
	);
	await completeDamage(fights, new Map(units.map(unit => [unit.id, unit.dinozId])));

	const owners = new Map(
		battles.flatMap(battle => {
			const side = battle.leftClanId === clanId ? 'left' : 'right';
			return battle.dinoz.filter(unit => unit.side === side).map(unit => [unit.id, unit.dinoz.userId] as const);
		})
	);
	const totals = new Map<string, { dealt: number; lost: number }>();
	for (const loss of fights.flatMap(fight => fight.losses)) {
		const userId = owners.get(loss.id);
		if (!userId) continue;
		const total = totals.get(userId) ?? { dealt: 0, lost: 0 };
		totals.set(userId, { dealt: total.dealt + (loss.dealt ?? 0), lost: total.lost + loss.lost });
	}
	return totals;
}
