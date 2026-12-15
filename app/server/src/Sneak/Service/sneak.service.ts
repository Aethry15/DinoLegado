import { assertFreeForWorld } from '../../Clan/Service/championshipOccupation.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { monsterByKey } from '@dinorpg/core/models/monster/monsterKeyMap.js';
import {
	buildSneakMap,
	initialCheckpoint,
	replaySneakRun,
	type SneakCheckpoint,
	type SneakMap
} from '@dinorpg/core/models/sneak/sneakLevel.js';
import { type Sneak, sneakList } from '@dinorpg/core/models/sneak/sneakList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { getDinozFightDataRequest } from '../../Dinoz/Controller/getDinozFight.controller.js';
import { useStoredAction } from '../../Dinoz/Controller/updateDinoz.controller.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { calculateFightVsMonsters, rewardSpecialFightVsMonstersTx } from '../../Fight/Service/fight.service.js';
import { prisma } from '../../prisma.js';
import {
	getUserScenarioProgression,
	setUserScenarioProgression
} from '../../Scenario/Controller/scenarioProgress.controller.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { isAlive } from '../../utils/dinoz/dinozFiche.mapper.js';
import type { SneakReportBody } from '../Schema/sneak.schema.js';

/** The run in progress, kept in the scenario's state under `sneak`. */
interface SneakRunState {
	dinozId: number;
	key: string;
	checkpoint: SneakCheckpoint;
}

const maps = new Map<string, SneakMap>();
const mapOf = (sneak: Sneak) => {
	let map = maps.get(sneak.key);
	if (!map) {
		map = buildSneakMap(sneak.level);
		maps.set(sneak.key, map);
	}
	return map;
};

const isActive = (sneak: Sneak) => gameConfig.world.activeFeatures.includes(sneak.scenario);

type Tx = Prisma.TransactionClient;

async function readRun(tx: Tx, userId: string, scenario: string) {
	const progress = await getUserScenarioProgression(tx, userId, scenario);
	const state = (
		progress.state && typeof progress.state === 'object' && !Array.isArray(progress.state) ? progress.state : {}
	) as Record<string, unknown>;
	return { progress, state, run: (state.sneak ?? null) as SneakRunState | null };
}

async function writeRun(tx: Tx, userId: string, sneak: Sneak, progression: number, run: SneakRunState | null) {
	const { state } = await readRun(tx, userId, sneak.scenario);
	const next = { ...state, sneak: run } as Prisma.InputJsonValue;
	await setUserScenarioProgression(tx, { userId, scenarioKey: sneak.scenario, progression, state: next });
}

/** The infiltration this Dinoz may start where it stands, if any. */
export async function availableSneak(userId: string, dinoz: { id: number; placeId: number; leaderId: number | null }) {
	if (dinoz.leaderId !== null) return null;
	// Several infiltrations can start at the same place (the Gate): the step of the scenario decides.
	const here = Object.values(sneakList).filter(s => s.enter === dinoz.placeId && isActive(s));
	for (const sneak of here) {
		const { progress, run } = await readRun(prisma, userId, sneak.scenario);
		if (progress.progression === sneak.step)
			return { sneak, running: run?.dinozId === dinoz.id && run.key === sneak.key };
	}
	return null;
}

async function loadDinoz(tx: Tx, userId: string, dinozId: number) {
	const dinoz = await tx.dinoz.findFirst({
		where: { id: dinozId, userId },
		select: {
			id: true,
			placeId: true,
			leaderId: true,
			life: true,
			state: true,
			fight: true,
			canRename: true,
			_count: { select: { followers: true } }
		}
	});
	if (!dinoz) throw new ExpectedError('dinozNotFound', { params: { id: dinozId } });
	return dinoz;
}

/** Starts (or resumes) an infiltration. Starting one spends the Dinoz's action, like a fight. */
export function startSneak(userId: string, dinozId: number, key: string) {
	return withUserGameplayTransaction(userId, async tx => {
		await assertNoActiveMtDungeon(userId, [dinozId], tx);
		await assertFreeForWorld({ id: dinozId, userId }, tx);
		const sneak = sneakList[key];
		if (!sneak || !isActive(sneak)) throw new ExpectedError('Unknown infiltration');
		const dinoz = await loadDinoz(tx, userId, dinozId);
		const { progress, run } = await readRun(tx, userId, sneak.scenario);
		if (dinoz.placeId !== sneak.enter) throw new ExpectedError('This infiltration does not start here');
		if (progress.progression !== sneak.step) throw new ExpectedError('This infiltration is not available');
		if (dinoz.leaderId !== null) throw new ExpectedError('Only the leader of the group can sneak in');
		if (dinoz.canRename || dinoz.state !== null || dinoz.life <= 0)
			throw new ExpectedError('Dinoz is not able to fight.');
		if (run?.dinozId === dinozId && run.key === key) return { sneak: key, checkpoint: run.checkpoint };
		if (!dinoz.fight) throw new ExpectedError('noFight');
		// Followers stay at the entrance when the leader starts an infiltration.
		if (dinoz._count.followers > 0)
			await tx.dinoz.updateMany({ where: { leaderId: dinozId }, data: { leaderId: null } });
		await tx.dinoz.update({ where: { id: dinozId }, data: { fight: false } });
		await useStoredAction([dinozId], tx);
		const checkpoint = initialCheckpoint(mapOf(sneak));
		await writeRun(tx, userId, sneak, progress.progression, { dinozId, key, checkpoint });
		return { sneak: key, checkpoint };
	});
}

