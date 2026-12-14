import { MapZone } from '../enums/MapZone.js';

/** Volcán con la Torre de Karinbao dibujada (misma medida que zone_tchaud). */
export const GTOUTCHAUD_TOWER_MAP = 'zone_tchaud2';

/**
 * Imagen del mapa de una zona según lo que construyó el clan del jugador.
 * El Gran Todo-Quema muestra la torre solo cuando el clan terminó la acción «tour».
 */
export function getZoneMapImage(map: MapZone, completedClanActionKeys: readonly string[]): string {
	if (map === MapZone.GTOUTCHAUD && completedClanActionKeys.includes('tour')) return GTOUTCHAUD_TOWER_MAP;
	return map;
}
