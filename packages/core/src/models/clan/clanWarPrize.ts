/** What the clan war gives its players at the end, whatever their strength: it is enough to have taken part. */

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
