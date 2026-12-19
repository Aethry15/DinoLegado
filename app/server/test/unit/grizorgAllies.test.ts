import { nimba2GrizorgFinalDialog, nimba2GrizorgHurtDialog } from '@dinorpg/core/models/dialogs/data/nimba2.dialog.js';
import { monsterByKey } from '@dinorpg/core/models/monster/monsterKeyMap.js';
import { expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';

it.each([1, 2, 3])('Grizorg escorts attack alongside a team of %i Dinoz', size => {
	const user = { id: 'qa', cooker: false };
	const team = Array.from({ length: size }, (_, j) => ({
		id: 8 + j,
		userId: 'qa',
		display: 'st00000000000000',
		name: 'DinoQA' + j,
		level: 50,
		life: 250,
		maxLife: 250,
		nbrUpFire: 10,
		nbrUpWood: 10,
		nbrUpWater: 10,
		nbrUpLightning: 10,
		nbrUpAir: 10,
		items: [],
		skills: [],
		status: [],
		catches: []
	}));
	for (const [dialog, phase, boss, friends] of [
		[nimba2GrizorgFinalDialog, 'fight', 'grizor', []],
		[nimba2GrizorgFinalDialog, 'combat', 'grizo2', ['mandra']],
		[nimba2GrizorgHurtDialog, 'fight', 'grizo3', ['mandra', 'lucet']]
	] as const) {
		const group = dialog.phases[phase].special?.[0];
		expect(group).toEqual({ type: 'fightGroup', monsters: [boss], friends });
		if (!friends.length) continue;
		const r = calculateFightVsMonsters(
			team,
			user,
			dialog.place,
			[monsterByKey[boss]],
			'gzQA0',
			friends.map(k => monsterByKey[k])
		);
		expect(r.steps.some(s => 'status' in s && s.status === 'overtime_poison')).toBe(false);
		for (const name of friends) {
			expect(
				r.steps.some(s => s.action === 'hit' && s.fighter.attacker && s.fighter.name === name && s.damage > 0)
			).toBe(true);
		}
		expect(r.steps.some(s => s.action === 'hit' && s.fighter.id > 0)).toBe(true);
		expect(monsterByKey.mandra.noMove).toBe(true);
	}
});
