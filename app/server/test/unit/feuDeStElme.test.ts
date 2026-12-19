import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { LifeEffect } from '@dinorpg/core/models/fight/transpiler.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';

const CASTER = 101;

/** A lightning Dinoz that knows St. Elmo's Fire, against monsters with no lightning. */
function stElmoFight(seed: string) {
	const caster = {
		id: CASTER,
		userId: 'qa',
		display: 'st00000000000000',
		name: 'caster',
		level: 40,
		life: 400,
		maxLife: 400,
		nbrUpFire: 2,
		nbrUpWood: 2,
		nbrUpWater: 2,
		nbrUpLightning: 30,
		nbrUpAir: 2,
		items: [],
		skills: [{ skillId: Skill.FEU_DE_ST_ELME }],
		status: [],
		catches: []
	};
	const goupi = monsterList[Monster.GOUPIGNON];
	return calculateFightVsMonsters(
		[caster] as never,
		{ id: 'qa', cooker: false } as never,
		PlaceEnum.DINOVILLE,
		[goupi, goupi, goupi, goupi, goupi, goupi],
		seed
	);
}

/** Every HP loss of the environment tick, with who was struck by the lightning at that moment. */
function environmentTicks(steps: FightStep[]) {
	const ticks: { fid: number; struck: boolean }[] = [];
	const struck = new Set<number>();
	let active = false;
	for (const step of steps) {
		if (step.action === 'activateEnvironment' && step.environment === Skill.FEU_DE_ST_ELME) active = true;
		else if (step.action === 'expireEnvironment') active = false;
		else if (step.action === 'addStatus' && step.status === FightStatus.LIGHTNING_STRUCK) struck.add(step.fighter.id);
		else if (step.action === 'removeStatus' && step.status === FightStatus.LIGHTNING_STRUCK)
			struck.delete(step.fighter.id);
		else if (active && step.action === 'looseHp' && step.fx === LifeEffect.Skull)
			ticks.push({ fid: step.fid, struck: struck.has(step.fid) });
	}
	return ticks;
}

describe('Fuego de San Telmo', () => {
	const fights = Array.from({ length: 200 }, (_, i) => stElmoFight(`st-elme-${i}`));
	const used = fights.filter(fight => fight.steps.some(step => step.action === 'activateEnvironment'));
	const ticks = used.flatMap(fight => environmentTicks(fight.steps));

	it('se usa en los combates de prueba', () => {
		expect(used.length).toBeGreaterThan(0);
		expect(ticks.length).toBeGreaterThan(0);
	});

	it('solo hiere a los luchadores alcanzados por el rayo, nunca a quien lo lanzó', () => {
		expect(ticks.filter(tick => tick.fid === CASTER)).toEqual([]);
		expect(ticks.every(tick => tick.struck)).toBe(true);
	});
});
