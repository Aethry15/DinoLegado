import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { GameEvent } from '@dinorpg/core/models/game/gameEvents.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { getActiveGameEvents } from '../../GameEvent/Service/gameEvent.service.js';

/** The Piglous only live on the starting map, and the hunt ranks whoever defeats the most of them. */
export const CHRISTMAS_FIGHT_ZONE = MapZone.DINOLAND;
export const CHRISTMAS_FIGHT_WAIT_MS = 2_000;

interface LastFight {
	at: number;
	operationId?: string;
}

/** Lets an account start one fight every `waitMs`, whichever of its groups fights. */
export function createFightPace(waitMs: number, now: () => number = () => Date.now()) {
	const lastFights = new Map<string, LastFight>();

	return async function run<T>(userId: string, operationId: string | undefined, fight: () => Promise<T>): Promise<T> {
		const at = now();
		for (const [id, last] of lastFights) {
			if (at - last.at >= waitMs) lastFights.delete(id);
		}
		const previous = lastFights.get(userId);
		if (previous) {
			// The same request sent again gets the fight it already had, not a new one.
			if (operationId !== undefined && previous.operationId === operationId) return fight();
			throw new ExpectedError('fightTooSoon', { statusCode: 429, params: { ms: previous.at + waitMs - at } });
		}
		const current: LastFight = { at, operationId };
		lastFights.set(userId, current);
		try {
			return await fight();
		} catch (error) {
			// No fight took place (no action left, dead Dinoz...): nothing to wait for.
			if (lastFights.get(userId) === current) lastFights.delete(userId);
			throw error;
		}
	};
}

const pace = createFightPace(CHRISTMAS_FIGHT_WAIT_MS);

const isChristmasHuntOn = (date?: Date) => getActiveGameEvents(date).some(({ event }) => event === GameEvent.CHRISTMAS);

const isHuntPlace = (placeId: number | null | undefined) =>
	Object.values(placeListv2).some(place => place.placeId === placeId && place.map === CHRISTMAS_FIGHT_ZONE);

/** Spaces out the fights of an account where the Piglous live, only while the Christmas hunt lasts. */
export async function atChristmasPace<T>(
	userId: string,
	readPlace: () => number | null | undefined | Promise<number | null | undefined>,
	operationId: string | undefined,
	fight: () => Promise<T>
): Promise<T> {
	if (!isChristmasHuntOn() || !isHuntPlace(await readPlace())) return fight();
	return pace(userId, operationId, fight);
}
