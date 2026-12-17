import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import { expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';

it.each([1, 2, 3])('keeps %i Dinoz out of the Morg ambush even on lethal meteor rolls', size => {
	const user = { id: 'qa', cooker: false };
	const team = Array.from({ length: size }, (_, j) => ({
		id: 101 + j,
		userId: 'qa',
		display: 'st00000000000000',
		name: 'pr71qa' + j,
		level: 30,
		life: 54,
		maxLife: 100,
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
	const r = calculateFightVsMonsters(
		team,
		user,
		PlaceEnum.REPAIRE_DU_VENERABLE,
		[bossList[Boss.MORG]],
		'pr71-47',
		[bossList[Boss.VENERABLE_3]],
		{ scriptedEncounter: 'nimbao_morg_ambush' }
	);
	expect(r.outcome).toBe(FightOutcome.DefenderWin);
	expect(r.attackers).toHaveLength(size);
	expect(r.attackers.every(a => a.hpLost === 0 && a.goldLost === 0)).toBe(true);
	expect(r.steps.filter(s => s.action === 'death')).toEqual([
		expect.objectContaining({ fighter: expect.objectContaining({ name: 'vener3' }) })
	]);
	expect(JSON.stringify(r.steps)).not.toContain('pr71qa');
});
