/**
 * A member counts as connected while a game tab on their screen keeps talking to the server.
 * The client asks for its counters every minute, but not from a hidden tab: five minutes
 * after hiding the game, the member no longer counts as connected.
 */
export const CLAN_MEMBER_ONLINE_WINDOW_MS = 5 * 60 * 1000;

/** Earliest session activity that still counts as connected at `now`. */
export function clanMemberOnlineSince(now: Date): Date {
	return new Date(now.getTime() - CLAN_MEMBER_ONLINE_WINDOW_MS);
}
