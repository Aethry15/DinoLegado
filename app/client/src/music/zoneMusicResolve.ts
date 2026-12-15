import { placeList } from '../constants/place.js';
import { type ThemeId, ZONE_THEME } from './zoneMusicThemes.js';

/** Pages that show a fight: they play the fight loop wherever the Dinoz is. */
const FIGHT_ROUTES = new Set(['FightPage', 'FightReceiptPage', 'ShareFight', 'DevourerShareFight']);

/**
 * Loop for what the player is looking at: the fight loop during a fight, the dungeon loop
 * inside a dungeon, otherwise the zone of the place where the shown Dinoz stands.
 * Undefined keeps the loop already playing.
 */
export function resolveZoneTheme(routeName: unknown, placeId: number | undefined): ThemeId | undefined {
	if (typeof routeName === 'string' && FIGHT_ROUTES.has(routeName)) return 'fight';
	if (routeName === 'DungeonPage') return 'dungeon';
	if (placeId === undefined) return undefined;
	const zone = placeList.find(place => place.placeId === placeId)?.map;
	return zone ? ZONE_THEME[zone] : undefined;
}
