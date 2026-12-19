import type { MissionGoal, MissionWaitGoal } from './missionGoal.js';

/**
 * MT `<action wait="N">`: tras hacer la acción, el Dino queda ocupado N horas antes del objetivo
 * siguiente. El objetivo ACTION lo guarda en `waitSeconds`; la espera empieza cuando la misión avanza
 * (su `updatedAt`), sin añadir pasos, así que no cambia la numeración de las partidas en curso.
 *
 * Devuelve el instante (ms) en que acaba la espera, o null si no hay espera pendiente.
 */
export function pendingMissionActionWaitUntil(
	goals: readonly MissionGoal[],
	progression: number,
	updatedAt: Date | number | null | undefined,
	nowMs: number = Date.now()
): number | null {
	if (progression <= 0 || updatedAt == null) return null;
	const previous = goals[progression - 1];
	if (!previous || previous.type !== 'ACTION' || !previous.waitSeconds || previous.waitSeconds <= 0) return null;
	const waitUntilMs = (typeof updatedAt === 'number' ? updatedAt : updatedAt.getTime()) + previous.waitSeconds * 1000;
	return nowMs < waitUntilMs ? waitUntilMs : null;
}

/** Objetivo de espera que se muestra mientras dura la espera de una acción. */
export function missionActionWaitGoal(goals: readonly MissionGoal[], progression: number): MissionWaitGoal | null {
	const previous = goals[progression - 1];
	if (!previous || previous.type !== 'ACTION' || !previous.waitSeconds) return null;
	return { type: 'WAIT', duration: previous.waitSeconds };
}
