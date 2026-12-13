import { MapZone } from '../../enums/MapZone.js';
import { Boss } from '../../monster/bossList.js';
import { CAUSH_SCENARIO_KEY, CaushProgression } from './caushScenario.js';

/**
 * Los tres Colosos de Caushemesh (pasos 28 a 30). En el original no son diálogo sino código del
 * combate: Motion Twin, DinoRPG/src/fight/Scenario.hx (WebGamesArchives 8b8e2f20).
 *
 *   var enableColosse = pcaush >= 28 && pcaush <= 30 && (App.user.isAdmin ? true : Std.random(8) == 0);
 *   zone 1 (tchaud) -> arcadu, zone 5 (magnet) -> behemu, zone 9 (caush) -> serpe
 *
 * Con la búsqueda en esos pasos, uno de cada ocho combates en la zona de un Coloso es contra él
 * (siempre, si la cuenta es de administración). Hay que vencer tres veces a cada uno: las dos
 * primeras huye y la tercera cae. Cada Coloso eliminado sube un paso la búsqueda (28 → 31).
 */
export type CaushColossusKey = 'arcadu' | 'behemu' | 'serpe';

export type CaushColossus = {
	key: CaushColossusKey;
	boss: Boss;
	zone: MapZone;
};

export const CAUSH_COLOSSI: readonly CaushColossus[] = [
	{ key: 'arcadu', boss: Boss.DWARF_ARCHELION, zone: MapZone.GTOUTCHAUD },
	{ key: 'behemu', boss: Boss.BEHEMOTIN, zone: MapZone.STEPPE },
	{ key: 'serpe', boss: Boss.SERPETHER, zone: MapZone.CAUSHEMESH }
];

/** Std.random(8) == 0 */
export const CAUSH_COLOSSUS_ODDS = 8;
/** `if( p == 3 )`: a la tercera victoria el Coloso queda eliminado. */
export const CAUSH_COLOSSUS_VICTORIES = 3;

export function isCaushColossusHunt(progression: number): boolean {
	return progression >= CaushProgression.HUNT_COLOSSI && progression < CaushProgression.COLOSSI_DEFEATED;
}

export function getCaushColossusByZone(zone: MapZone | undefined): CaushColossus | null {
	return CAUSH_COLOSSI.find(colossus => colossus.zone === zone) ?? null;
}

/**
 * Coloso del lugar donde se combate. Los lugares de la ciudad de Caushemesh no llevan su zona en
 * `map` (usan MapZone.ALL): se reconocen por pertenecer a la función `caush`.
 */
export function getCaushColossusByPlace(place: { map: MapZone; activeKey?: string } | undefined): CaushColossus | null {
	if (!place) return null;
	const inCaushemesh = place.map === MapZone.ALL && place.activeKey === CAUSH_SCENARIO_KEY;
	return getCaushColossusByZone(inCaushemesh ? MapZone.CAUSHEMESH : place.map);
}

/**
 * Las victorias se guardan como etiquetas de la cuenta (`uvar` del original): caush_serpe_1..3.
 * No hace falta ninguna tabla nueva.
 */
export function caushColossusTag(key: CaushColossusKey, victory: number): string {
	return `caush_${key}_${victory}`;
}

export function countCaushColossusVictories(tags: Iterable<string>, key: CaushColossusKey): number {
	const owned = new Set(tags);
	let victories = 0;
	while (victories < CAUSH_COLOSSUS_VICTORIES && owned.has(caushColossusTag(key, victories + 1))) {
		victories++;
	}
	return victories;
}

/** Textos del combate: `scenarios.caush.colossus.<coloso>.<fled|eradicated>`. */
export function caushColossusText(key: CaushColossusKey, eradicated: boolean): string {
	return `scenarios.caush.colossus.${key}.${eradicated ? 'eradicated' : 'fled'}`;
}
