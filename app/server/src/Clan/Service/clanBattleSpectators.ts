/** The page asks for the board every 10 seconds: whoever misses two requests in a row has left. */
const SPECTATOR_TIMEOUT_MS = 25_000;

/** Who asked for each battle's board, and when for the last time. */
const seen = new Map<number, Map<string, number>>();

/**
 * Tells how many spectators have the battle on screen right now: only people from outside the two clans
 * fighting it. The members of those clans see the count without being part of it.
 */
export function watchClanBattle(battleId: number, viewerId: string, isMember: boolean, now = Date.now()): number {
	const viewers = seen.get(battleId) ?? new Map<string, number>();
	seen.set(battleId, viewers);
	if (isMember) viewers.delete(viewerId);
	else viewers.set(viewerId, now);
	for (const [id, at] of viewers) {
		if (now - at > SPECTATOR_TIMEOUT_MS) viewers.delete(id);
	}
	return viewers.size;
}

/** Once the battle is over, nobody is counted any more. */
export function closeClanBattleSpectators(battleId: number): void {
	seen.delete(battleId);
}
