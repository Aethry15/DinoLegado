import { describe, expect, it } from 'vitest';

import type { ConditionsContext } from '../../src/models/conditions/conditionsContext.js';
import { PlaceEnum as P } from '../../src/models/enums/PlaceEnum.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { evalCondition } from '../../src/models/utils/conditions/evalConditions.js';

const port = P.PORT_MONSTRUEUX;
const exit = P.GO_TO_PORT_DE_PRECHE_THROUGHT_MONSTER_ISLAND;
const frutox = P.AVANT_POSTE_FRUTOX;
const forest = P.FORET_KAZE_KAMI;
const grotox = P.PALAIS_DU_GROTOX;
const vegetox = P.AVANT_POSTE_VEGETOX;
const palace = P.PALAIX_D_ANTRAXOV;
const ruins = P.RUINES_DE_CUSCOUZ;
const camp = P.CAMP_D_ELITE;
const first = [port, exit, frutox, forest, grotox];
const all = [...first, vegetox, palace, ruins, camp];

function reachable(start: P, progression: number, cleared: string[]) {
	const context = {
		world: { completedDungeonKeys: new Set(cleared) },
		user: { scenarios: { monisl: { progression } } }
	} as unknown as ConditionsContext;
	const reached = new Set([start]);
	for (const id of reached) {
		for (const move of placeListv2[id].moves) {
			if (!move.condition || evalCondition(context, move.condition)) reached.add(move.target);
		}
	}
	return reached;
}

describe('Isla de los Monstruos', () => {
	it('no deja rodear las alcantarillas por Vegetox ni cruzar de Vegetox a Frutox sin progreso', () => {
		expect(reachable(port, 0, [])).toEqual(new Set([port, exit]));
		expect(reachable(vegetox, 0, [])).toEqual(new Set([vegetox, port, exit]));
		expect(reachable(camp, 0, [])).not.toContain(ruins);
	});
	it('abre Frutox al salir de las alcantarillas y las ruinas solo tras Quetzaco', () => {
		for (const stage of [0, 1, 4]) expect(reachable(port, stage, ['mbegin'])).toEqual(new Set(first));
		for (const stage of [4, 5, 9]) {
			expect(reachable(port, stage, ['mbegin', 'mquetz'])).toEqual(new Set([...first, ruins]));
		}
	});
	it('conserva el paso a élite, los palacios y las misiones de paz', () => {
		for (const stage of [10, 11, 12, 16, 17, 18]) {
			expect(reachable(port, stage, ['mbegin', 'mquetz', 'mcuzco'])).toEqual(new Set(all));
			expect(reachable(palace, stage, ['mquetz'])).toContain(grotox);
		}
	});
	it.each(all.filter(id => id !== exit))('permite volver desde %i aun sin progreso', id => {
		expect(reachable(id, 0, [])).toContain(exit);
		expect(placeListv2[exit].gotoPlaceId).toBe(P.PORT_DE_PRECHE);
	});
});