/**
 * The run of this Dinoz, to resume it after a fight or a reload. A run left over from an earlier step of
 * the scenario (the levels of one quest share the same saved slot) is not resumed.
 */
export async function readSneak(userId: string, dinozId: number) {
	for (const sneak of Object.values(sneakList)) {
		if (!isActive(sneak)) continue;
		const { progress, run } = await readRun(prisma, userId, sneak.scenario);
		if (run?.dinozId === dinozId && run.key === sneak.key && progress.progression === sneak.step)
			return { sneak: run.key, checkpoint: run.checkpoint };
	}
	return null;
}

async function currentRun(tx: Tx, userId: string, dinozId: number) {
	await assertNoActiveMtDungeon(userId, [dinozId], tx);
	await assertFreeForWorld({ id: dinozId, userId }, tx);
	const dinoz = await loadDinoz(tx, userId, dinozId);
	if (dinoz.leaderId !== null || dinoz.canRename || dinoz.state !== null || dinoz.life <= 0)
		throw new ExpectedError('Dinoz is not able to fight.');
	for (const sneak of Object.values(sneakList)) {
		if (!isActive(sneak) || dinoz.placeId !== sneak.enter) continue;
		const { progress, run } = await readRun(tx, userId, sneak.scenario);
		if (progress.progression === sneak.step && run?.dinozId === dinozId && run.key === sneak.key)
			return { sneak, progress, run };
	}
	throw new ExpectedError('No infiltration in progress');
}

function replay(sneak: Sneak, run: SneakRunState, body: SneakReportBody) {
	const result = replaySneakRun(mapOf(sneak), run.checkpoint, body.moves, body.tick);
	if (!result.ok) throw new ExpectedError(`Invalid infiltration route: ${result.error}`);
	return result;
}

/**
 * Keeps where the Dino is when the player leaves the level (another window, another Dinoz, a
 * reload): the next visit goes on from there. A route that ends caught or at the exit is not a
 * place to save; those have their own requests.
 */
export function saveSneak(userId: string, dinozId: number, body: SneakReportBody) {
	return withUserGameplayTransaction(userId, async tx => {
		const { sneak, progress, run } = await currentRun(tx, userId, dinozId);
		const result = replay(sneak, run, body);
		if (result.event) return { saved: false, checkpoint: run.checkpoint };
		const checkpoint = result.run.checkpoint();
		await writeRun(tx, userId, sneak, progress.progression, { ...run, checkpoint });
		return { saved: true, checkpoint };
	});
}

/** The Dino reached the exit: the place is open for good and the scenario moves on. */
export function finishSneak(userId: string, dinozId: number, body: SneakReportBody) {
	return withUserGameplayTransaction(userId, async tx => {
		const { sneak, run } = await currentRun(tx, userId, dinozId);
		const result = replay(sneak, run, body);
		if (result.event?.kind !== 'exit') throw new ExpectedError('The exit has not been reached');
		await writeRun(tx, userId, sneak, sneak.step + 1, null);
		await tx.dinoz.update({ where: { id: dinozId }, data: { placeId: sneak.exit } });
		return { success: true, sneak: sneak.key, place: sneak.exit };
	});
}

/**
 * A guard caught the Dino: it fights the island's soldiers. A won fight lets it go on from where
 * it was, without that guard; a lost one ends the infiltration back at the start.
 */
export function caughtInSneak(userId: string, dinozId: number, body: SneakReportBody) {
	return withUserGameplayTransaction(userId, async tx => {
		const { sneak, progress, run } = await currentRun(tx, userId, dinozId);
		const result = replay(sneak, run, body);
		if (result.event?.kind !== 'caught') throw new ExpectedError('No guard has caught the Dinoz');
		const guard = result.event.guard;

		const user = await getDinozFightDataRequest(dinozId, userId, tx);
		if (!user) throw new ExpectedError('userNotFound', { params: { id: userId } });
		const dinozData = user.dinoz.find(d => d.id === dinozId);
		if (!dinozData) throw new ExpectedError('dinozNotFound', { params: { id: dinozId } });
		if (!isAlive(dinozData)) throw new ExpectedError('dead');
		const monsters = sneak.monsters.map(key => {
			const monster = (monsterByKey as Readonly<Record<string, MonsterFiche>>)[key];
			if (!monster) throw new Error(`Unknown sneak monster "${key}"`);
			return monster;
		});
		const team = [dinozData];
		const fightResult = calculateFightVsMonsters(team, user, dinozData.placeId, monsters, undefined, []);
		const fight = await rewardSpecialFightVsMonstersTx(tx, team, monsters, fightResult, dinozData.placeId, user, {
			xpMultiplier: 1,
			autoReequip: body.autoReequip ?? false
		});
		const won = fightResult.outcome === FightOutcome.AttackerWin;
		if (won) {
			const checkpoint = result.run.checkpoint();
			checkpoint.deads = [...new Set([...checkpoint.deads, guard])];
			await writeRun(tx, userId, sneak, progress.progression, { ...run, checkpoint });
		} else {
			await writeRun(tx, userId, sneak, progress.progression, null);
			await tx.dinoz.update({ where: { id: dinozId }, data: { placeId: sneak.fail } });
		}
		return { ...fight, sneakReturn: { dinozId, sneak: sneak.key, won } };
	});
}
