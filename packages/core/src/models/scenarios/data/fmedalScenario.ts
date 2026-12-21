import { defineScenario } from '../scenario.js';

/**
 * El medallón de tres ojos: el camino al Templo Celeste (escenario `fmedal`).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/medalquest.xml y rhubarbe.xml (WebGamesArchives 8b8e2f20).
 * Es de cuenta, como todos los escenarios. Desde el paso 15 cada Dino hace la iniciación de
 * Rhubarbapapa (misiones `rhubar`) y rompe su segundo límite (`lvlup2`, nivel 60 → 70).
 */
export const FMEDAL_SCENARIO_KEY = 'fmedal';

/** Valores exactos que fija el original (`scenario="fmedal:N"`). */
export const FMEDAL_SCENARIO_STEPS = {
	NOT_STARTED: 0,
	/** Pistache quiere un relato: el Profesor Eugenio, en la Universidad. */
	LIBRARY: 1,
	/** El Sabio Menthos, primero en el Palacio y después en el Observatorio. */
	MENTHOS: 2,
	/** Menthos traduce el libro: 1 hora real (`swait(fmedal,1)`). */
	TRANSLATION: 3,
	PROFESSOR: 4,
	BAO_BOB: 5,
	COCKTAIL: 6,
	SURVIVED: 7,
	/** Excavar los 7 fragmentos y llevarlos a las Fraguas. */
	FRAGMENTS: 8,
	PAYMENT: 9,
	/** La herrera suelda el medallón: 3 horas reales (`swait(fmedal,3)`). */
	FORGING: 10,
	RITUAL: 11,
	WINE: 12,
	/** El portal está abierto: Broc puede volar al Templo Celeste. */
	PORTAL: 13,
	TEMPLE: 14,
	INITIATION: 15
} as const;

/** Horas que tarda Menthos en traducir el libro (paso 3). */
export const FMEDAL_TRANSLATION_WAIT_HOURS = 1;
/** Horas que tarda la herrera en soldar el medallón (paso 10). */
export const FMEDAL_FORGE_WAIT_HOURS = 3;
/** Precio de la soldadura (`usegold="10000"`). */
export const FMEDAL_FORGE_COST = 10000;

/**
 * Botella de vino para el ritual. El original usa un efecto oculto del Dino (`wine`); aquí es una
 * marca de la cuenta, así que la puede verter cualquiera de sus Dinos.
 */
export const FMEDAL_WINE_TAG = 'fmedal_wine';

export const fmedalScenario = defineScenario({
	key: FMEDAL_SCENARIO_KEY,
	sid: 17,
	nameKey: 'scenarios.fmedal.name',
	maxProgression: FMEDAL_SCENARIO_STEPS.INITIATION
});
