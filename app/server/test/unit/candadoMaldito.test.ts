import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightBetweenPlayers } from '../../src/Fight/Service/fight.service.js';
import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';
import { CLAN_BATTLE_RULES, type DinozToGetFighter, MONSTER_FIGHT_RULES } from '../../src/utils/fight/fight.mapper.js';
import { activateSkill, createStatus } from '../../src/utils/fight/fightMethods.js';
import type { DetailedFight } from '../../src/utils/fight/generateFight.js';
import { initializeDinoz, initializeMonster } from '../../src/utils/fight/getFighters.js';

const place = PlaceEnum.DINOVILLE;

/** Fire is its best element and air its weakest one. */
const dino = (id: number, items: Item[] = []) =>
	({
		id,
		userId: `player-${id}`,
		name: `Dino ${id}`,
		level: 60,
		life: 400,
		maxLife: 400,
		nbrUpFire: 20,
		nbrUpWood: 14,
		nbrUpWater: 10,
		nbrUpLightning: 9,
		nbrUpAir: 7,
		display: 'st00000000000000',
		skills: [],
		items: items.map(itemId => ({ itemId })),
		status: [],
		catches: [],
		clanEggRank: null
	}) as unknown as DinozToGetFighter;

const against = (monsters: MonsterFiche[], seed: string, items = [Item.CURSE_LOCKER]) =>
	calculateFightVsMonsters([dino(1, items)], { id: 'player-1', cooker: false }, place, monsters, seed);

const uses = (steps: FightStep[]) =>
	steps.filter(step => step.action === 'itemUse' && step.itemId === Item.CURSE_LOCKER).length;

/** Who the locker locked: the status that follows its use, whatever else locks a fighter later. */
function lockedBy(steps: FightStep[]) {
	const used = steps.findIndex(step => step.action === 'itemUse' && step.itemId === Item.CURSE_LOCKER);
	if (used === -1) return undefined;
	const status = steps.slice(used).find(step => step.action === 'addStatus' && step.status === FightStatus.LOCKED);
	return status?.action === 'addStatus' ? status.fighter.id : undefined;
}

/** Elements of the assaults of a fighter while it is locked, and once it is free again. */
function assaults(steps: FightStep[], id: number) {
	const result = { locked: [] as ElementType[], free: [] as ElementType[] };
	let locked = false;
	for (const step of steps) {
		if (step.action === 'addStatus' && step.fighter.id === id && step.status === FightStatus.LOCKED) locked = true;
		if (step.action === 'removeStatus' && step.fighter.id === id && step.status === FightStatus.LOCKED) locked = false;
		if (step.action === 'hit' && step.fighter.id === id && step.skill === undefined)
			result[locked ? 'locked' : 'free'].push(...step.elements);
	}
	return result;
}

const ELEMENTS = {
	fire: ElementType.FIRE,
	wood: ElementType.WOOD,
	water: ElementType.WATER,
	lightning: ElementType.LIGHTNING,
	air: ElementType.AIR
} as const;
function weakest({ elements }: MonsterFiche) {
	const known = (Object.keys(ELEMENTS) as Array<keyof typeof ELEMENTS>).filter(key => elements[key] > 0);
	const least = Math.min(...known.map(key => elements[key]));
	return known.filter(key => elements[key] === least).map(key => ELEMENTS[key]);
}

