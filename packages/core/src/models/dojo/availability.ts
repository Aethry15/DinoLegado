import { DINOZ_STATE, type DinozState } from '../dinoz/dinozState.js';

export const dojoUnavailableStates: DinozState[] = [
	DINOZ_STATE.frozen,
	DINOZ_STATE.sacrificed,
	DINOZ_STATE.selling,
	DINOZ_STATE.unfreezing
];

export function isDojoActive(state: DinozState | null): boolean {
	return state === null || !dojoUnavailableStates.includes(state);
}
