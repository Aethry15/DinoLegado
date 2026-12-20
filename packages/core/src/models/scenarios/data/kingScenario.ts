import { defineScenario } from '../scenario.js';

/**
 * Búsqueda del Rey de Dinovilla (escenario `king`, «Les missions du Roi»).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/roi.xml (WebGamesArchives 8b8e2f20).
 * El mapa ya usaba `scenario(king,1+)` (Puesto de Guardia) y `scenario(king,6+)` (Castillo).
 */
export const KING_SCENARIO_KEY = 'king';

/** Valores exactos que fija el original (`scenario="king:N"`). */
export const KING_SCENARIO_STEPS = {
	NOT_STARTED: 0,
	INVITED: 1,
	LICHEN_SEEN: 2,
	BLUE_POTION: 3,
	VENERABLE_BEATEN: 4,
	RED_POTION: 5,
	CASTLE_OPEN: 6
} as const;

export const kingScenario = defineScenario({
	key: KING_SCENARIO_KEY,
	sid: 15,
	nameKey: 'scenarios.king.name',
	maxProgression: KING_SCENARIO_STEPS.CASTLE_OPEN
});
