import { describe, expect, it } from 'vitest';

import { MapZone } from '../../src/models/enums/MapZone.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { monsterByKey } from '../../src/models/monster/monsterKeyMap.js';
import { monsterList } from '../../src/models/monster/monsterList.js';
import { monsterLivesAt } from '../../src/models/monster/monsterSpawn.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { skillList } from '../../src/models/skills/skillList.js';

const keys = ['darkic', 'darkid', 'darkie', 'darkif', 'darkig', 'darkih'] as const;
const places = Object.values(placeListv2);
const darkAt = (id: PlaceEnum) => {
	const place = places.find(p => p.placeId === id)!;
	return keys.filter(key => monsterLivesAt(monsterByKey[key]!, place));
};

describe('Dark Dinoz of levels 62 to 68', () => {
	// Motion Twin, monsters.xml: level, life, xp and probability. The elements (fire:wood:water:lightning:air)
	// are 60 % of the original ones: at full strength they beat most level 60 Dinoz.
	it.each([
		['darkic', 62, 200, 55, 40, [15, 25, 5, 25, 15]],
		['darkid', 63, 200, 60, 40, [10, 20, 20, 25, 25]],
		['darkie', 64, 200, 65, 30, [20, 15, 10, 10, 5]],
		['darkif', 65, 300, 70, 20, [5, 10, 20, 20, 10]],
		['darkig', 66, 250, 75, 20, [25, 20, 25, 20, 10]],
		['darkih', 68, 300, 80, 10, [10, 25, 5, 25, 10]]
	] as const)(
		'%s keeps the values of the original game, with weaker elements',
		(key, level, hp, xp, odds, elements) => {
			const [fire, wood, water, lightning, air] = elements.map(value => Math.round(value * 0.6));
			const monster = monsterByKey[key]!;
			expect(monster).toMatchObject({
				name: key,
				level,
				hp,
				xp,
				odds,
				elements: { fire, wood, water, lightning, air },
				dark: true,
				minZoneXp: 2,
				firstBlow: { min: 90, max: 150, maxShare: 0.8 },
				minDinozLevel: 55,
				canBeCaptured: false
			});
			for (const skill of monster.skills!) expect(skillList[skill]).toBeDefined();
		}
	);

	it('has the six in every place of Dinoland, the west of Dinotown and the islands, and nowhere else', () => {
		for (const id of [
			PlaceEnum.FORCEBRUT,
			PlaceEnum.COLLINES_ESCARPEES,
			PlaceEnum.FOUTAINE_DE_JOUVENCE,
			PlaceEnum.DINOVILLE,
			PlaceEnum.UNIVERSITE,
			PlaceEnum.PLACE_DU_MARCHE,
			PlaceEnum.PAPY_JOE,
			PlaceEnum.PORT_DE_PRECHE,
			PlaceEnum.DINOPLAZA,
			PlaceEnum.VILLA,
			PlaceEnum.POSTE_DE_GARDE,
			PlaceEnum.CHATEAU_DE_DINOVILLE,
			PlaceEnum.CHUTES_MUTANTES,
			PlaceEnum.DOME_SOULAFLOTTE,
			PlaceEnum.MARAIS_COLLANT
		]) {
			expect(darkAt(id)).toEqual([...keys]);
		}
		// Not in Nimbao, the Monster Island, Caushemesh or the Dark World.
		const zones = [MapZone.DINOLAND, MapZone.DINOWEST, MapZone.ILES];
		for (const place of places) {
			const expected = zones.includes(place.map) ? [...keys] : [];
			expect([place.name, darkAt(place.placeId)]).toEqual([place.name, expected]);
		}
	});

	it('are the only ones out of the usual draw by level', () => {
		const marked = Object.values(monsterList).filter(monster => monster.minDinozLevel);
		expect(marked.map(monster => monster.name)).toEqual([...keys]);
	});
});
