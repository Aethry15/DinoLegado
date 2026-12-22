import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { generateMonsterList } from '../../src/Fight/Service/fight.service.js';
import { prisma } from '../../src/prisma.js';
import {
	getUserScenarioProgression,
	setUserScenarioProgression
} from '../../src/Scenario/Controller/scenarioProgress.controller.js';
import { recordCaushColossusVictory, rollCaushColossus } from '../../src/Scenario/Service/caushColossus.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeAll(() => cleanDatabase());
afterEach(() => {
	vi.restoreAllMocks();
});

const common = ['groule', 'chima', 'roking', 'cranit', 'crokoc'];
const rock = ['groule', 'roking'];
const dark = ['darki4', 'darki5', 'darkia', 'darkib'];
const habitats: [PlaceEnum, string[]][] = [
	[PlaceEnum.CPORTE, common],
	[PlaceEnum.CACROP, common],
	[PlaceEnum.CPUITS, common],
	[PlaceEnum.CGRAV, rock],
	[PlaceEnum.CPYRA2, rock],
	[PlaceEnum.CTECNO, ['chima', ...dark, 'cranit', 'crokoc']],
	[PlaceEnum.CCRANE, [...common, ...dark]],
	[PlaceEnum.CEXTRA, dark],
	[PlaceEnum.CPYRA1, ['chima', 'cranit']]
];

async function sample(placeId: PlaceEnum, levels: number[]) {
	const team = levels.map((level, i) => ({ level, id: i + 1, placeId }));
	const random = vi.spyOn(Math, 'random');
	const seen = new Set<string>();
	for (let i = 0; i < 32; i++) {
		random.mockReturnValue((i + 0.5) / 32);
		const enemies = await generateMonsterList(team, placeId);
		expect(enemies.length).toBeGreaterThan(0);
		for (const enemy of enemies) seen.add(enemy.name);
	}
	return seen;
}

describe('Wild encounters below the level range in Caushemesh', () => {
	it.each(habitats)('only draws local wild enemies at place %i', async (placeId, allowed) => {
		expect(await sample(placeId, [45])).toEqual(new Set(allowed));
	});

	it('uses the highest group level and keeps normal weighting when at least one enemy qualifies', async () => {
		expect(await sample(PlaceEnum.CGRAV, [50, 50, 50, 50])).toEqual(new Set(rock));
		expect(await sample(PlaceEnum.CGRAV, [50, 50, 51, 50])).toEqual(new Set(['groule']));
		expect(await sample(PlaceEnum.CGRAV, [50, 50, 53, 50])).toEqual(new Set(rock));
	});

	it.each([
		[1, ['darki4', 'darki5']],
		[2, ['darkia', 'darkib']]
	] as [number, string[]][])(
		'keeps the forced target for a follower at gift2 step %i',
		async (progression, targets) => {
			const placeId = PlaceEnum.CGRAV;
			const missions = [{ id: 1, missionKey: 'gift2', progression, tracking: 0, isCompleted: false }];
			const team = [1, 2, 3, 4].map(id => ({ id, level: 45, placeId, missions: id === 2 ? missions : [] }));
			vi.spyOn(Math, 'random').mockReturnValue(0.01);
			const enemies = await generateMonsterList(team, placeId, 1);
			expect(targets).toContain(enemies[0].name);
			expect(enemies.length).toBeGreaterThan(1);
			for (const enemy of enemies.slice(1)) expect(rock).toContain(enemy.name);
		}
	);

	it('preserves an explicit dungeon roster', async () => {
		const placeId = PlaceEnum.CGRAV;
		const enemies = await generateMonsterList([{ id: 1, level: 20, placeId }], placeId, undefined, ['darki5']);
		expect(enemies.map(m => m.name)).toEqual(['darki5']);
	});

	it('keeps the Colossus roll separate and counts three victories only once', async () => {
		const { id: userId } = await createTestUser();
		await prisma.$transaction(async tx => {
			const roll = (draw: number) => rollCaushColossus(tx, userId, PlaceEnum.CGRAV, () => draw);
			expect(await roll(0)).toBeNull();
			await setUserScenarioProgression(tx, { userId, scenarioKey: 'caush', progression: 28 });
			expect(await roll(1 / 8)).toBeNull();
			for (let victories = 0; victories < 3; victories++) {
				const encounter = await roll(0.12);
				expect(encounter?.colossus.key).toBe('serpe');
				expect(encounter?.victories).toBe(victories);
				expect(await recordCaushColossusVictory(tx, userId, encounter!)).toBe(victories === 2);
			}
			expect(await roll(0)).toBeNull();
			expect((await getUserScenarioProgression(tx, userId, 'caush')).progression).toBe(29);
		});
	});
});
