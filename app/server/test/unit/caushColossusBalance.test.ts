import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';
import type { DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';

// A group of three level-40 Dinoz, without items: the group the Caushemesh colossi are balanced for.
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

describe('Caushemesh colossi balance', () => {
	it.each([Boss.SERPETHER, Boss.BEHEMOTIN, Boss.DWARF_ARCHELION])(
		'three level-40 Dinoz beat %s most of the time, but not always',
		boss => {
			let wins = 0;
			for (let n = 0; n < FIGHTS; n++) {
				const fight = calculateFightVsMonsters(
					[dinoz(1), dinoz(2), dinoz(3)],
					{ id: 'balance-user', cooker: false },
					PlaceEnum.CTECNO,
					[{ ...bossList[boss] }],
					`colossus-balance-${boss}-${n}`
				);
				if (fight.outcome === FightOutcome.AttackerWin) wins++;
			}
			expect(wins / FIGHTS).toBeGreaterThanOrEqual(0.6);
			expect(wins / FIGHTS).toBeLessThan(1);
		},
		120_000
	);
});
