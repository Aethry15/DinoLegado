import { getMtFlagIndex } from '@dinorpg/core/models/dungeon/dungeon.scene.js';
import { applyMtDungeonCommandBatch, createMtDungeonSession } from '@dinorpg/core/models/dungeon/dungeon.session.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	mtDungeonRunData,
	prismaMtDungeonRunRepository
} from '../../../src/Dungeon/Repository/prismaMtDungeonRun.repository.js';
import { evacuateDefeatedMtDungeon } from '../../../src/Dungeon/Service/mtDungeonDefeat.service.js';
import {
	prepareMtGuardianTrial,
	resolveMtGuardianTrial
} from '../../../src/Dungeon/Service/mtDungeonGuardianTrial.service.js';
import {
	loadMtDungeonProgress,
	saveMtDungeonProgress
} from '../../../src/Dungeon/Service/mtDungeonProgress.service.js';
import { getMtDungeonArchive, mtDungeonDependencies } from '../../../src/Dungeon/Service/mtDungeonRuntime.service.js';
import { openMtDungeonSession, type MtSessionIdentity } from '../../../src/Dungeon/Service/mtDungeonSession.service.js';
import * as fight from '../../../src/Fight/Service/fight.service.js';
import { prisma } from '../../../src/prisma.js';
import { cleanDatabase } from '../../helpers/database.js';
import { createTestDinoz } from '../../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../../helpers/factories/user.factory.js';

vi.mock(import('../../../src/config/game.config.js'), async original => {
	const { default: config } = await original();
	return {
		default: { ...config, world: { ...config.world, activeFeatures: [...config.world.activeFeatures, 'monisl'] } }
	};
});
const archive = getMtDungeonArchive();
const config = (mapId: string) => archive.configuration(mapId);
const entry = (who: MtSessionIdentity, mapId: string) =>
	openMtDungeonSession({ ...mtDungeonDependencies(), beforeOpen: undefined }, who, mapId);
const calculate = fight.calculateFightVsMonsters;

async function actor(userId: string, mapId: string) {
	const definition = archive.definition(mapId.split('_')[0]!);
	const placeId = Object.values(placeListv2).find(place => place.name === definition.enter.place)!.placeId;
	const dino = await createTestDinoz({ userId, placeId, canRename: false, level: 4 });
	return { userId, leaderDinozId: dino.id };
}
function tiles(mapId: string) {
	const cfg = config(mapId);
	const doors = new Map<number, { x: number; y: number; l: number }>();
	const monsters: number[] = [];
	const others: number[] = [];
	for (const [l, level] of cfg.map.levels.entries())
		for (const { doors: links, item } of level.rooms) {
			for (const d of links)
				if (d.up === null && d.key === null) doors.set(getMtFlagIndex(cfg.map, l, d.x, d.y), { l, x: d.x, y: d.y });
			if (item) {
				const combat = item.kind === 'IScenario' && cfg.scenarioIcons?.[item.value]?.kind === 'DIMonster';
				(combat ? monsters : others).push(getMtFlagIndex(cfg.map, l, item.x, item.y));
			}
		}
	return { doors, monsters, others };
}
function encounter(mapId: string, index: number) {
	const cfg = config(mapId);
	const [flag, to] = [...tiles(mapId).doors][index]!;
	const { x, y, l } = to;
	const from = [
		{ l, x: x - 1, y },
		{ l, x: x + 1, y },
		{ l, x, y: y - 1 },
		{ l, x, y: y + 1 }
	].find(p => cfg.map.levels[l]!.table[p.x]?.[p.y])!;
	return { kind: 'guardian' as const, flag, from, to, itemValue: null };
}
beforeEach(cleanDatabase);
afterEach(() => {
	vi.restoreAllMocks();
});

