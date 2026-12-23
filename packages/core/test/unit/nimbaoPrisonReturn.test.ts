import { describe, expect, it } from 'vitest';

import type { ConditionsContext } from '../../src/models/conditions/conditionsContext.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { evalCondition } from '../../src/models/utils/conditions/evalConditions.js';

function reachable(start: PlaceEnum, nimba2: number) {
	const context = {
		missions: { currentMissionKey: null, finishedMissionKeys: new Set() },
		user: { scenarios: { nimbao: { progression: 42 }, nimba2: { progression: nimba2 } } },
		world: { completedClanActionKeys: new Set() }
	} as unknown as ConditionsContext;
	const reached = new Set([start]);
	for (const id of reached) {
		for (const move of placeListv2[id].moves) {
			if (!move.condition || evalCondition(context, move.condition)) reached.add(move.target);
		}
	}
	return reached;
}

/** Al morir en Priranesa se revive en Dinovilla: hay que poder volver andando desde la llegada del Flying Broky. */
describe('volver a la prisión de Priranesa', () => {
	it.each([22, 23, 24, 25, 26])('en el paso %i se puede volver tras morir', step => {
		expect(reachable(PlaceEnum.TETE_DE_L_ILE, step)).toContain(PlaceEnum.PRIRANESE);
	});

	it('antes del arresto sigue cerrada', () => {
		expect(reachable(PlaceEnum.TETE_DE_L_ILE, 21)).not.toContain(PlaceEnum.AILE_OUEST_DU_DRAGON);
	});

	it.each([22, 23, 24, 25])('en el paso %i no se puede salir andando', step => {
		expect(reachable(PlaceEnum.PRIRANESE, step)).toEqual(new Set([PlaceEnum.PRIRANESE]));
	});
});
