import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';
import type { DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';

type Step = { action: string; fid?: number; hp?: number; fx?: number; fighter?: { id: number }; status?: string };

const quetzu: DinozToGetFighter = {
	id: 1,
	userId: 'u',
	name: 'Quetzu',
	level: 50,
	life: 300,
	maxLife: 300,
	nbrUpFire: 10,
	nbrUpWood: 2,
	nbrUpWater: 2,
	nbrUpLightning: 2,
	nbrUpAir: 2,
	display: 'st00000000000000',
	items: [],
	skills: [{ skillId: Skill.GRIFFES_INFERNALES }],
	status: [],
	catches: []
};

/**
 * Garras Infernales: cada enemigo que queda con llamas negras debe perder vida en cada turno, también los
 * que no tienen Fuego. Antes la quemadura usaba el Fuego del quemado y a esos les quitaba 0.
 */
describe('Garras Infernales', () => {
	it.each(['a1', 'b2', 'c3'])('quema por turno a todos los enemigos que alcanza (semilla %s)', seed => {
		const result = calculateFightVsMonsters(
			[quetzu],
			{ id: 'u', cooker: false },
			PlaceEnum.PORT_MONSTRUEUX,
			[Monster.WOLF, Monster.WOLF, Monster.GOUPIGNON].map(id => ({ ...monsterList[id], hp: 400 })),
			seed,
			undefined,
			{ timeout: 1000 }
		);
		const steps = result.steps as unknown as Step[];

		const burned = new Set<number>();
		const burnTicks = new Map<number, number[]>();
		for (const step of steps) {
			if (step.action === 'addStatus' && step.status === 'burned' && step.fighter) burned.add(step.fighter.id);
			// Pérdidas de vida por fuego de los monstruos (no los golpes del Quetzu, que son pasos 'hit').
			if (step.action === 'looseHp' && step.fid !== undefined && step.fid < 0 && burned.has(step.fid)) {
				burnTicks.set(step.fid, [...(burnTicks.get(step.fid) ?? []), step.hp ?? 0]);
			}
		}

		expect(burned.size).toBeGreaterThanOrEqual(2);
		for (const id of burned) {
			const ticks = burnTicks.get(id) ?? [];
			expect(ticks.length, `monstruo ${id} sin turnos de quemadura`).toBeGreaterThan(0);
			expect(Math.min(...ticks), `monstruo ${id} quemado sin perder vida`).toBeGreaterThan(0);
		}
	});
});
