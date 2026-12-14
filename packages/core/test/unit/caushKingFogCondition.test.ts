import { describe, expect, it } from 'vitest';

import type { ConditionsContext } from '../../src/models/conditions/conditionsContext.js';
import { caushKingFogDialog } from '../../src/models/dialogs/data/caush.dialog.js';
import { IntroProgression } from '../../src/models/scenarios/data/introScenario.js';
import { MagnetiteProgression } from '../../src/models/scenarios/data/magnetiteScenario.js';
import { evalCondition } from '../../src/models/utils/conditions/evalConditions.js';

/** Jugador que ya cerró la Magnetita con el Merodeador y todavía no empezó Caushemesh. */
function player(intro: number, caush?: number): ConditionsContext {
	const scenarios: Record<string, { progression: number }> = {
		magnet: { progression: MagnetiteProgression.COMPLETED },
		intro: { progression: intro }
	};
	if (caush !== undefined) scenarios.caush = { progression: caush };
	return {
		now: new Date('2026-12-14T12:00:00Z'),
		session: { dialogSeed: 1, tags: new Set(), currentTab: 'main' },
		dinoz: {
			id: 1,
			userId: 'user-1',
			level: 50,
			life: 100,
			placeKey: 'citadelle',
			statusIds: new Set(),
			effectKeys: new Set(),
			skillKeys: new Set(),
			equipKeys: new Set(),
			raceKey: 'rocky',
			friendKey: null
		},
		user: {
			id: 'user-1',
			isAdmin: false,
			objectKeys: new Set(),
			ingredientQuantities: {},
			collectionKeys: new Set(),
			scenarios,
			uvars: {},
			gvars: {},
			dinozCount: 1,
			points: 0
		},
		missions: { finishedMissionKeys: new Set() },
		world: {
			activeFeatures: new Set(['caush']),
			activeConfigs: new Set(),
			completedDungeonKeys: new Set(),
			completedClanActionKeys: new Set(),
			canFightMonsterKeys: new Set()
		}
	} as ConditionsContext;
}

const kingAppears = (context: ConditionsContext) => evalCondition(context, caushKingFogDialog.cond!);

describe('el Rey de los Rokkys empieza la búsqueda de Caushemesh', () => {
	it('aparece a quien terminó la introducción (paso 7)', () => {
		expect(kingAppears(player(IntroProgression.COMPLETED))).toBe(true);
	});

	it('sigue apareciendo a quien quedó en el paso 6 de la introducción', () => {
		expect(kingAppears(player(IntroProgression.TAURUS_DEFEATED))).toBe(true);
	});

	it('no aparece antes de vencer a Taurus ni cuando la búsqueda ya empezó', () => {
		expect(kingAppears(player(IntroProgression.FALLS_REACHED))).toBe(false);
		expect(kingAppears(player(IntroProgression.COMPLETED, 1))).toBe(false);
	});
});
