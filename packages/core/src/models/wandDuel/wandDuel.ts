import { Item } from '../items/itemList.js';

/**
 * «El duelo de las varitas»: two days in which bands of Korgons Vengadores show up anywhere on the map. The Elemental
 * Master gives each account a wand of one element, for all its Dinoz, which makes them hit twice as hard in ordinary
 * fights. The Korgons are easy to beat, but every one that falls wears down the magic shield of them all: one for the
 * whole server, in five parts, one per element.
 */
export const WANDS = ['fire', 'water', 'lightning', 'wood', 'air'] as const;
export type Wand = (typeof WANDS)[number];
export const isWand = (name: unknown): name is Wand => WANDS.includes(name as Wand);

/** When it starts, unless the server says otherwise in WAND_DUEL_START_AT: midnight of Saturday, January 9, in Peru. */
export const WAND_DUEL_START_AT = '2027-01-09T05:00:00Z';
export const WAND_DUEL_DURATION_MS = 48 * 60 * 60 * 1000;
/** Its teaser comes out this long before it starts: on January 4. */
export const WAND_DUEL_TEASER_MS = 5 * 24 * 60 * 60 * 1000;
/**
 * Life of each of the five parts of the shield: how many Korgons with its mask have to fall. It goes by how much the
 * server fought during the week before: at that pace, if three out of four fights are of players with a wand, it takes
 * about a day and a half to bring it down. The server may also fix it in WAND_DUEL_SHIELD.
 */
export const wandDuelPartHp = (weeklyFights: number) => Math.max(50, Math.round(weeklyFights * 0.035));
/** Chance of an ordinary fight of an account with a wand being with a band. */
export const WAND_DUEL_BAND_CHANCE = 0.25;
/** They are many: there are never fewer in a band. */
export const WAND_DUEL_BAND_SIZE = 3;
/**
 * Damage of a wand on the ordinary monsters, and on the Korgons who wear the mask of its element. The shield is also
 * worn down twice by each one of these that falls.
 */
export const WAND_DUEL_DAMAGE = 2;
/** Chance of each Dinoz hit by the rays of a band coming out of the fight with the looks of Pistache. */
export const PISTACHE_CHANCE = 0.1;
/** What each player gets if the shield falls: elemental spheres, each one drawn on its own, and gold Napodinos. */
export const WAND_DUEL_SPHERES = 2;
export const WAND_DUEL_SPHERE_ITEMS = [
	Item.FIRE_SPHERE,
	Item.WATER_SPHERE,
	Item.LIGHTNING_SPHERE,
	Item.WOOD_SPHERE,
	Item.AIR_SPHERE
] as const;
export const WAND_DUEL_NAPODINOS = 1;
/** Players shown in the ranking. */
export const WAND_DUEL_RANKING_SIZE = 100;

/** How the client knows each drawing of the duel, and the spell of a wand from the green ray of the Korgons. */
export const PISTACHE_LOOK = 'pistache';
export const KORGON_RAY = 'korgon_ray';
export const wandType = (wand: Wand) => `wand_${wand}`;
export const korgonType = (wand: Wand) => `kmask_${wand}`;

export type WandDuelStatus = 'active' | 'won' | 'lost';

export interface WandDuelPart {
	wand: Wand;
	/** Share of its life that is left, from 0 to 100. How many Korgons it is, no player is told. */
	life: number;
}

export interface WandDuelRankingEntry {
	position: number;
	userId: string;
	name: string;
	wand: Wand;
	damage: number;
	fights: number;
}

export interface WandDuelState {
	id: number;
	status: WandDuelStatus;
	startAt: string;
	endAt: string;
	shield: WandDuelPart[];
	/** Accounts that fought at least one band. */
	duelists: number;
}

export interface WandDuelPlayer {
	wand: Wand | null;
	damage: number;
	fights: number;
	position: number | null;
}

export interface WandDuelResponse {
	duel: WandDuelState | null;
	player: WandDuelPlayer | null;
	ranking: WandDuelRankingEntry[];
}

/**
 * What every page needs: when it starts, only while the teaser counts down; until when it lasts, once it is on; and the
 * wand of the account.
 */
export interface WandDuelClock {
	startAt: string | null;
	endAt: string | null;
	wand: Wand | null;
}

/** What a fight with a band did to the shield. */
export interface WandDuelFight {
	mask: Wand;
	/** Korgons that fell. */
	beaten: number;
	/** What that took off the part of their mask: one for each, or two if the wand is of the same element. */
	damage: number;
	double: boolean;
	shield: WandDuelPart[];
}

/** Share of the life left, for the bar: in half points, and never empty while it stands. */
export function wandDuelLife(taken: number, maxHp: number): number {
	return Math.ceil((200 * Math.max(0, maxHp - taken)) / maxHp) / 2;
}

/** The parts of the shield that still stand, which are the masks its bands wear. */
export const standingParts = (taken: Readonly<Record<Wand, number>>, partHp: number) =>
	WANDS.filter(wand => taken[wand] < partHp);

/** A shield that fell is won whatever the time; the wands go on working until the end. */
export function wandDuelStatus(duel: { brokenAt: Date | null; endAt: Date }, now: Date): WandDuelStatus {
	if (duel.brokenAt) return 'won';
	return now < duel.endAt ? 'active' : 'lost';
}
