import { describe, expect, it } from 'vitest';

import { MapZone } from '../../src/models/enums/MapZone.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { Monster, monsterList } from '../../src/models/monster/monsterList.js';
import { monsterLivesAt } from '../../src/models/monster/monsterSpawn.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';

const placeOf = (id: PlaceEnum) => Object.values(placeListv2).find(p => p.placeId === id)!;
const wildAt = (id: PlaceEnum) =>
	Object.values(monsterList)
		.filter(m => monsterLivesAt(m, placeOf(id)))
		.map(m => m.name)
		.sort();

describe('Wild monsters of Nimbao', () => {
	it('lists the monsters of the original game place by place', () => {
		expect(wildAt(PlaceEnum.TETE_DE_L_ILE)).toEqual(['cyclo', 'ecu', 'groms', 'lapouf']);
		expect(wildAt(PlaceEnum.PONT)).toEqual(['cyclo', 'ecu', 'grom2', 'groms', 'lapouf']);
		expect(wildAt(PlaceEnum.CITE_ARBORIS)).toEqual(['cyclo', 'cyclo2', 'doro', 'groms']);
		expect(wildAt(PlaceEnum.PLAINES_ENNEIGEES)).toEqual(['ecu', 'grom3', 'lapouf']);
		expect(wildAt(PlaceEnum.PALAIS_DE_L_ARCHIDOROGON)).toEqual(['doro2', 'dorolu']);
	});

	it('has the wild Dorogon of the original at the gate and in Arboris city', () => {
		const doro = monsterList[Monster.WILD_DOROGON];
		expect(doro).toMatchObject({ name: 'doro', level: 45, hp: 120, xp: 15, xpBonus: 5, odds: 50 });
		expect(doro.places).toEqual([PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR, PlaceEnum.CITE_ARBORIS]);
	});

	it('has monsters at every place of Nimbao where a Dinoz can stand', () => {
		const places = Object.values(placeListv2).filter(
			// Places with a goto (the way up the tower) send the Dinoz straight to another place.
			p => p.map === MapZone.NIMBAO && !('gotoPlaceId' in p && p.gotoPlaceId)
		);
		expect(places.length).toBeGreaterThan(18);
		for (const place of places) expect([place.name, wildAt(place.placeId)]).not.toEqual([place.name, []]);
	});

	it('gives the temple the monsters of the summit of the sacred mountain', () => {
		expect(wildAt(PlaceEnum.TEMPLE)).toEqual(wildAt(PlaceEnum.SOMMET_DU_MONT_SACRE));
	});

	it('lets a monster bound to all zones appear only at its own places (how Caushemesh lists its monsters)', () => {
		const cityMonster = { zones: [MapZone.ALL], places: [140] };
		expect(monsterLivesAt(cityMonster, { placeId: 140, map: MapZone.ALL })).toBe(true);
		expect(monsterLivesAt(cityMonster, { placeId: 139, map: MapZone.ALL })).toBe(false);
	});

	it('keeps place-only monsters of other zones out of the wild', () => {
		// The guards of the Monster Island war have places and no zone: they only appear in that war.
		const island = Object.values(placeListv2).filter(p => p.map === MapZone.ILEMONSTRE);
		for (const place of island) {
			const names = Object.values(monsterList)
				.filter(m => monsterLivesAt(m, place))
				.map(m => m.name);
			expect(names).not.toContain('mugard');
			expect(names).not.toContain('frutox');
			expect(names).not.toContain('singmu');
		}
	});

	it('still spawns the monsters of an ordinary zone by zone, narrowed by their places', () => {
		const wolf = { zones: [MapZone.DINOLAND], places: undefined };
		const bandit = { zones: [MapZone.STEPPE], places: [65] };
		expect(monsterLivesAt(wolf, { placeId: 1, map: MapZone.DINOLAND })).toBe(true);
		expect(monsterLivesAt(wolf, { placeId: 72, map: MapZone.NIMBAO })).toBe(false);
		expect(monsterLivesAt(bandit, { placeId: 65, map: MapZone.STEPPE })).toBe(true);
		expect(monsterLivesAt(bandit, { placeId: 66, map: MapZone.STEPPE })).toBe(false);
	});
});
