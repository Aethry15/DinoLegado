import { defineScenario } from '../scenario.js';

/**
 * Búsqueda del Mahamuti: «Al Zeimuera, la búsqueda de la memoria» (escenario `alzaim`).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/alzaimeur.xml (WebGamesArchives 8b8e2f20).
 * Es de cuenta (como todos los escenarios) y se completa una sola vez: el paso 19 es el final.
 */
export const ALZAIM_SCENARIO_KEY = 'alzaim';

/** Valores exactos que fija el original (`scenario="alzaim:N"`). */
export const ALZAIM_SCENARIO_STEPS = {
	NOT_STARTED: 0,
	/** Papy José pide buscar algo en las Estepas Magnéticas: excavar en los Pilares de Magnetita. */
	DIG_PHOTO: 1,
	PHOTO_FOUND: 2,
	TIRED_MAN: 3,
	WINE: 4,
	WINE_TO_FALLS: 5,
	MERGUEZ: 6,
	MERGUEZ_TO_FALLS: 7,
	FISH: 8,
	/** Excavar en Fosalava para sacar sal de lava. */
	DIG_SALT: 9,
	SALT_TO_SWAMP: 10,
	PROFESSOR: 11,
	ARCHIVES: 12,
	/** Papy José revisa los periódicos: 2 horas reales (`swait(alzaim,2)`). */
	ARCHIVES_WAIT: 13,
	SKULLY: 14,
	TORN_PHOTO: 15,
	PHOTO_TO_PAPY: 16,
	FIGHT: 17,
	REWARD: 18,
	DONE: 19
} as const;

/** Horas que tarda Papy José en revisar los periódicos viejos (paso 13). */
export const ALZAIM_ARCHIVES_WAIT_HOURS = 2;

/** Tickets Taque que da Papy José al final (`give="tictac:6"`). */
export const ALZAIM_TICTAC_REWARD = 6;

export const alzaimScenario = defineScenario({
	key: ALZAIM_SCENARIO_KEY,
	sid: 16,
	nameKey: 'scenarios.alzaim.name',
	maxProgression: ALZAIM_SCENARIO_STEPS.DONE
});
