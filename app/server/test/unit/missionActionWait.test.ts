import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { brocMissions } from '@dinorpg/core/models/missions/data/broc.missions.js';
import { pendingMissionActionWaitUntil } from '@dinorpg/core/models/missions/missionActionWait.js';
import { describe, expect, it } from 'vitest';

import { resolveCurrentMission } from '../../src/Mission/Service/missionCurrent.service.js';
import { getCurrentMission } from '../../src/utils/dinoz/dinozFiche.mapper.js';

const HOUR = 3600 * 1000;
const bchaud = brocMissions.find(m => m.key === 'bchaud')!;
// Paso 2 de «Invento caliente»: «¡Aquí están!», justo después de «A la búsqueda de materiales» (1 h).
const FOUND = 2;

const mission = (updatedAt: Date, progression = FOUND) => ({
	id: 1,
	missionKey: 'bchaud',
	progression,
	tracking: 0,
	isCompleted: false,
	updatedAt
});

describe('esperas de las acciones de misión (MT <action wait>)', () => {
	it('las acciones con espera de Broc conservan su duración original', () => {
		const waits = brocMissions.flatMap(m =>
			m.goals.flatMap(goal =>
				goal.type === 'ACTION' && goal.waitSeconds ? [`${m.key}:${goal.actionKey}:${goal.waitSeconds}`] : []
			)
		);
		expect(waits).toEqual([
			'bchaud:broc_bchaud_search:3600',
			'trapkg:broc_trapkg_wait:7200',
			'airpur:broc_airpur_wait1:3600',
			'airpur:broc_airpur_wait2:3600',
			'airpur:broc_airpur_give:3600'
		]);
	});

	it('calcula el final de la espera desde que avanzó la misión', () => {
		const start = Date.UTC(2026, 11, 19, 10);
		expect(pendingMissionActionWaitUntil(bchaud.goals, FOUND, start, start + 10 * 60 * 1000)).toBe(start + HOUR);
		expect(pendingMissionActionWaitUntil(bchaud.goals, FOUND, start, start + HOUR)).toBeNull();
		// El paso anterior no tiene espera.
		expect(pendingMissionActionWaitUntil(bchaud.goals, FOUND + 1, start, start + 60 * 1000)).toBeNull();
		expect(pendingMissionActionWaitUntil(bchaud.goals, 0, start, start)).toBeNull();
	});

	it('mientras dura la espera el Dino solo espera, sin cambiar el paso guardado', () => {
		const recent = mission(new Date(Date.now() - 5 * 60 * 1000));
		expect(resolveCurrentMission([recent], PlaceEnum.UNIVERSITE)?.currentGoal).toEqual({
			type: 'WAIT',
			duration: 3600
		});
		const fiche = getCurrentMission({ placeId: PlaceEnum.UNIVERSITE, missions: [recent] });
		expect(fiche?.currentGoal).toEqual({ type: 'WAIT', duration: 3600 });
		expect(fiche?.progression).toBe(FOUND);
		expect(fiche?.waitUntilMs).toBe(recent.updatedAt.getTime() + HOUR);
	});

	it('al acabar la espera vuelve el objetivo real', () => {
		const old = mission(new Date(Date.now() - 2 * HOUR));
		expect(resolveCurrentMission([old], PlaceEnum.UNIVERSITE)?.currentGoal).toMatchObject({
			type: 'ACTION',
			actionKey: 'broc_bchaud_found'
		});
		const fiche = getCurrentMission({ placeId: PlaceEnum.UNIVERSITE, missions: [old] });
		expect(fiche?.currentGoal).toMatchObject({ type: 'ACTION', actionKey: 'broc_bchaud_found' });
		expect(fiche?.waitUntilMs).toBeUndefined();
	});

	it('sin fecha de avance (datos parciales) no inventa una espera', () => {
		const { updatedAt: _, ...withoutDate } = mission(new Date());
		expect(resolveCurrentMission([withoutDate], PlaceEnum.UNIVERSITE)?.currentGoal).toMatchObject({ type: 'ACTION' });
	});
});
