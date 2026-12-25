import { describe, expect, it } from 'vitest';

import type { ConditionsContext } from '../../src/models/conditions/conditionsContext.js';
import { MapZone } from '../../src/models/enums/MapZone.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { JAZZ_FEATURE } from '../../src/models/place/jazzPortal.js';
import { placeListv2, SWAMP_FLOODED_DAYS } from '../../src/models/place/placeListv2.js';
import { evalCondition } from '../../src/models/utils/conditions/evalConditions.js';

const SWAMP = placeListv2[PlaceEnum.MARAIS_COLLANT];
const PAST_SWAMP = placeListv2[PlaceEnum.JMARAI];
const gate = SWAMP.moves.find(move => move.target === PlaceEnum.GOJAZZ);

/** Diciembre de 2026: el 20 es domingo, así que 20 + n es el día n de la semana. */
const onDay = (day: number) => new Date(2026, 11, 20 + day, 12);

type Traveler = { day?: number; level?: number; fmedal?: number; features?: string[] };

function opensFor({ day = 0, level = 1, fmedal = 15, features = [JAZZ_FEATURE] }: Traveler): boolean {
	const context = {
		now: onDay(day),
		dinoz: { level },
		user: { scenarios: { fmedal: { progression: fmedal } } },
		world: { activeFeatures: new Set(features) }
	} as unknown as ConditionsContext;
	return evalCondition(context, gate!.condition!);
}

describe('el paso entre los dos Pantanos Pegajosos', () => {
	it('se cierra exactamente los días de inundación del pantano', () => {
		expect([0, 1, 2, 3, 4, 5, 6].filter(day => !opensFor({ day }))).toEqual(SWAMP_FLOODED_DAYS);
	});

	it('pide el Templo Celeste terminado y la isla publicada, sin nivel mínimo', () => {
		expect(opensFor({})).toBe(true);
		expect(opensFor({ fmedal: 14 })).toBe(false);
		expect(opensFor({ features: [] })).toBe(false);
	});

	it('lleva de un pantano al otro y de vuelta', () => {
		expect(placeListv2[PlaceEnum.GOJAZZ].gotoPlaceId).toBe(PlaceEnum.JMARAI);
		expect(placeListv2[PlaceEnum.GOMARA].gotoPlaceId).toBe(PlaceEnum.MARAIS_COLLANT);
	});

	it('la vuelta no tiene ninguna condición: nadie se queda encerrado en el pasado', () => {
		const back = PAST_SWAMP.moves.find(move => move.target === PlaceEnum.GOMARA);
		expect(back).toBeDefined();
		expect(back?.condition).toBeUndefined();
		expect(placeListv2[PlaceEnum.GOMARA].condition).toBeUndefined();
		expect(placeListv2[PlaceEnum.GOMARA].activeKey).toBeUndefined();
	});

	it('es la única entrada a la isla y la única salida', () => {
		const island = new Set<number>(
			Object.values(placeListv2)
				.filter(place => place.map === MapZone.JAZZ && place.gotoPlaceId === undefined)
				.map(place => place.placeId)
		);
		const crossings = Object.values(placeListv2).flatMap(from =>
			from.moves
				.map(move => ({ from: from.placeId, to: placeListv2[move.target].gotoPlaceId ?? move.target }))
				.filter(({ from, to }) => island.has(from) !== island.has(to))
		);
		expect(crossings).toEqual([
			{ from: PlaceEnum.MARAIS_COLLANT, to: PlaceEnum.JMARAI },
			{ from: PlaceEnum.JMARAI, to: PlaceEnum.MARAIS_COLLANT }
		]);
	});

	it('desde cualquier lugar de la isla se puede volver caminando al pantano', () => {
		for (const start of Object.values(placeListv2).filter(place => place.map === MapZone.JAZZ)) {
			const seen = new Set<number>([start.gotoPlaceId ?? start.placeId]);
			for (const id of seen)
				placeListv2[id as PlaceEnum].moves.forEach(move => !move.condition && seen.add(move.target));
			expect(seen.has(PlaceEnum.GOMARA), start.name).toBe(true);
		}
	});

	it('al pantano solo llega un camino, el del Mercado: los demás lo rodean', () => {
		const paths = Object.values(placeListv2)
			.filter(place => place.map === MapZone.JAZZ && place.gotoPlaceId === undefined)
			.filter(place => place.moves.some(move => move.target === PlaceEnum.JMARAI))
			.map(place => place.placeId);
		expect(paths).toEqual([PlaceEnum.JMARCH]);
	});

	it('todos los caminos de la isla son de ida y vuelta', () => {
		for (const place of Object.values(placeListv2).filter(place => place.map === MapZone.JAZZ)) {
			for (const { target } of place.moves) {
				if (placeListv2[target].gotoPlaceId !== undefined) continue;
				expect(
					placeListv2[target].moves.some(move => move.target === place.placeId),
					`${target}`
				).toBe(true);
			}
		}
	});
});
