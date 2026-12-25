import { readFileSync } from 'node:fs';

import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeEach, expect, it } from 'vitest';

import { getMissionDefinitionByKey } from '../../src/Mission/Controller/mission.registry.js';
import { startDinozMissionService } from '../../src/Mission/Controller/startDinozMission.controller.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const repair = readFileSync(new URL('../../prisma/repair-pyramid-arrivals.sql', import.meta.url), 'utf8');
beforeEach(() => cleanDatabase());

it.each(['gift5', 'gifta'])(
	'recognizes arrival for %s only at the entrance after the prerequisite',
	async missionKey => {
		const user = await createTestUser({ withTutorial: false });
		for (const placeId of [PlaceEnum.CPYRA1, PlaceEnum.DINOVILLE]) {
			const { id: dinozId } = await createTestDinoz({ userId: user.id, placeId, canRename: false });
			const start = () =>
				prisma.$transaction(tx => startDinozMissionService(tx, { userId: user.id, dinozId, missionKey }));
			await expect(start()).rejects.toThrow();
			await prisma.dinozMissions.create({
				data: { dinozId, missionKey: missionKey === 'gift5' ? 'gift4' : 'gift5', isCompleted: true }
			});
			const result = await start();
			expect(result.progression).toBe(placeId === PlaceEnum.CPYRA1 ? 1 : 0);
			expect(result.isCompleted).toBe(false);
			await expect(start()).rejects.toThrow();
		}
	}
);

it('repairs only pending arrivals, including followers, once', async () => {
	const user = await createTestUser({ withTutorial: false });
	const leader = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.CPYRA1 });
	const follower = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.CPYRA1 });
	const away = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.DINOVILLE });
	await prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: leader.id } });
	for (const [id, key, step, done] of [
		[leader.id, 'gift5', 0, false],
		[follower.id, 'gifta', 0, false],
		[away.id, 'gift5', 0, false],
		[leader.id, 'gift4', 0, true],
		[follower.id, 'gift5', 2, true]
	] as const) {
		await prisma.dinozMissions.create({ data: { dinozId: id, missionKey: key, progression: step, isCompleted: done } });
	}
	expect(await prisma.$executeRawUnsafe(repair)).toBe(2);
	expect(await prisma.$executeRawUnsafe(repair)).toBe(0);
	expect((await prisma.dinozMissions.findMany({ orderBy: { id: 'asc' } })).map(m => m.progression)).toEqual([
		1, 1, 0, 0, 2
	]);
});

it('keeps the guard, both timers, battle, deliveries and validation', () => {
	const fifth = getMissionDefinitionByKey('gift5').goals;
	expect(fifth.map(g => g.type)).toEqual(['AT', 'ACTION', 'WAIT', 'FIGHT_ACTION', 'ACTION', 'WAIT', 'VALIDATE']);
	expect(fifth.filter(g => g.type === 'WAIT').map(g => g.duration)).toEqual([32400, 3600]);
	expect(getMissionDefinitionByKey('gifta').goals.map(g => g.type)).toEqual([
		'AT',
		'USE_INGREDIENT',
		'USE_INGREDIENT',
		'USE_INGREDIENT',
		'USE_INGREDIENT',
		'VALIDATE'
	]);
});
