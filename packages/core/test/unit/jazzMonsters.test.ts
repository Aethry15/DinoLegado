import { describe, expect, it } from 'vitest';

import { MapZone } from '../../src/models/enums/MapZone.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { Stat } from '../../src/models/enums/SkillStat.js';
import { monsterByKey } from '../../src/models/monster/monsterKeyMap.js';
import { Monster, monsterList } from '../../src/models/monster/monsterList.js';
import { monsterLivesAt } from '../../src/models/monster/monsterSpawn.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { skillList } from '../../src/models/skills/skillList.js';

const wistiti = monsterList[Monster.WISTITI];

describe('el Wistiti de la Isla de Jazz', () => {
	it('vive en el pantano, la jungla y la caverna del pasado, y en ningún otro lugar', () => {
		const homes = Object.values(placeListv2)
			.filter(place => monsterLivesAt(wistiti, place))
			.map(place => place.placeId);
		expect(homes.sort()).toEqual([PlaceEnum.JMARAI, PlaceEnum.JJUNGL, PlaceEnum.JCAVER].sort());
	});

	it('no aparece ningún monstruo del presente en la isla', () => {
		const island = Object.values(placeListv2).filter(place => place.map === MapZone.JAZZ);
		const visitors = Object.values(monsterList).filter(monster => island.some(place => monsterLivesAt(monster, place)));
		expect(visitors.map(monster => monster.name)).toEqual(['wistiti']);
	});

	it('devuelve cerca de un golpe de cada tres', () => {
		const counter = (wistiti.skills ?? []).reduce(
			(total, skill) => total * (skillList[skill].effects?.[Stat.COUNTER]?.value ?? 1),
			1
		);
		expect(counter - 1).toBeCloseTo(0.32);
		expect(monsterByKey.wistiti).toBe(wistiti);
	});
});
