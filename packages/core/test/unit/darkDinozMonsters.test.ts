import { describe, expect, it } from 'vitest';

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
	// Motion Twin, monsters.xml: level, life, xp, probability, elements (fire:wood:water:lightning:air).
	it.each([
		['darkic', 62, 200, 55, 40, [15, 25, 5, 25, 15]],
		['darkid', 63, 200, 60, 40, [10, 20, 20, 25, 25]],
		['darkie', 64, 200, 65, 30, [20, 15, 10, 10, 5]],
		['darkif', 65, 300, 70, 20, [5, 10, 20, 20, 10]],
		['darkig', 66, 250, 75, 20, [25, 20, 25, 20, 10]],
		['darkih', 68, 300, 80, 10, [10, 25, 5, 25, 10]]
	] as const)('%s keeps the values of the original game', (key, level, hp, xp, odds, elements) => {
		const [fire, wood, water, lightning, air] = elements;
		const monster = monsterByKey[key]!;
		expect(monster).toMatchObject({
			name: key,
			level,
			hp,
			xp,
			odds,
			elements: { fire, wood, water, lightning, air },
			dark: true,
			canBeCaptured: false
		});
		for (const skill of monster.skills!) expect(skillList[skill]).toBeDefined();
	});

	it('lists them in the west of Dinotown', () => {
		expect(darkAt(PlaceEnum.VILLA)).toEqual(['darkic', 'darkid', 'darkif', 'darkig', 'darkih']);
		expect(darkAt(PlaceEnum.POSTE_DE_GARDE)).toEqual(['darkic', 'darkid', 'darkie', 'darkig', 'darkih']);
		expect(darkAt(PlaceEnum.CHATEAU_DE_DINOVILLE)).toEqual(['darkic', 'darkid', 'darkie', 'darkig', 'darkih']);
	});

	it('has none in the islands, Nimbao, the Monster Island, Caushemesh or any other place', () => {
		const listed = new Set([PlaceEnum.VILLA, PlaceEnum.POSTE_DE_GARDE, PlaceEnum.CHATEAU_DE_DINOVILLE]);
		for (const place of places) {
			if (!listed.has(place.placeId)) expect([place.name, darkAt(place.placeId)]).toEqual([place.name, []]);
		}
	});

	it('never lets them answer for a place without monsters of the level of the Dinoz', () => {
		const marked = Object.values(monsterList).filter(monster => monster.onlyInLevelRange);
		expect(marked.map(monster => monster.name)).toEqual([...keys]);
	});
});
