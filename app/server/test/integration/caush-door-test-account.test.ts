import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DinozConcentrationState } from '../../../prisma/index.js';
import {
	CAUSH_UNION_SCOPE,
	enterCaushDoor,
	isCaushUnionScope,
	startCaushUnion
} from '../../src/Dinoz/Controller/caushUnion.controller.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const previousTesters = process.env.CAUSH_DOOR_TEST_USER_IDS;

async function joinDoor(userId: string, dinozId: number) {
	return prisma.$transaction(tx => startCaushUnion(tx, userId, dinozId));
}

async function dinozAtDoor(userId: string, name: string) {
	return createTestDinoz({ userId, name, canRename: false, placeId: PlaceEnum.PORTES_DE_CAUSHEMESH });
}

beforeEach(async () => {
	await cleanDatabase();
});

afterEach(() => {
	if (previousTesters === undefined) delete process.env.CAUSH_DOOR_TEST_USER_IDS;
	else process.env.CAUSH_DOOR_TEST_USER_IDS = previousTesters;
});

describe('Caushemesh door test account', () => {
	it('opens the door for the test account alone, while everyone else still needs 14 Dinoz', async () => {
		const tester = await createTestUser({ name: 'CaushTester', withTutorial: false });
		const player = await createTestUser({ name: 'CaushPlayer', withTutorial: false });
		process.env.CAUSH_DOOR_TEST_USER_IDS = ` ${tester.id.toUpperCase()} `;

		const playerDinoz = await dinozAtDoor(player.id, 'PlayerDino');
		const playerResult = await joinDoor(player.id, playerDinoz.id);
		expect(playerResult).toMatchObject({ participantCount: 1, doorOpened: false });

		const testerDinoz = await dinozAtDoor(tester.id, 'TesterDino');
		const testerResult = await joinDoor(tester.id, testerDinoz.id);
		expect(testerResult).toMatchObject({ participantCount: 1, doorOpened: true });

		// The public formation is untouched: one Dinoz waiting, not open.
		const publicSession = await prisma.dinozConcentrationSession.findFirstOrThrow({
			where: { scopeKey: CAUSH_UNION_SCOPE },
			include: { participants: true }
		});
		expect(publicSession.state).toBe(DinozConcentrationState.GATHERING);
		expect(publicSession.participants.map(p => p.dinozId)).toEqual([playerDinoz.id]);

		await enterCaushDoor(tester.id, testerDinoz.id);
		const crossed = await prisma.dinoz.findUniqueOrThrow({ where: { id: testerDinoz.id } });
		expect(crossed.placeId).toBe(PlaceEnum.CPORTE);
		expect(await prisma.dinozConcentrationSession.count()).toBe(1);

		await expect(enterCaushDoor(player.id, playerDinoz.id)).rejects.toMatchObject({
			code: 'concentrationNotCompleted'
		});
	});

	it('keeps the door closed for an account that is not listed', async () => {
		const player = await createTestUser({ name: 'CaushOnly', withTutorial: false });
		process.env.CAUSH_DOOR_TEST_USER_IDS = '';
		const dinoz = await dinozAtDoor(player.id, 'OnlyDino');
		expect(await joinDoor(player.id, dinoz.id)).toMatchObject({ doorOpened: false });
		const session = await prisma.dinozConcentrationSession.findFirstOrThrow();
		expect(isCaushUnionScope(session.scopeKey)).toBe(true);
		expect(session.scopeKey).toBe(CAUSH_UNION_SCOPE);
	});
});
