import { defineScenario } from '../scenario.js';

/**
 * Las invocaciones (escenario `invoc`, por cuenta).
 * Motion Twin: DinoRPG/xml/<idioma>/invoc.xml y scenarios.xml (WebGamesArchives).
 */
export const INVOC_SCENARIO_KEY = 'invoc';

export const InvocProgression = {
	/** Hay que hablar con el Maestro Zenit en Forcebrut. */
	START: 0,
	/** El Maestro Zenit habló del «despertar»: los NPC de cada raza ya pueden enseñar Invocador. */
	AWAKENING: 1
} as const;

export const invocScenario = defineScenario({
	key: INVOC_SCENARIO_KEY,
	sid: 14,
	nameKey: 'scenarios.invoc.name',
	maxProgression: InvocProgression.AWAKENING
});
