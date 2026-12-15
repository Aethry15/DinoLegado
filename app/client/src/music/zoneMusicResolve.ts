import { placeList } from '../constants/place.js';
import { type ThemeId, ZONE_THEME } from './zoneMusicThemes.js';

/** Pages that show a fight: the zone's loop speeds up there. */
const FIGHT_ROUTES = new Set(['FightPage', 'FightReceiptPage', 'ShareFight', 'DevourerShareFight']);

export const isFightRoute = (routeName: unknown) => typeof routeName === 'string' && FIGHT_ROUTES.has(routeName);

/**
 * Loop for what the player is looking at: the dungeon loop inside a dungeon, otherwise the
 * zone of the place where the shown Dinoz stands. Undefined keeps the loop already playing
 * (a fight keeps the zone's loop and only makes it faster).
 */
export function resolveZoneTheme(routeName: unknown, placeId: number | undefined): ThemeId | undefined {
	if (routeName === 'DungeonPage') return 'dungeon';
	if (isFightRoute(routeName) || placeId === undefined) return undefined;
	const zone = placeList.find(place => place.placeId === placeId)?.map;
	return zone ? ZONE_THEME[zone] : undefined;
}

/**
 * What to play: the last zone's loop, faster during a fight. A fight seen before any zone
 * (a shared fight opened from a link) plays the fight loop of its own.
 */
export function musicToPlay(
	zoneTheme: ThemeId | undefined,
	fight: boolean
): { theme: ThemeId; fight: boolean } | undefined {
	if (zoneTheme) return { theme: zoneTheme, fight };
	return fight ? { theme: 'fight', fight: false } : undefined;
}
