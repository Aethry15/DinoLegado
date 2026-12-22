import { MT_DUNGEON_MAPS, type MtDungeonId } from '@dinorpg/core/models/dungeon/dungeon.catalog.js';
import { restoreMtDungeonProgress } from '@dinorpg/core/models/dungeon/dungeon.progress.js';
import { getMtFlagIndex } from '@dinorpg/core/models/dungeon/dungeon.scene.js';
import {
	createMtDungeonSession,
	type MtDungeonStageState,
	type MtSessionConfiguration
} from '@dinorpg/core/models/dungeon/dungeon.session.js';

import type { Prisma } from '../../../../prisma/index.js';
import { isMonislDungeon } from '../mtDungeonSuspension.js';
import type { MtSessionIdentity } from './mtDungeonSession.service.js';

const victoryPrefix = 'monisl:victory:';

// Door guardians and monster scenarios share the same flag space as keys, chests, gold and healing.
function enemyCells(cfg: MtSessionConfiguration) {
	const cells = new Set<number>();
	for (const [level, floor] of cfg.map.levels.entries()) {
		for (const { doors, item } of floor.rooms) {
			for (const door of doors) {
				if (door.up === null && door.key === null) cells.add(getMtFlagIndex(cfg.map, level, door.x, door.y));
			}
			if (item?.kind !== 'IScenario' || cfg.scenarioIcons?.[item.value]?.kind !== 'DIMonster') continue;
			// Demyom requires a proven combat receipt or completion, never just a saved scenario flag.
			if (cfg.mapId === 'mcuzco_2' && item.value === 0) continue;
			cells.add(getMtFlagIndex(cfg.map, level, item.x, item.y));
		}
	}
	return cells;
}

/** The victory and its rewards must commit together. The account retains it even if the leader is sold or removed. */
export async function recordIslandVictory(
	tx: Pick<Prisma.TransactionClient, 'userTag'>,
	userId: string,
	mapId: string,
	flag: number
) {
	if (!isMonislDungeon(mapId)) return;
	await tx.userTag.createMany({ data: [{ userId, tag: victoryPrefix + mapId + ':' + flag }], skipDuplicates: true });
}

/** Called under the account gameplay lock when opening a new expedition. */
export async function projectIslandVictories(
	db: Pick<Prisma.TransactionClient, 'mtDungeonProgress' | 'mtDungeonRun' | 'userTag'>,
	identity: MtSessionIdentity,
	dungeonId: string,
	saved: Prisma.JsonValue | null,
	getConfiguration: (mapId: string) => MtSessionConfiguration
): Promise<Prisma.JsonValue | null> {
	if (!isMonislDungeon(dungeonId)) return saved;
	const { userId, leaderDinozId } = identity;
	const maps = MT_DUNGEON_MAPS[dungeonId as MtDungeonId].map(file => file.replace(/\.xml$/, ''));
	const entry = createMtDungeonSession(getConfiguration(maps[0]!));
	const read = (value: unknown) => restoreMtDungeonProgress(entry, value, getConfiguration).stageStates;
	let own: Record<string, MtDungeonStageState>;
	try {
		own = saved === null ? {} : read(saved);
	} catch {
		// Keep a malformed checkpoint intact so the regular entry validator refuses it.
		return saved;
	}
	const [tags, previous, live] = await Promise.all([
		db.userTag.findMany({
			where: { userId, tag: { startsWith: victoryPrefix + dungeonId + '_' } },
			select: { tag: true }
		}),
		db.mtDungeonProgress.findMany({
			where: { userId, dungeonId, leaderDinozId: { not: leaderDinozId } },
			select: { stageStates: true }
		}),
		db.mtDungeonRun.findMany({
			where: { userId, mapId: { in: maps }, leaderDinozId: { not: leaderDinozId } },
			select: { mapId: true, flags: true, stageStates: true }
		})
	]);
	const victories = new Set(tags.map(t => t.tag));
	// Include pre-update victories from closed expeditions and previously visited floors of live ones.
	for (const row of [...previous, ...live]) {
		let history: Record<string, MtDungeonStageState>;
		try {
			history = read(row.stageStates);
		} catch {
			continue;
		}
		for (const [mapId, state] of Object.entries(history)) {
			for (const flag of state.flags) victories.add(victoryPrefix + mapId + ':' + flag);
		}
	}
	for (const run of live) for (const flag of run.flags) victories.add(victoryPrefix + run.mapId + ':' + flag);
	if (!victories.size) return saved;

	let changed = false;
	for (const mapId of maps) {
		const cfg = getConfiguration(mapId);
		const flags = new Set(own[mapId]?.flags);
		for (const flag of enemyCells(cfg)) {
			if (victories.has(victoryPrefix + mapId + ':' + flag)) flags.add(flag);
		}
		if (flags.size === (own[mapId]?.flags.length ?? 0)) continue;
		// A shared victory on an unseen floor must not reveal even its entrance.
		const state = own[mapId] ?? { keys: [], flags: [], fog: createMtDungeonSession(cfg).fog!.fill(0) };
		own[mapId] = { ...state, flags: [...flags].sort((a, b) => a - b) };
		changed = true;
	}
	return changed ? (own as unknown as Prisma.JsonObject) : saved;
}
