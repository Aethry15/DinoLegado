import { describe, expect, it } from 'vitest';
import type { ConditionsContext } from '../../src/models/conditions/conditionsContext.js';
import { brocDialog } from '../../src/models/dialogs/data/broc.dialog.js';
import { caushBrocDialog } from '../../src/models/dialogs/data/caush.dialog.js';
import {
	brocVisits,
	nimbaoBrocAbsentDialog,
	nimbaoBrocIslandReturnDialog,
	nimbaoBrocWorkshopDialog as workshop
} from '../../src/models/dialogs/data/nimbao.dialog.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { evalCondition } from '../../src/models/utils/conditions/evalConditions.js';

function context(nimbao: number, nimba2: number, hour = 18, tags: string[] = []) {
	return {
		now: new Date(Date.UTC(2027, 0, 1, hour)),
		session: { tags: new Set(tags) },
		world: { activeFeatures: new Set(['nimbao']) },
		user: {
			scenarios: {
				nimbao: { progression: nimbao },
				nimba2: { progression: nimba2 },
				caush: { progression: 4 },
				smog: { progression: 6 }
			}
		}
	} as unknown as ConditionsContext;
}
describe('Viajes de Broc', () => {
	it.each([
		[19, 0, false, false],
		[20, 0, true, false],
		[21, 0, false, false],
		[22, 0, true, false],
		[42, 37, true, false],
		[42, 38, false, false],
		[42, 50, false, false],
		[42, 51, false, true],
		[42, 52, false, true]
	] as const)('nimbao %i, nimba2 %i: oferta y despegue', (first, second, early, safe) => {
		const ctx = context(first, second);
		for (const id of ['voyage2', 'depart_4']) expect(evalCondition(ctx, workshop.links[id].cond!)).toBe(early);
		for (const id of ['voyage3', 'safe']) expect(evalCondition(ctx, workshop.links[id].cond!)).toBe(safe);
	});
	it('coinciden la presencia y la solicitud de ayuda con la bruma', () => {
		const visits = new Set<string>();
		for (let i = 0; i < 168; i++) {
			const ctx = context(42, 52, i);
			const present = evalCondition(ctx, brocDialog.cond);
			expect(evalCondition(ctx, nimbaoBrocAbsentDialog.cond)).toBe(!present);
			expect(evalCondition(ctx, caushBrocDialog.cond)).toBe(present);
			const away = brocVisits.filter(v => evalCondition(ctx, v.cond));
			expect(away).toHaveLength(present ? 0 : 1);
			for (const v of away) visits.add(v.id);
		}
		expect(visits.size).toBe(3);
	});
	it.each(['brocport', 'brocbslt', 'brocilewkk'])('un accidente %s tiene prioridad sobre las visitas horarias', tag => {
		for (let h of [17, 18]) {
			const ctx = context(20, 0, h, [tag]);
			expect(evalCondition(ctx, brocDialog.cond)).toBe(false);
			expect(evalCondition(ctx, nimbaoBrocAbsentDialog.cond)).toBe(true);
			expect(brocVisits.some(v => evalCondition(ctx, v.cond))).toBe(false);
		}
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
