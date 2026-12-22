import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { LifeEffect } from '@dinorpg/core/models/fight/transpiler.js';
import { expect, it } from 'vitest';

import { clanBattleDamage } from '../../src/Clan/Service/clanBattleDamage.js';

const fighters = [
	{ id: 1, attacker: true },
	{ id: 2, attacker: true },
	{ id: 3, attacker: false }
];
const hit = (fighter: number, target: number, damage: number | null, attacker = false) =>
	({ action: 'hit', fighter: { id: fighter }, target: { id: target, attacker }, damage }) as unknown as FightStep;
const lose = (fid: number, hp: number, by?: number): FightStep => ({
	action: 'looseHp',
	fid,
	hp,
	fx: LifeEffect.Poison,
	by
});

it('adds the blows and the poison of each fighter against the other side', () => {
	const dealt = clanBattleDamage(
		[hit(1, 3, 10), lose(3, 4, 1), hit(3, 2, 7, true), hit(1, 3, null), hit(2, 3, 5), lose(1, 9)],
		fighters
	);
	expect([...dealt]).toEqual([
		[1, 14],
		[3, 7],
		[2, 5]
	]);
});

it('leaves out what a fighter does to itself or to its own side', () => {
	expect(clanBattleDamage([hit(1, 2, 30, true), lose(1, 5, 1)], fighters).size).toBe(0);
});

it('counts the blows on reinforcements that joined during the fight', () => {
	expect(clanBattleDamage([hit(1, 99, 6, false), hit(1, 98, 6, true)], fighters).get(1)).toBe(6);
});