describe('Island dungeon victories across leaders', () => {
	it('wins a guardian fight, dies at the next one and enters with a different leader', async () => {
		const mapId = 'mbegin_0';
		const cfg = config(mapId);
		const user = await createTestUser();
		const a = await actor(user.id, mapId),
			b = await actor(user.id, mapId);
		const first = encounter(mapId, 0),
			second = encounter(mapId, 1);
		const run = createMtDungeonSession(cfg);
		Object.assign(run, { position: first.from, locked: true, pending: first });
		expect(await prismaMtDungeonRunRepository.createIfAbsent(a, run)).toBe(true);
		let won = true;
		vi.spyOn(fight, 'calculateFightVsMonsters').mockImplementation((...args) => {
			const result = calculate(...args);
			return {
				...result,
				outcome: won ? FightOutcome.AttackerWin : FightOutcome.DefenderWin,
				attackers: result.attackers.map(member => ({ ...member, hpLost: won ? 1 : args[0][0]!.life }))
			};
		});
		const token = (await prepareMtGuardianTrial(a, 0)).token;
		expect((await resolveMtGuardianTrial(a, token)).result).toBe(true);
		const next = (await prismaMtDungeonRunRepository.load(a))!;
		expect(next.flags).toContain(first.flag);
		Object.assign(next, { position: second.from, locked: true, pending: second });
		await prisma.mtDungeonRun.updateMany({ where: a, data: mtDungeonRunData(next) });
		await prisma.dinoz.update({ where: { id: a.leaderDinozId }, data: { fight: true } });
		won = false;
		const loss = (await prepareMtGuardianTrial(a, next.revision)).token;
		expect((await resolveMtGuardianTrial(a, loss)).result).toBe(false);
		expect(await prismaMtDungeonRunRepository.load(a)).toBeNull();
		const fresh = await entry(b, mapId);
		expect(fresh.flags).toEqual([first.flag]);
		expect(fresh.keys).toEqual([]);
		expect(fresh.fog).toEqual(createMtDungeonSession(cfg).fog);
		for (const target of [first, second]) {
			const { from, to } = target;
			const batch = applyMtDungeonCommandBatch(cfg, { ...fresh, position: from }, [
				{ ...from, dx: to.x - from.x, dy: to.y - from.y, dl: 0 }
			]);
			expect(batch.ok).toBe(true);
			if (batch.ok) expect(batch.session.pending?.flag ?? null).toBe(target === first ? null : second.flag);
		}
		expect(await prisma.mtDungeonFightReceipt.count({ where: { userId: user.id } })).toBe(2);
		// Old saves can disappear when the original leader leaves the account.
		await prisma.mtDungeonProgress.deleteMany({ where: a });
		await prisma.mtDungeonRun.deleteMany({ where: b });
		const c = await actor(user.id, mapId);
		expect((await entry(c, mapId)).flags).toEqual([first.flag]);
	});

	it('keeps the victory local to the account and dungeon, including when the same Dino changes hands', async () => {
		const mapId = 'mbegin_0',
			cfg = config(mapId);
		const owner = await createTestUser(),
			buyer = await createTestUser();
		const a = await actor(owner.id, mapId);
		const saved = createMtDungeonSession(cfg);
		saved.flags = [encounter(mapId, 0).flag];
		await prisma.$transaction(tx => saveMtDungeonProgress(tx, a, saved, cfg));
		await prisma.dinoz.update({ where: { id: a.leaderDinozId }, data: { userId: buyer.id } });
		const b = await actor(owner.id, mapId);
		expect(await loadMtDungeonProgress({ ...a, userId: buyer.id }, mapId, config)).toBeNull();
		expect(await loadMtDungeonProgress(b, 'mquetz_0', config)).toBeNull();
		expect(await loadMtDungeonProgress(b, 'stepp_0', config)).toBeNull();
		expect((await entry(b, mapId)).flags).toEqual(saved.flags);
	});
	it.each(['mbegin_0', 'mquetz_0', 'mcuzco_0', 'mcuzco_1', 'mcuzco_2'])(
		'projects only cleared combat cells from existing saves for %s',
		async mapId => {
			const id = mapId.split('_')[0]!,
				first = id + '_0';
			const user = await createTestUser();
			const a = await actor(user.id, first),
				b = await actor(user.id, first);
			const other = await actor((await createTestUser()).id, first);
			const cfg = config(mapId);
			const run = createMtDungeonSession(cfg);
			const { doors, monsters, others } = tiles(mapId);
			const cleared = [...doors.keys()][0]!;
			// Demyom has a separate server receipt check. Bare story flags cannot prove his death.
			const shared = [cleared, ...(mapId === 'mcuzco_2' ? [] : monsters)].sort((a, b) => a - b);
			run.flags = [...new Set([cleared, ...monsters, ...others])].sort((a, b) => a - b);
			run.keys = [true, true];
			run.fog!.fill(255);
			await prismaMtDungeonRunRepository.createIfAbsent(a, run);
			await prisma.dinoz.update({ where: { id: a.leaderDinozId }, data: { life: 0 } });
			await evacuateDefeatedMtDungeon(a, run.revision);
			const original = await loadMtDungeonProgress(a, first, config);
			expect(original).toMatchObject({ [mapId]: { flags: run.flags, keys: run.keys, fog: run.fog } });
			expect(await loadMtDungeonProgress(other, first, config)).toBeNull();
			const reopened = await entry(b, first);
			const stage = mapId === first ? reopened : reopened.stageStates[mapId]!;
			expect(stage?.flags).toEqual(shared);
			expect(stage.keys).toEqual([]);
			expect(stage.fog).toEqual(mapId === first ? createMtDungeonSession(cfg).fog : run.fog!.map(() => 0));
			if (mapId !== first) expect(reopened.flags).toEqual([]);
		}
	);
	it('respects the next leader’s own keys and fog while sharing a live victory', async () => {
		const mapId = 'mquetz_0',
			cfg = config(mapId);
		const { id } = await createTestUser();
		const a = await actor(id, mapId),
			b = await actor(id, mapId);
		const old = createMtDungeonSession(cfg);
		old.keys = [true, false];
		old.fog![2] = 255;
		const { doors, monsters, others } = tiles(mapId);
		old.flags = [others[0]!];
		await prisma.$transaction(tx => saveMtDungeonProgress(tx, b, old, cfg));
		const live = createMtDungeonSession(cfg);
		live.flags = [[...doors.keys()][0]!, monsters[0]!, others[1]!].sort((a, b) => a - b);
		await prismaMtDungeonRunRepository.createIfAbsent(a, live);
		const reopened = await entry(b, mapId);
		expect(reopened.flags).toEqual([...old.flags, [...doors.keys()][0]!, monsters[0]!].sort((a, b) => a - b));
		expect(reopened.keys).toEqual(old.keys);
		expect(reopened.fog).toEqual(old.fog);
	});
});
