import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeEach, describe, expect, it } from 'vitest';

import { DinozConcentrationState } from '../../../prisma/index.js';
import { CAUSH_UNION_SCOPE } from '../../src/Dinoz/Controller/caushUnion.controller.js';
import { getDinozConcentrationProgress } from '../../src/Dinoz/Service/concentrationProgress.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(async () => {
	await cleanDatabase();
});

async function concentrate(scopeKey: string, count: number, state = DinozConcentrationState.GATHERING) {
	const user = await createTestUser({ withTutorial: false });
	const session = await prisma.dinozConcentrationSession.create({ data: { scopeKey, state } });
	const dinozIds: number[] = [];
	for (let i = 0; i < count; i++) {
		const dinoz = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.BAO_BOB, canRename: false });
		await prisma.dinozConcentration.create({ data: { dinozId: dinoz.id, sessionId: session.id } });
		dinozIds.push(dinoz.id);
	}
	return { user, dinozIds };
}

describe('Concentración: cuántos Dinos hay', () => {
	it('un Dino que no se concentra no tiene contador', async () => {
		const user = await createTestUser({ withTutorial: false });
		const dinoz = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.BAO_BOB });
		expect(await getDinozConcentrationProgress(dinoz.id)).toBeNull();
	});

	it('portal del Mundo Sombra: cuenta todos los Dinos de la concentración, sobre 7', async () => {
		const { dinozIds } = await concentrate('clan:1', 3);
		for (const id of dinozIds) {
			expect(await getDinozConcentrationProgress(id)).toEqual({
				kind: 'shadow',
				participants: 3,
				required: 7,
				open: false
			});
		}
	});

	it('con los 7, el portal está abierto', async () => {
		const { dinozIds } = await concentrate('user:solo', 7, DinozConcentrationState.OPEN);
		expect(await getDinozConcentrationProgress(dinozIds[0]!)).toEqual({
			kind: 'shadow',
			participants: 7,
			required: 7,
			open: true
		});
	});

	it('puerta de Caushemesh: la formación cuenta sobre 14', async () => {
		const { dinozIds } = await concentrate(CAUSH_UNION_SCOPE, 5);
		expect(await getDinozConcentrationProgress(dinozIds[0]!)).toEqual({
			kind: 'caush',
			participants: 5,
			required: 14,
			open: false
		});
	});

	it('no mezcla dos concentraciones distintas', async () => {
		const first = await concentrate('clan:1', 2);
		await concentrate('clan:2', 4);
		expect(await getDinozConcentrationProgress(first.dinozIds[0]!)).toMatchObject({ participants: 2 });
	});
});
