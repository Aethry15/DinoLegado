/** The duel of the wands in the history of a fight: who casts, from where, and when somebody is changed into Pistache. */
import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { SkillVisualEffect } from '@dinorpg/core/models/enums/SkillVisualEffect.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep, StepFighter } from '@dinorpg/core/models/fight/fightStep.js';
import { DinoAction } from '@dinorpg/core/models/fight/transpiler.js';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import translateFightStep from '../../src/fight/translateFightStep';
import { transpileFight } from '../../src/fight/transpileFight';
import { planWandShots, wandSpell } from '../../src/fight/wandShots';
import { drawWandDuel } from '../../src/utils/wandDuel/duelFight';

const t = (key: string) => key;
const DINOZ = 1;
const FRIEND = 2;
const KORGON = -1;
const WOLF = -2;
const fighter = (id: number, extra: Partial<FighterRecap> = {}): FighterRecap => ({
	id,
	type: id > 0 ? FighterType.DINOZ : FighterType.MONSTER,
	name: id > 0 ? 'Brizna' : 'k_korg',
	display: id > 0 ? '0BBBBBBBBBBB0000' : 'kmask_water',
	attacker: id > 0,
	maxHp: 100,
	startingHp: 100,
	energy: 100,
	maxEnergy: 100,
	energyRecovery: 1,
	...extra
});
const who = (id: number): StepFighter => ({ id, type: FighterType.DINOZ, name: 'x', attacker: id > 0 }) as StepFighter;
const turn = (id: number) => ({ action: 'newTurn', fighter: who(id), delta: 1 }) as unknown as FightStep;
const moveTo = (fid: number, tid: number, extra: object = {}) =>
	({ action: 'moveTo', fid, tid, ...extra }) as unknown as FightStep;
const moveBack = (fid: number) => ({ action: 'moveBack', fid }) as unknown as FightStep;
const hit = (from: number, to: number, damage: number | null = 5, extra: object = {}) =>
	({ action: 'hit', fighter: who(from), target: who(to), damage, elements: [], ...extra }) as unknown as FightStep;
const arrive = (...ids: number[]) => ids.map(fid => ({ action: 'arrive', fid }) as unknown as FightStep);

const play = (fighters: FighterRecap[], steps: FightStep[]) =>
	transpileFight(fighters, [...arrive(...fighters.map(({ id }) => id)), ...steps], t, true).filter(({ action }) =>
		[DinoAction.SKILL, DinoAction.GOTO, DinoAction.DAMAGES, DinoAction.RETURN].includes(action)
	);

beforeEach(() => setActivePinia(createPinia()));

describe('who has a wand', () => {
	const armed = [fighter(DINOZ, { wand: 'fire' }), fighter(KORGON, { wand: 'water' })];

	it('casts from his place instead of running up to his target', () => {
		const seen = play(armed, [turn(DINOZ), moveTo(DINOZ, KORGON), hit(DINOZ, KORGON, 12), moveBack(DINOZ)]);
		expect(seen.map(({ action }) => action)).toEqual([DinoAction.SKILL]);
		expect(seen[0]).toMatchObject({
			skill: SkillVisualEffect.PROJECTILE,
			details: { fid: DINOZ, targets: [{ id: KORGON, life: 12 }], fx: 'wand_fire', speed: 1 }
		});
	});

	it('casts the green ray if he is a Korgon, whatever his mask', () => {
		const [ray] = play(armed, [turn(KORGON), moveTo(KORGON, DINOZ), hit(KORGON, DINOZ), moveBack(KORGON)]);
		expect(ray).toMatchObject({ details: { fx: 'korgon_ray', targets: [{ id: DINOZ, life: 5 }] } });
		expect(wandSpell(fighter(KORGON), 'water')).toBe('korgon_ray');
		expect(wandSpell(fighter(DINOZ), 'water')).toBe('wand_water');
	});

	it('casts faster the next spells of a combo, and the ones that miss take no life', () => {
		const seen = play(armed, [
			turn(DINOZ),
			moveTo(DINOZ, KORGON),
			hit(DINOZ, KORGON, 4),
			hit(DINOZ, KORGON, null),
			moveBack(DINOZ)
		]);
		expect(seen).toMatchObject([
			{ details: { speed: 1, targets: [{ life: 4 }] } },
			{ details: { speed: 1.5, targets: [{ life: null }] } }
		]);
	});

	it('keeps his skills as they are: the wand only takes the place of the normal blow', () => {
		const skill = 11101;
		const steps = [turn(DINOZ), moveTo(DINOZ, KORGON, { skill }), hit(DINOZ, KORGON, 9, { skill }), moveBack(DINOZ)];
		const plain = play([fighter(DINOZ), fighter(KORGON)], steps);
		expect(play(armed, steps)).toEqual(plain);
		expect(plain.some(({ action }) => action === DinoAction.DAMAGES)).toBe(true);
	});

	it('is answered by a monster without one that does run up to him, and goes back', () => {
		const mixed = [fighter(DINOZ, { wand: 'fire' }), fighter(WOLF, { display: 'wolf', name: 'wolf' })];
		const seen = play(mixed, [
			turn(DINOZ),
			moveTo(DINOZ, WOLF),
			hit(DINOZ, WOLF),
			hit(WOLF, DINOZ, 3),
			moveBack(DINOZ),
			turn(WOLF)
		]);
		expect(seen.map(({ action }) => action)).toEqual([
			DinoAction.SKILL,
			DinoAction.GOTO,
			DinoAction.DAMAGES,
			DinoAction.RETURN
		]);
		expect(seen[1]).toMatchObject({ fid: WOLF, tid: DINOZ });
		expect(seen[3]).toMatchObject({ fid: WOLF });
	});

	it('still runs to cover a friend', () => {
		const steps = [moveTo(FRIEND, DINOZ), hit(KORGON, FRIEND), moveBack(FRIEND)];
		const plan = planWandShots([...armed, fighter(FRIEND, { wand: 'fire' })], steps);
		expect([...plan.stays]).toEqual([]);
	});
});

