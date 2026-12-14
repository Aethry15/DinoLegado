import { MapZone } from '../enums/MapZone.js';
import { MonsterFiche } from './monsterFiche.js';

/**
 * Zones whose wild monsters are listed place by place instead of by zone, as in the original
 * `monsters.xml` (`places="iroche:ipont:..."` and no `zones`). Elsewhere `places` only narrows a zone.
 */
const PLACE_BOUND_ZONES: ReadonlySet<MapZone> = new Set([MapZone.NIMBAO]);

/**
 * Whether a monster lives in the wild at this place: what a Dinoz may meet when it moves there.
 * Every place of Nimbao a Dinoz can stand on has at least one (see the unit tests).
 */
export function monsterLivesAt(
	monster: Pick<MonsterFiche, 'zones' | 'places'>,
	place: { placeId: number; map: MapZone }
): boolean {
	if (monster.places && !monster.places.includes(place.placeId)) return false;
	if (monster.zones.includes(place.map)) return true;
	return PLACE_BOUND_ZONES.has(place.map) && Boolean(monster.places?.length);
}
