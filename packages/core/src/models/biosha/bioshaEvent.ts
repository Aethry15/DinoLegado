import { type ClanEggRank, drawClanEggRank } from '../clan/clanEgg.js';
import { Item } from '../items/itemList.js';

/**
 * «Bioshas Atack»: a five-day community event. One single Biosha for the whole server, in
 * Fuerzabruta. Every player takes life off the same bar, once every five minutes, and he never recovers it.
 * If he falls in time, every player of the server gets the same prize.
 */
export const BIOSHA_MAX_HP = 300_000;
/** When it starts, unless the server says otherwise in BIOSHA_START_AT. It ends with Sunday, January 3. */
export const BIOSHA_START_AT = '2026-12-30T00:00:00Z';
export const BIOSHA_DURATION_MS = 5 * 24 * 60 * 60 * 1000;
/** From one attack of a player to the next one, whichever Dinoz they send. */
export const BIOSHA_ATTACK_WAIT_MS = 5 * 60 * 1000;
/** The attacks of the whole server go one by one, and start at least this far from each other. */
export const BIOSHA_ATTACK_GAP_MS = 1_000;
/** Attacks that can wait for their turn. Whoever comes after them is asked to try again. */
export const BIOSHA_QUEUE_SIZE = 30;
/** Level the gold and the XP of an attack are paid at: whatever the level of the Dinoz, none earns less. */
export const BIOSHA_REWARD_LEVEL = 80;
/** The XP of an attack is this many times the one of an ordinary fight. */
export const BIOSHA_XP_MULTIPLIER = 3;
/** Length of one attack, in fight time: whoever is still standing then is thrown out by Biosha. */
export const BIOSHA_FIGHT_TIMEOUT = 120;
/** Effects that take a share of the life count it as if he had this much, like the usual final bosses. */
export const BIOSHA_PERCENT_LIFE = 1_000;
/** Chance, in percent, of the gold of an attack being ten times as much. In an ordinary fight it is under 1. */
export const BIOSHA_GOLD_JACKPOT = 10;
/** Chance of finding a rank egg in each attack, and how many an account can find in the whole event. */
export const BIOSHA_EGG_CHANCE = 0.15;
export const BIOSHA_MAX_EGGS = 3;
/** Share of his life at which he starts his final phase: another look, two attacks more and better pay. */
export const BIOSHA_FINAL_PHASE_LIFE = 0.1;
/** What the gold and the XP of an attack are multiplied by in the final phase. */
export const BIOSHA_FINAL_PHASE_REWARD = 1.2;
/** Before the event ends, he takes this many times the damage for this long. */
export const BIOSHA_WEAK_DAMAGE = 2;
export const BIOSHA_WEAK_MS = 2 * 24 * 60 * 60 * 1000;
/** Players shown in the ranking. */
export const BIOSHA_RANKING_SIZE = 100;

export interface BioshaPrize {
	items: readonly { item: Item; quantity: number }[];
	/** Treasure tickets. */
	tickets: number;
	/** One egg from F to SSS, drawn for each player with the odds of the Clan Championship. */
	rankEgg: boolean;
}

/** The same prize for every player of the server, only if Biosha falls. Only the rank of the egg changes. */
export const BIOSHA_PRIZE: BioshaPrize = {
	items: [
		{ item: Item.KABUKI_EGG, quantity: 1 },
		{ item: Item.CHRISTMAS_TICKET, quantity: 10 }
	],
	tickets: 50,
	rankEgg: true
};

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
	/** Share of his life that is left, from 0 to 100. How many points it is, no player is told. */
	life: number;
	startAt: string;
	endAt: string;
	defeatedAt: string | null;
	/** Who dealt the last blow. */
	finisher: { userId: string; name: string } | null;
	/** Players who attacked him at least once. */
	fighters: number;
	finalPhase: boolean;
}

export interface BioshaPlayerState {
	/** When they can attack again, or null if they already can. */
	nextAttackAt: string | null;
	damage: number;
	attacks: number;
	bestAttack: number;
	/** Rank eggs found so far in their attacks. */
	eggs: number;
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

/** Until when he can be attacked, or null if he cannot. */
export interface BioshaClock {
	endAt: string | null;
	finalPhase: boolean;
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
	totalDamage: number;
	position: number;
	defeated: boolean;
	/** Rank of the egg found in this attack, if there was one. */
	eggRank: ClanEggRank | null;
	/** Rank eggs the account has found in the event, this one included. */
	eggs: number;
}

/** Share of the life left, for the bar: in half points, and never empty while he stands. */
export function bioshaLife({ hp, maxHp }: { hp: number; maxHp: number }): number {
	return Math.ceil((200 * hp) / maxHp) / 2;
}

export function bioshaStatus(event: { hp: number; endAt: Date }, now: Date): BioshaStatus {
	if (event.hp <= 0) return 'defeated';
	return now < event.endAt ? 'active' : 'escaped';
}

/** Whether so little life is left that he is in his final phase. */
export function bioshaFinalPhase({ hp, maxHp }: { hp: number; maxHp: number }): boolean {
	return hp > 0 && hp <= maxHp * BIOSHA_FINAL_PHASE_LIFE;
}

/** Whether these are the last days of the event, when he takes twice the damage. */
export function bioshaWeak(endAt: Date | string, now: Date): boolean {
	const left = new Date(endAt).getTime() - now.getTime();
	return left > 0 && left <= BIOSHA_WEAK_MS;
}

/** The rank egg an attack brings, or null. None once the account has found all it can. */
export function rollBioshaEgg(found: number, random: () => number = Math.random): ClanEggRank | null {
	return found < BIOSHA_MAX_EGGS && random() < BIOSHA_EGG_CHANCE ? drawClanEggRank(random) : null;
}

/** When a player who attacked at `attackedAt` can do it again, or null if they already can. */
export function bioshaNextAttack(attackedAt: Date | null | undefined, now: Date): Date | null {
	if (!attackedAt) return null;
	const next = new Date(attackedAt.getTime() + BIOSHA_ATTACK_WAIT_MS);
	return next > now ? next : null;
}

/** What Biosha boasts of while he fights: the ends of the keys `biosha.taunts` of the client. */
export const BIOSHA_TAUNTS = [
	'updates',
	'programmers',
	'beta',
	'reset',
	'stolen',
	'reward',
	'level60',
	'dualSkills',
	'level70',
	'summons',
	'lastYear',
	'shadowWorld',
	'specialReset',
	'brokenLimit',
	'buttonColor',
	'winks',
	'feature',
	'islands',
	'moreBetas',
	'fiveYears',
	'balanceReset',
	'saveProgress',
	'enjoy',
	'announcement',
	'community',
	'copyright'
] as const;