it('leaves a fight without wands exactly as it was', () => {
	const plain = [fighter(DINOZ), fighter(KORGON)];
	const steps = [turn(DINOZ), moveTo(DINOZ, KORGON), hit(DINOZ, KORGON), moveBack(DINOZ)];
	expect(play(plain, steps).map(({ action }) => action)).toEqual([
		DinoAction.GOTO,
		DinoAction.DAMAGES,
		DinoAction.RETURN
	]);
	expect(planWandShots(plain, steps)).toMatchObject({ stays: new Set(), comes: new Map(), returns: new Map() });
});

describe('who is changed into Pistache', () => {
	const armed = [fighter(DINOZ, { wand: 'fire' }), fighter(KORGON, { wand: 'water' })];
	const enchant = { action: 'enchant', fighter: who(DINOZ) } as unknown as FightStep;

	it('changes with the ray that has just hit him', () => {
		const seen = play(armed, [turn(KORGON), moveTo(KORGON, DINOZ), hit(KORGON, DINOZ), enchant, moveBack(KORGON)]);
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({ details: { fx: 'korgon_ray', pistache: [DINOZ] } });
	});

	it('comes into the next fights as Pistache, with the wand of the account', () => {
		const changed = [fighter(DINOZ, { wand: 'air', look: 'pistache' }), fighter(KORGON, { wand: 'water' })];
		const added = transpileFight(changed, arrive(DINOZ, KORGON), t, true).filter(
			({ action }) => action === DinoAction.ADD
		);
		expect(added).toMatchObject([
			{ fighter: { fid: DINOZ, wand: 'air', look: 'pistache' } },
			{ fighter: { fid: KORGON } }
		]);
		expect(added[1]).not.toHaveProperty('fighter.look');
	});
});

describe('what the history tells', () => {
	const armed = [fighter(DINOZ, { wand: 'fire' }), fighter(KORGON, { wand: 'water' })];
	/** The text of each step and the element that it names. */
	const told = (fighters: FighterRecap[], ...steps: FightStep[]) =>
		steps.map(step => {
			const say = vi.fn((key: string, _data?: Record<string, string | number>) => key);
			translateFightStep(step, say, fighters);
			const [key, data] = say.mock.calls.find(([text]) => text.startsWith('fight.step.'))!;
			return [key.slice('fight.step.'.length), data?.elements];
		});

	it('is the spell of the wand, not the assault of the Dinoz', () => {
		const assault = hit(DINOZ, KORGON, 5, { elements: [ElementType.WATER] });
		expect(
			told(
				armed,
				assault,
				{ ...assault, critical: true } as FightStep,
				hit(KORGON, DINOZ),
				hit(KORGON, DINOZ, 5, { critical: true }),
				hit(DINOZ, KORGON, null)
			)
		).toEqual([
			['spell', ':fire:'],
			['spell-critical', ':fire:'],
			['ray', ':water:'],
			['ray-critical', ':water:'],
			['hit-dodge', undefined]
		]);
	});

	it('stays the same for his skills and for who has no wand', () => {
		const assault = hit(DINOZ, KORGON, 5, { elements: [ElementType.WATER] });
		expect(told(armed, { ...assault, skill: 1 } as FightStep)).toEqual([['hit', ':water:']]);
		expect(told([fighter(DINOZ), fighter(KORGON)], assault)).toEqual([['hit', ':water:']]);
	});
});

describe('the drawing of the duel', () => {
	it('touches nothing in a fight that has none of it', () => {
		const state = { _fighter: {} };
		const volley = { update: vi.fn() };
		const history = { addFighter: vi.fn(() => state), skill: vi.fn(() => ({ getSkill: () => volley })) };
		const scene = { dm: { addSprite: vi.fn(), addContainer: vi.fn() }, getFighter: vi.fn() };
		const stand = vi.fn() as never;
		const fight = { _history: history, _scene: scene };
		drawWandDuel(fight, { Container: stand, Graphics: stand, Matrix: stand, Texture: stand, smonster: stand } as never);
		expect(history.addFighter({ fighter: { dino: true, gfx: '0BB' } } as never)).toBe(state);
		const played = history.skill({ details: { fx: 'gland' } } as never) as { getSkill(): unknown };
		expect(played.getSkill()).toBe(volley);
		expect(scene.dm.addSprite).not.toHaveBeenCalled();
	});

	it('leaves alone the stand-ins of a fight', () => {
		expect(() => drawWandDuel({}, {})).not.toThrow();
		const history = { addFighter: vi.fn() };
		const { addFighter } = history;
		drawWandDuel({ _history: history, _scene: {} }, {});
		expect(history.addFighter).toBe(addFighter);
	});
});
