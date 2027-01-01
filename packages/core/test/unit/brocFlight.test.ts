import { describe, expect, it } from 'vitest';

import type { ConditionsContext } from '../../src/models/conditions/conditionsContext.js';
import {
	nimbaoBrocIslandReturnDialog,
	nimbaoBrocWorkshopDialog as workshop
} from '../../src/models/dialogs/data/nimbao.dialog.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { evalCondition } from '../../src/models/utils/conditions/evalConditions.js';

function context(nimbao: number, nimba2: number) {
	return {
		user: { scenarios: { nimbao: { progression: nimbao }, nimba2: { progression: nimba2 } } }
	} as unknown as ConditionsContext;
}

describe('Viajes de Broc al terminar Nimbao', () => {
	it.each([
		[19, 0, false],
		[20, 0, true],
		[21, 0, false],
		[22, 0, true],
		[42, 51, true],
		[42, 52, false],
		[42, 53, false]
	] as const)('nimbao %i, nimba2 %i: oferta y despegue', (first, second, allowed) => {
		const ctx = context(first, second);
		expect(evalCondition(ctx, workshop.cond) && evalCondition(ctx, workshop.links.voyage2.cond!)).toBe(allowed);
		expect(evalCondition(ctx, workshop.links.depart_4.cond!)).toBe(allowed);
	});

	it('mantiene la vuelta y el acceso por la Torre de Karinbao con el trofeo', () => {
		const ctx = context(42, 52);
		expect(evalCondition(ctx, nimbaoBrocIslandReturnDialog.cond)).toBe(true);
		const tower = PlaceEnum.GO_TO_KARINBAO_TOWER;
		const island = PlaceEnum.GO_TO_CELESTIAL_ISLAND;
		for (const [from, to] of [
			[PlaceEnum.REPAIRE_DU_VENERABLE, tower],
			[tower, island]
		] as const) {
			expect(
				placeListv2[from].moves.some(m => m.target === to && (!m.condition || evalCondition(ctx, m.condition)))
			).toBe(true);
		}
		expect(placeListv2[island].gotoPlaceId).toBe(PlaceEnum.CHEMIN_OBSERVATOIRE);
	});
});
