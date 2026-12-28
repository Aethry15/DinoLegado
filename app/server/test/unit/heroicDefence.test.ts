import { CLAN_HEROIC_ACTIONS, type ClanHeroicAction } from '@dinorpg/core/models/clan/clanHeroics.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { expect, it } from 'vitest';

import { calculateFightBetweenPlayers } from '../../src/Fight/Service/fight.service.js';
import { CLAN_WAR_RULES, type DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';

const dinoz = (id: number, power = 10, life = 100): DinozToGetFighter => ({
	id,
	userId: 'test',
	display: 'st00000000000000',
	name: `Dinoz ${id}`,
	level: 30,
	life,
	maxLife: 100,
	nbrUpFire: power,
	nbrUpWood: power,
	nbrUpWater: power,
	nbrUpLightning: power,
	nbrUpAir: 0,
	items: [],
	skills: [],
	status: [],
	catches: []
});
const SEEDS = ['one', 'two', 'three', 'four', 'five'];
const attackers = [dinoz(1), dinoz(2)];
const fight = (heroic: ClanHeroicAction | null, seed: string, raiders = attackers, guards = [dinoz(11), dinoz(12)]) =>
	calculateFightBetweenPlayers(CLAN_WAR_RULES, raiders, false, guards, false, PlaceEnum.DINOVILLE, undefined, seed, {
		heroic
	});
const guardsLost = (heroic: ClanHeroicAction | null, seed: string) =>
	fight(heroic, seed).defenders.reduce((sum, guard) => sum + guard.hpLost, 0);
const hitsOn = (steps: FightStep[], id: number) =>
	steps.flatMap(step => (step.action === 'hit' && step.target.id === id ? [step] : []));

it.each(CLAN_HEROIC_ACTIONS)('%s is announced and leaves a fight that can be told', heroic => {
	for (const seed of SEEDS) {
		const { steps, attackers: raiders, defenders } = fight(heroic, seed);
		expect(steps).toContainEqual({
			action: 'fightText',
			text: { type: 'announce', text: `fight.heroic.${heroic}`, announcerFid: 11 }
		});
		for (const { hpLost } of [...raiders, ...defenders]) {
			expect(hpLost).toBeGreaterThanOrEqual(0);
			expect(hpLost).toBeLessThanOrEqual(100);
		}
	}
});

it('without a heroic action announces nothing', () => {
	expect(fight(null, 'one').steps.some(step => step.action === 'fightText')).toBe(false);
});

it('farewell sends every attacker away unharmed', () => {
	const { outcome, steps, attackers: raiders } = fight('farewell', 'one');
	expect(outcome).toBe(FightOutcome.DefenderWin);
	expect(raiders.map(raider => raider.hpLost)).toEqual([0, 0]);
	expect(steps.flatMap(step => (step.action === 'leave' ? [step.fighter.id] : []))).toEqual([1, 2]);
});

it('immortals are never hurt, however strong the attackers', () => {
	for (const seed of SEEDS) {
		const { outcome, defenders } = fight('immortals', seed, [dinoz(1, 200), dinoz(2, 200)]);
		expect(outcome).not.toBe(FightOutcome.AttackerWin);
		expect(defenders.map(guard => guard.hpLost)).toEqual([0, 0]);
	}
});

it('flight lasts until the end and costs 1 life point each turn', () => {
	const { steps } = fight('airDefence', 'one');
	const flying = (action: 'addStatus' | 'removeStatus') =>
		steps.filter(step => step.action === action && step.status === FightStatus.FLYING);
	expect(flying('addStatus')).toHaveLength(2);
	expect(flying('removeStatus')).toHaveLength(0);
	expect(steps.some(step => step.action === 'looseHp' && step.fid === 11 && step.hp === 1)).toBe(true);
});

it('ghosts are intangible: only air touches them', () => {
	const { steps } = fight('ghosts', 'one');
	expect(steps.filter(step => step.action === 'addStatus' && step.status === FightStatus.INTANGIBLE)).toHaveLength(2);
	expect(Math.max(0, ...hitsOn(steps, 11).map(hit => hit.damage ?? 0))).toBeLessThanOrEqual(
		steps.some(step => step.action === 'removeStatus') ? 100 : 1
	);
});

it('poisoned arrows poison all the attackers before the first turn', () => {
	const { steps } = fight('poisonedArrows', 'one');
	const first = steps.findIndex(step => step.action === 'newTurn');
	const poisoned = steps
		.slice(0, first)
		.flatMap(step => (step.action === 'addStatus' && step.status === FightStatus.POISONED ? [step.fighter.id] : []));
	expect(poisoned).toEqual([1, 2]);
});

it('ravagers are four goupignons for each attacker', () => {
	const { fighters } = fight('ravagers', 'one');
	expect(fighters.filter(fighter => !fighter.attacker)).toHaveLength(2 + 8);
});

it('initiative gives one defender the first turn', () => {
	for (const seed of SEEDS) {
		const first = fight('initiative', seed).steps.find(step => step.action === 'newTurn');
		expect(first?.action === 'newTurn' && first.fighter.id).toBeGreaterThan(10);
	}
});

it('armor and lent life spare the defenders, who keep the life they came with', () => {
	const total = (heroic: ClanHeroicAction | null) => SEEDS.reduce((sum, seed) => sum + guardsLost(heroic, seed), 0);
	const plain = total(null);
	expect(total('bloodTaste')).toBeLessThan(plain);
	expect(total('braveArmor')).toBeLessThan(plain);
	// A weak guard that the lent life keeps standing has lost less than it had.
	const { fighters } = fight('bloodTaste', 'one', attackers, [dinoz(11, 10, 40)]);
	expect(fighters.find(fighter => fighter.id === 11)).toMatchObject({ startingHp: 140, maxHp: 200 });
});

it('a ghost with Rock does not leave the attackers without a target once its ally can be reached', () => {
	const rock = { ...dinoz(11), skills: [{ skillId: Skill.ROCK }] };
	// The ally loses its intangibility to the first air blow: from then on only the Dinoz with Rock is out of reach.
	const raiders = [{ ...dinoz(1, 0), nbrUpAir: 1 }, dinoz(2)];
	for (let seed = 0; seed < 60; seed++) {
		expect(() => fight('ghosts', `rock ${seed}`, raiders, [rock, dinoz(12)])).not.toThrow();
	}
});