describe('Candado maldito', () => {
	const darkDinoz = [
		...new Set(
			Object.values(monsterList)
				.filter(({ firstBlow }) => firstBlow)
				.map(({ id }) => id as Monster)
		)
	];

	it('conoce a los seis Dinos Oscuros', () => {
		expect(darkDinoz).toHaveLength(6);
	});

	it.each(darkDinoz)('bloquea a %s en su elemento más débil y después lo suelta', id => {
		const monster = monsterList[id];
		const locked: ElementType[] = [];
		const free: ElementType[] = [];
		for (let i = 0; i < 40; i++) {
			const { steps, attackers } = against([monster], `candado-${id}-${i}`);
			expect(uses(steps)).toBe(1);
			const target = lockedBy(steps);
			expect(target).toBeLessThan(0);
			const elements = assaults(steps, target!);
			locked.push(...elements.locked);
			free.push(...elements.free);
			// It is a magic item: it stays with the Dinoz.
			expect(attackers[0].itemsUsed).not.toContain(Item.CURSE_LOCKER);
		}
		expect(locked.length).toBeGreaterThan(0);
		expect(weakest(monster)).toEqual(expect.arrayContaining([...new Set(locked)]));
		expect(new Set(free).size).toBeGreaterThan(1);
	});

	it('bloquea a cualquier monstruo o jefe', () => {
		const missed: string[] = [];
		for (const monster of [...Object.values(monsterList), ...Object.values(bossList)]) {
			const { steps } = against([monster], `candado-todos-${monster.name}`);
			if (uses(steps) !== 1 || !(lockedBy(steps)! < 0)) missed.push(monster.name);
		}
		expect(missed).toEqual([]);
	}, 60_000);

	it('elige a un solo rival del grupo, y puede ser cualquiera', () => {
		const group = [monsterList[Monster.DARK_FEROSS], monsterList[Monster.DARK_QUETZU], monsterList[Monster.GOBLIN]];
		const chosen = new Set<number>();
		for (let i = 0; i < 40; i++) {
			const { steps } = against(group, `candado-grupo-${i}`);
			expect(uses(steps)).toBe(1);
			chosen.add(lockedBy(steps)!);
		}
		expect(chosen.size).toBe(group.length);
	});

	describe('varios candados a la vez', () => {
		const LOCKER = Item.CURSE_LOCKER;
		const group = [monsterList[Monster.DARK_FEROSS], monsterList[Monster.DARK_QUETZU], monsterList[Monster.GOBLIN]];

		/** Who is locked before anybody plays: only the lockers can do it that early. */
		const lockedAtStart = (steps: FightStep[]) =>
			steps
				.slice(
					0,
					steps.findIndex(step => step.action === 'newTurn')
				)
				.flatMap(step => (step.action === 'addStatus' && step.status === FightStatus.LOCKED ? [step.fighter.id] : []));

		it.each([
			{ caso: 'dos Dinos con uno cada uno', items: [[LOCKER], [LOCKER], []], rivals: 3, expected: 2 },
			{ caso: 'tres Dinos con uno cada uno', items: [[LOCKER], [LOCKER], [LOCKER]], rivals: 3, expected: 3 },
			{ caso: 'un Dino con dos', items: [[LOCKER, LOCKER]], rivals: 3, expected: 2 },
			{ caso: 'más candados que rivales', items: [[LOCKER, LOCKER], [LOCKER]], rivals: 2, expected: 2 },
			{ caso: 'dos candados y un solo rival', items: [[LOCKER], [LOCKER]], rivals: 1, expected: 1 }
		])('$caso: cada uno elige a un rival libre', ({ caso, items, rivals, expected }) => {
			for (let i = 0; i < 40; i++) {
				const seed = `candado-varios-${caso}-${i}`;
				const team = items.map((carried, index) => dino(index + 1, carried));
				const fights = [
					calculateFightVsMonsters(team, { id: 'player-1', cooker: false }, place, group.slice(0, rivals), seed),
					calculateFightBetweenPlayers(
						CLAN_BATTLE_RULES,
						team,
						false,
						Array.from({ length: rivals }, (_, index) => dino(index + 11)),
						false,
						place,
						undefined,
						seed
					)
				];
				for (const { steps } of fights) {
					const locked = lockedAtStart(steps);
					expect(locked).toHaveLength(expected);
					expect(new Set(locked).size).toBe(expected);
					// A locker with nobody left to lock is not shown either.
					expect(uses(steps)).toBe(expected);
				}
			}
		});

		it('los dos equipos del campeonato reparten los suyos por separado', () => {
			const { steps } = calculateFightBetweenPlayers(
				CLAN_BATTLE_RULES,
				[dino(1, [LOCKER]), dino(2, [LOCKER])],
				false,
				[dino(11, [LOCKER]), dino(12, [LOCKER])],
				false,
				place,
				undefined,
				'candado-dos-equipos'
			);
			expect(lockedAtStart(steps).sort((a, b) => a - b)).toEqual([1, 2, 11, 12]);
		});
	});

	it('no aparece si nadie lo lleva', () => {
		const { steps } = against([monsterList[Monster.GOBLIN]], 'candado-sin', []);
		expect(uses(steps)).toBe(0);
	});

	it.each(['ataca', 'defiende'])('sigue bloqueando a un Dino rival en el campeonato cuando %s', side => {
		const mine = side === 'ataca' ? 1 : 2;
		for (let i = 0; i < 20; i++) {
			const team = (id: number) => [dino(id, id === mine ? [Item.CURSE_LOCKER] : [])];
			const { steps } = calculateFightBetweenPlayers(
				CLAN_BATTLE_RULES,
				team(1),
				false,
				team(2),
				false,
				place,
				undefined,
				`candado-clanes-${side}-${i}`
			);
			expect(lockedBy(steps)).toBe(3 - mine);
			expect([...new Set(assaults(steps, 3 - mine).locked)]).toEqual([ElementType.AIR]);
		}
	});

	it.each([true, false])('Demyom repite elemento en su ataque solo si está bloqueado (%s)', locked => {
		const rng = () => 0.5;
		const memory = { existingMonsters: 0, renfortApplied: 0, wormCalls: 0 };
		const boss = initializeMonster(memory, null, 1, bossList[Boss.DEMYOM_DEFENDER], place, false, rng);
		if (locked) boss.status.push(createStatus(FightStatus.LOCKED));
		const fight = {
			rng,
			place,
			outcome: null,
			steps: [],
			overtimeDamage: 0,
			initialDinozList: [],
			fighters: [boss, initializeDinoz(null, 0, dino(1), place, false, rng)],
			protectedFighters: [],
			deads: [],
			time: 0,
			nextStatusTrigger: 0,
			nextCycleTrigger: 0,
			lastFighterId: undefined,
			attackerData: { hasCook: false },
			defenderData: { hasCook: false },
			rules: { ...MONSTER_FIGHT_RULES },
			stats: {} as DetailedFight['stats'],
			cursedWandTargets: []
		} as DetailedFight;
		const before = boss.element;
		expect(activateSkill(fight, skillList[Skill.M_DEMYOM_ATTACK])).toBe(true);
		expect(boss.element === before).toBe(locked);
	});
});
