/**
 * A member counts as connected while an open game tab keeps talking to the server.
 * The client polls notifications every minute, so five minutes leaves room for
 * background tabs whose timers the browser slows down.
 */
export const CLAN_MEMBER_ONLINE_WINDOW_MS = 5 * 60 * 1000;

/** Earliest session activity that still counts as connected at `now`. */
export function clanMemberOnlineSince(now: Date): Date {
	return new Date(now.getTime() - CLAN_MEMBER_ONLINE_WINDOW_MS);
}
