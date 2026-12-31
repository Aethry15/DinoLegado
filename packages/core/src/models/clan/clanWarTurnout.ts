/**
 * What the clan war pays for playing, whatever the strength of the players: the mana of the members who
 * take part each day, the help between allied clans and the prizes at the end.
 */

// --- Turnout --------------------------------------------------------------------------------------

/** Mana a clan makes on a day when all its active members take part. */
export const CLAN_WAR_TURNOUT_MANA = 150;
/** Smaller clans count as having this many, so that a lone player does not earn it all. */
export const CLAN_WAR_TURNOUT_MIN_MEMBERS = 5;

/** Part of a clan that took part in a day, from 0 to 1. */
export const clanWarTurnout = (players: number, activeMembers: number): number =>
	Math.min(1, players / Math.max(CLAN_WAR_TURNOUT_MIN_MEMBERS, activeMembers));

// --- Allies ---------------------------------------------------------------------------------------

/** Agreed upon during the truce, and for the whole season. Allies may still declare war on each other. */
export const CLAN_WAR_MAX_ALLIES = 2;
/** What the cauldron two allies share gives each of them on a day when everybody in both takes part. */
export const CLAN_WAR_CAULDRON_MANA = 25;
/** Life points a player gives back to an ally's wall, once a day and whatever the level of the Dinoz. */
export const CLAN_WAR_ALLY_REPAIR = 3;
/** The most an ally's wall gets back in a day from one clan. */
export const CLAN_WAR_ALLY_REPAIR_MAX = 30;

export const clanWarCauldronMana = (turnout: number, allyTurnout: number): number =>
	(CLAN_WAR_CAULDRON_MANA * (turnout + allyTurnout)) / 2;

export type ClanWarAllianceBlock = 'phase' | 'sameClan' | 'allied' | 'full' | 'rivalFull';

/** Why two clans cannot become allies now, or null when they can. */
export function clanWarAllianceBlock(
	own: { clanId: number; allies: readonly number[] },
	other: { clanId: number; allies: readonly number[] },
	truce: boolean
): ClanWarAllianceBlock | null {
	if (!truce) return 'phase';
	if (own.clanId === other.clanId) return 'sameClan';
	if (own.allies.includes(other.clanId)) return 'allied';
	if (own.allies.length >= CLAN_WAR_MAX_ALLIES) return 'full';
	return other.allies.length >= CLAN_WAR_MAX_ALLIES ? 'rivalFull' : null;
}

// --- Prizes ---------------------------------------------------------------------------------------

/** Days a player must have taken part in to get the prize of the clan. */
export const CLAN_WAR_PRIZE_DAYS = 7;

export interface ClanWarPrize {
	gold: number;
	goldenNapodinos: number;
	treasureTickets: number;
}

/** Prize of each player, by the final rank of the clan. The last row is for all the others. */
const PRIZES: readonly (ClanWarPrize & { upTo: number })[] = [
	{ upTo: 1, gold: 650_000, goldenNapodinos: 3, treasureTickets: 325 },
	{ upTo: 5, gold: 550_000, goldenNapodinos: 2, treasureTickets: 275 },
	{ upTo: 10, gold: 500_000, goldenNapodinos: 1, treasureTickets: 250 },
	{ upTo: 20, gold: 450_000, goldenNapodinos: 1, treasureTickets: 225 },
	{ upTo: Infinity, gold: 400_000, goldenNapodinos: 1, treasureTickets: 200 }
];

export function clanWarPrize(rank: number): ClanWarPrize {
	const { gold, goldenNapodinos, treasureTickets } = PRIZES.find(({ upTo }) => rank <= upTo)!;
	return { gold, goldenNapodinos, treasureTickets };
}
