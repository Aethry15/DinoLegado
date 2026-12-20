/**
 * Belius, in the Extraction Complex (Caushemesh step 40), is fought by the whole group and must be won
 * to go on. It is balanced like the colossi: a group of three level-40 Dinoz without items should win
 * most of the time, but not always, and a single Dinoz should not.
 */
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import { monsterByKey } from '@dinorpg/core/models/monster/monsterKeyMap.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';
import type { DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';

const dinoz = (id: number): DinozToGetFighter => ({
	id,
	userId: 'balance-user',
	name: `Dinoz ${id}`,
	level: 40,
	life: 160,
	maxLife: 160,
	nbrUpFire: 20,
	nbrUpWood: 12,
	nbrUpWater: 4,
	nbrUpLightning: 2,
	nbrUpAir: 2,
	display: '0BBBBBBBBBBB0000',
	items: [],
	status: [],
	catches: [],
	clanEggRank: null,
	skills: [Skill.COLERE, Skill.FORCE, Skill.CHARGE, Skill.CARAPACE, Skill.SOURCE_DE_VIE].map(skillId => ({ skillId }))
});

const FIGHTS = 80;
const winRate = (team: DinozToGetFighter[], tag: string) => {
	let wins = 0;
	for (let n = 0; n < FIGHTS; n++) {
		const fight = calculateFightVsMonsters(
			team,
			{ id: 'balance-user', cooker: false },
			PlaceEnum.CTECNO,
			[{ ...bossList[Boss.BELIUS] }],
			`belius-balance-${tag}-${n}`
		);
		if (fight.outcome === FightOutcome.AttackerWin) wins++;
	}
	return wins / FIGHTS;
};

describe('Caushemesh Belius balance', () => {
	it('three level-40 Dinoz beat Belius most of the time, but not always', () => {
		const rate = winRate([dinoz(1), dinoz(2), dinoz(3)], 'group');
		expect(rate).toBeGreaterThanOrEqual(0.6);
		expect(rate).toBeLessThan(1);
	}, 120_000);

	it('a single level-40 Dinoz does not', () => {
		expect(winRate([dinoz(1)], 'solo')).toBeLessThan(0.2);
	}, 120_000);

	it('in the final fight, with Mandragore and Sofia, the group wins and the player keeps a Dinoz alive', () => {
		let kept = 0;
		for (let n = 0; n < FIGHTS; n++) {
			const fight = calculateFightVsMonsters(
				[dinoz(1), dinoz(2), dinoz(3)],
				{ id: 'balance-user', cooker: false },
				PlaceEnum.CEXTRA,
				[{ ...bossList[Boss.TAURUS_2] }, { ...bossList[Boss.BELIUS_2] }],
				`belius-taurus-balance-${n}`,
				[{ ...monsterByKey.mandra! }, { ...monsterByKey.sofia! }]
			);
			const alive = fight.attackers.filter(attacker => attacker.hpLost < 160).length;
			if (fight.outcome === FightOutcome.AttackerWin && alive > 0) kept++;
		}
		expect(kept / FIGHTS).toBeGreaterThanOrEqual(0.8);
	}, 120_000);
});
