import { describe, expect, it } from 'vitest';

import { MapZone } from '../../src/models/enums/MapZone.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { Stat } from '../../src/models/enums/SkillStat.js';
import type { MonsterFiche } from '../../src/models/monster/monsterFiche.js';
import { monsterByKey } from '../../src/models/monster/monsterKeyMap.js';
import { Monster, monsterList } from '../../src/models/monster/monsterList.js';
import { monsterLivesAt } from '../../src/models/monster/monsterSpawn.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { skillList } from '../../src/models/skills/skillList.js';

const wistiti = monsterList[Monster.WISTITI];
const cocodrino = monsterList[Monster.COCODRINO];
const mosquito = monsterList[Monster.MOSQUITO];
const pacifica = monsterList[Monster.PACIFICA];

/** Places where a monster lives. */
const homesOf = (monster: MonsterFiche) =>
	Object.values(placeListv2)
		.filter(place => monsterLivesAt(monster, place))
		.map(place => place.placeId)
		.sort();
/** Chance that its skills give it, from 0 to 1. */
const chanceOf = (monster: MonsterFiche, stat: Stat.COUNTER | Stat.MULTIHIT | Stat.EVASION) =>
	(monster.skills ?? []).reduce((total, skill) => total * (skillList[skill].effects?.[stat]?.value ?? 1), 1) - 1;

describe('el Wistiti de la Isla de Jazz', () => {
	it('vive en el pantano, la jungla y la caverna del pasado, y en ningún otro lugar', () => {
		expect(homesOf(wistiti)).toEqual([PlaceEnum.JMARAI, PlaceEnum.JJUNGL, PlaceEnum.JCAVER].sort());
	});

	it('no aparece ningún monstruo del presente en la isla', () => {
		const island = Object.values(placeListv2).filter(place => place.map === MapZone.JAZZ);
		const visitors = Object.values(monsterList).filter(monster => island.some(place => monsterLivesAt(monster, place)));
		expect(visitors.map(monster => monster.name)).toEqual(['wistiti', 'cocodrino', 'mosquito', 'pacifica']);
	});

	it('devuelve cerca de un golpe de cada tres', () => {
		expect(chanceOf(wistiti, Stat.COUNTER)).toBeCloseTo(0.32);
		expect(monsterByKey.wistiti).toBe(wistiti);
	});
});

describe('el Cocodrino de la Isla de Jazz', () => {
	it('vive solo en la jungla del pasado, donde está el lago', () => {
		expect(homesOf(cocodrino)).toEqual([PlaceEnum.JJUNGL]);
		expect(monsterByKey.cocodrino).toBe(cocodrino);
	});

	it('repite uno de cada cinco golpes y nunca contraataca', () => {
		expect(chanceOf(cocodrino, Stat.MULTIHIT)).toBeCloseTo(0.2);
		expect(chanceOf(cocodrino, Stat.COUNTER)).toBe(0);
	});
});

describe('el mosquito de la Isla de Jazz', () => {
	it('vive solo en el pantano del pasado', () => {
		expect(homesOf(mosquito)).toEqual([PlaceEnum.JMARAI]);
		expect(monsterByKey.mosquito).toBe(mosquito);
	});

	it('esquiva uno de cada cinco golpes, y ni repite ni contraataca', () => {
		expect(chanceOf(mosquito, Stat.EVASION)).toBeCloseTo(0.2);
		expect(chanceOf(mosquito, Stat.MULTIHIT)).toBe(0);
		expect(chanceOf(mosquito, Stat.COUNTER)).toBe(0);
	});

	it('pega más flojo que los otros dos', () => {
		expect(mosquito.bonus_attack).toBeLessThan(Math.min(wistiti.bonus_attack, cocodrino.bonus_attack));
	});
});

describe('la planta carnívora de la Isla de Jazz', () => {
	it('vive en la Fuente Cantante y en la jungla del pasado', () => {
		expect(homesOf(pacifica)).toEqual([PlaceEnum.JFOUNT, PlaceEnum.JJUNGL].sort());
		expect(monsterByKey.pacifica).toBe(pacifica);
	});

	it('ni esquiva, ni repite golpes, ni contraataca', () => {
		for (const stat of [Stat.EVASION, Stat.MULTIHIT, Stat.COUNTER] as const) {
			expect(chanceOf(pacifica, stat)).toBe(0);
		}
	});

	it('a cambio, aguanta y pega más que los demás', () => {
		for (const other of [wistiti, cocodrino, mosquito]) {
			expect(pacifica.hp).toBeGreaterThan(other.hp);
			expect(pacifica.bonus_attack).toBeGreaterThan(other.bonus_attack);
		}
	});
});

describe('los grupos de la Isla de Jazz', () => {
	it('los Wistitis van siempre de a tres o cuatro', () => {
		expect(wistiti.pack).toBe(true);
		expect(wistiti.groups!.map(({ quantity }) => 1 + quantity)).toEqual([3, 4]);
	});

	it('el Cocodrino viene con uno o dos mosquitos', () => {
		expect(cocodrino.escort!.monster).toBe(Monster.MOSQUITO);
		expect(cocodrino.escort!.groups.map(({ quantity }) => quantity)).toEqual([1, 2]);
	});
});
