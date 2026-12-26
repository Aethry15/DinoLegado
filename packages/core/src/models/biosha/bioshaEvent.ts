import type { ClanEggRank } from '../clan/clanEgg.js';
import { Item } from '../items/itemList.js';

/**
 * «The Avengers, Bioshasday»: a two-day community event. One single Biosha for the whole server, in
 * Fuerzabruta. Every player takes life off the same bar, he never recovers it, and a ranking keeps who
 * dealt the most damage.
 */
export const BIOSHA_MAX_HP = 50_000;
/** Attacks of each player on each day of the event. */
export const BIOSHA_DAILY_ATTACKS = 20;
export const BIOSHA_DAYS = 2;
export const BIOSHA_DAY_MS = 24 * 60 * 60 * 1000;
export const BIOSHA_DURATION_MS = BIOSHA_DAYS * BIOSHA_DAY_MS;
/** Length of one attack, in fight time: whoever is still standing then is thrown out by Biosha. */
export const BIOSHA_FIGHT_TIMEOUT = 120;
/** Effects that take a share of the life count it as if he had this much, like the usual final bosses. */
export const BIOSHA_PERCENT_LIFE = 1_000;
/** Chance, in percent, of each attack bringing an egg of a rank, from F to SSS. */
export const BIOSHA_EGG_PERCENT = 10;
/** Chance, in percent, of the gold of an attack being ten times as much. In an ordinary fight it is under 1. */
export const BIOSHA_GOLD_JACKPOT = 10;
/** Players shown in the ranking. */
export const BIOSHA_RANKING_SIZE = 100;

export interface BioshaPrize {
	items: readonly { item: Item; quantity: number }[];
	/** Treasure tickets. */
	tickets: number;
}

/** Prizes of the ranking: those of the players at Christmas, without the Golden Napodinos. */
export const BIOSHA_PRIZES: readonly (BioshaPrize & { from: number; to: number })[] = [
	{
		from: 1,
		to: 5,
		items: [
			{ item: Item.FEROSS_EGG_CHRISTMAS, quantity: 1 },
			{ item: Item.CHRISTMAS_EGG, quantity: 1 },
			{ item: Item.CHRISTMAS_TICKET, quantity: 15 }
		],
		tickets: 100
	},
	{
		from: 6,
		to: 20,
		items: [
			{ item: Item.CHRISTMAS_EGG, quantity: 1 },
			{ item: Item.CHRISTMAS_TICKET, quantity: 10 }
		],
		tickets: 75
	},
	{
		from: 21,
		to: 50,
		items: [
			{ item: Item.CHRISTMAS_EGG, quantity: 1 },
			{ item: Item.CHRISTMAS_TICKET, quantity: 10 }
		],
		tickets: 50
	},
	{ from: 51, to: 100, items: [{ item: Item.CHRISTMAS_TICKET, quantity: 10 }], tickets: 25 }
];
/** Whoever is further down but attacked him at least this many times also takes something. */
export const BIOSHA_RESISTANCE_ATTACKS = 20;
export const BIOSHA_RESISTANCE_PRIZE: BioshaPrize = {
	items: [{ item: Item.CHRISTMAS_TICKET, quantity: 10 }],
	tickets: 0
};

export function bioshaPrize(position: number, attacks: number): BioshaPrize | null {
	return (
		BIOSHA_PRIZES.find(({ from, to }) => position >= from && position <= to) ??
		(attacks >= BIOSHA_RESISTANCE_ATTACKS ? BIOSHA_RESISTANCE_PRIZE : null)
	);
}

export type BioshaStatus = 'active' | 'defeated' | 'escaped';

export interface BioshaRankingEntry {
	position: number;
	userId: string;
	name: string;
	damage: number;
	attacks: number;
	bestAttack: number;
}

export interface BioshaEventState {
	id: number;
	status: BioshaStatus;
	hp: number;
	maxHp: number;
	startAt: string;
	endAt: string;
	defeatedAt: string | null;
	/** Who dealt the last blow. */
	finisher: { userId: string; name: string } | null;
	/** Players who attacked him at least once. */
	fighters: number;
}

export interface BioshaPlayerState {
	attacksLeft: number;
	/** When the attacks come back, or null on the last day. */
	nextAttacksAt: string | null;
	damage: number;
	attacks: number;
	bestAttack: number;
	position: number | null;
}

/** What the next attack takes from the group of a Dinoz. */
export interface BioshaAttackCost {
	/** Dinoz that would fight, each one with an action or a potion. */
	dinoz: number;
	/** Potions of the Bruja Lola, one for each of them without actions. */
	potions: number;
	/** Potions the player has. */
	stock: number;
}

export interface BioshaResponse {
	event: BioshaEventState | null;
	player: BioshaPlayerState | null;
	ranking: BioshaRankingEntry[];
	/** Only when it is asked for a Dinoz that can attack him. */
	cost: BioshaAttackCost | null;
}

export interface BioshaAttackResult {
	/** Life taken from Biosha in this attack. */
	damage: number;
	hp: number;
	maxHp: number;
	attacksLeft: number;
	totalDamage: number;
	position: number;
	defeated: boolean;
	/** Rank of the egg this attack brought. */
	egg: ClanEggRank | null;
}

/** Day of the event, from 0. The days count from the start of the event, not from midnight. */
export function bioshaEventDay(startAt: Date, now: Date): number {
	return Math.floor((now.getTime() - startAt.getTime()) / BIOSHA_DAY_MS);
}

export function bioshaStatus(event: { hp: number; endAt: Date }, now: Date): BioshaStatus {
	if (event.hp <= 0) return 'defeated';
	return now < event.endAt ? 'active' : 'escaped';
}

/** Attacks left today for a player who made `dayAttacks` on the day `day` of the event. */
export function bioshaAttacksLeft(
	event: { hp: number; startAt: Date; endAt: Date },
	record: { day: number; dayAttacks: number } | null | undefined,
	now: Date
): number {
	if (bioshaStatus(event, now) !== 'active') return 0;
	const used = record && record.day === bioshaEventDay(event.startAt, now) ? record.dayAttacks : 0;
	return Math.max(0, BIOSHA_DAILY_ATTACKS - used);
}

/** What Biosha boasts of while he fights: the ends of the keys `biosha.taunts` of the client. */
export const BIOSHA_TAUNTS = ['updates', 'programmers', 'beta', 'reset', 'stolen', 'reward'] as const;
