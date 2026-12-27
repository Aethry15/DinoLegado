import { PlaceEnum } from '../enums/PlaceEnum.js';
import { Ingredient, ingredientList } from '../ingredients/ingredientList.js';

/**
 * The clan war: one single event. Clans besiege each other's castles, and what they win is mana.
 * The clan holding the most mana when the season ends wins it.
 *
 * Every number of the event lives here. The castle, the sieges and the revenge come from DinoRPG's clan
 * wars; the mana, the loot and the limits between clans come from its mana wars.
 */
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// --- Season -----------------------------------------------------------------------------------------

export const CLAN_WAR_SEASON_DAYS = 28;
/** Castles are built and manned during the truce; nobody can declare a war yet. */
export const CLAN_WAR_TRUCE_DAYS = 2;
/** The last days: the King no longer puts mana away, so all that is left in the castles is at stake. */
export const CLAN_WAR_FINAL_DAYS = 3;
/** A season is announced this long before it starts; until then, the last one's ranking stays up. */
export const CLAN_WAR_ANNOUNCE_MS = 14 * DAY;
/** March, July and November. Championships are played in the even months, so the two never overlap. */
const SEASON_MONTHS: readonly number[] = [2, 6, 10];
const SEASON_START_HOUR = 20;

export type ClanWarPhase = 'scheduled' | 'truce' | 'war' | 'final' | 'finished';

export interface ClanWarSeasonDates {
	startAt: Date;
	truceEndAt: Date;
	finalAt: Date;
	endAt: Date;
}

export function clanWarSeasonDates(startAt: Date): ClanWarSeasonDates {
	const start = startAt.getTime();
	return {
		startAt,
		truceEndAt: new Date(start + CLAN_WAR_TRUCE_DAYS * DAY),
		finalAt: new Date(start + (CLAN_WAR_SEASON_DAYS - CLAN_WAR_FINAL_DAYS) * DAY),
		endAt: new Date(start + CLAN_WAR_SEASON_DAYS * DAY)
	};
}

/** The season being played at `now` or, failing that, the next one of the calendar. */
export function currentOrNextClanWarSeason(now: Date): ClanWarSeasonDates {
	for (let offset = -1; ; offset++) {
		const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1, SEASON_START_HOUR));
		if (!SEASON_MONTHS.includes(month.getUTCMonth())) continue;
		const dates = clanWarSeasonDates(month);
		if (now < dates.endAt) return dates;
	}
}

export function clanWarPhase(season: ClanWarSeasonDates, now: Date): ClanWarPhase {
	if (now >= season.endAt) return 'finished';
	if (now >= season.finalAt) return 'final';
	if (now >= season.truceEndAt) return 'war';
	return now >= season.startAt ? 'truce' : 'scheduled';
}

// --- Castle -----------------------------------------------------------------------------------------

export const CLAN_CASTLE_LIFE = 300;
/** A fallen castle rises again on its own, somewhere else, and is then left in peace for a while. */
export const CLAN_CASTLE_REBUILD_MS = 10 * HOUR;
export const CLAN_CASTLE_PROTECTION_MS = 24 * HOUR;
export const CLAN_CASTLE_MAX_GUARDS = 15;
/** Castles only stand around Dinotown, so nobody has to comb the whole world to find one. */
export const CLAN_CASTLE_PLACES: readonly PlaceEnum[] = [
	PlaceEnum.DINOVILLE,
	PlaceEnum.UNIVERSITE,
	PlaceEnum.FOUTAINE_DE_JOUVENCE,
	PlaceEnum.PAPY_JOE,
	PlaceEnum.PORT_DE_PRECHE,
	PlaceEnum.PLACE_DU_MARCHE,
	PlaceEnum.COLLINES_ESCARPEES,
	PlaceEnum.FORCEBRUT
];

/** Where a castle is built: any place but the one it has just fallen at. */
export function pickClanCastlePlace(random: () => number, previous?: number): PlaceEnum {
	const places = CLAN_CASTLE_PLACES.filter(place => place !== previous);
	return places[Math.floor(random() * places.length)];
}

// --- Mana -------------------------------------------------------------------------------------------

export const CLAN_WAR_START_MANA = 100;
/** The same for every clan, whatever its size and whatever it already holds. */
export const CLAN_CASTLE_MANA_PER_HOUR = 4;
/** What converting the day's ingredients gives. */
export const CLAN_WAR_RECIPE_MANA = 60;
/** Share of the castle's mana the King puts away each night: it still counts, and nobody can steal it. */
export const CLAN_WAR_KING_SHARE = 0.05;

/** Mana a standing castle makes between two moments. */
export function clanCastleManaMade(from: Date, to: Date): number {
	return (Math.max(0, to.getTime() - from.getTime()) / HOUR) * CLAN_CASTLE_MANA_PER_HOUR;
}

const nextMidnight = (from: number) => (Math.floor(from / DAY) + 1) * DAY;

export interface ClanCastleState {
	placeId: number;
	life: number;
	maxLife: number;
	castleMana: number;
	savedMana: number;
	/** Until when the mana above is counted. */
	settledAt: Date;
	/** Set while the castle lies in ruins: when it will stand again. */
	rebuildAt: Date | null;
	protectedUntil: Date | null;
}

/**
 * What a castle has become at `now`: the mana it made while standing, what the King put away each
 * midnight before the final assault, and its rebuilding, somewhere else, once its time has come.
 */
export function settleClanCastle<T extends ClanCastleState>(
	castle: T,
	season: ClanWarSeasonDates,
	now: Date,
	random: () => number
): T {
	const end = Math.min(now.getTime(), season.endAt.getTime());
	let state = castle;
	let time = castle.settledAt.getTime();
	while (time < end) {
		const midnight = nextMidnight(time);
		const rebuilt = state.rebuildAt ? Math.max(time, state.rebuildAt.getTime()) : Infinity;
		const next = Math.min(end, midnight, rebuilt);
		let { castleMana, savedMana } = state;
		if (!state.rebuildAt) castleMana += clanCastleManaMade(new Date(time), new Date(next));
		if (next === midnight && midnight < season.finalAt.getTime()) {
			const collected = castleMana * CLAN_WAR_KING_SHARE;
			castleMana -= collected;
			savedMana += collected;
		}
		state = { ...state, castleMana, savedMana, settledAt: new Date(next) };
		if (next === rebuilt) {
			state = {
				...state,
				rebuildAt: null,
				life: state.maxLife,
				placeId: pickClanCastlePlace(random, state.placeId),
				protectedUntil: new Date(next + CLAN_CASTLE_PROTECTION_MS)
			};
		}
		time = next;
	}
	return state;
}

/** Share of the lost life a wall gets back once its clan's last war is over: the next one is not won in a blow. */
export const CLAN_CASTLE_REPAIR_SHARE = 0.5;

/** Life of a castle after its repairs. Ruins are not repaired: they rise again whole. */
export const repairedClanCastleLife = ({ life, maxLife, rebuildAt }: ClanCastleState) =>
	rebuildAt ? life : life + Math.ceil((maxLife - life) * CLAN_CASTLE_REPAIR_SHARE);

export const clanWarTotalMana = (clan: { castleMana: number; savedMana: number }) => clan.castleMana + clan.savedMana;

// --- War --------------------------------------------------------------------------------------------

export const CLAN_WAR_DURATION_MS = 48 * HOUR;
/** A clan cannot go for one holding less than this share of its own mana. */
export const CLAN_WAR_MIN_RIVAL_SHARE = 0.5;
/** Mana earned for keeping the castle up, once enough assaults show that it really was besieged. */
export const CLAN_WAR_HOLD_MANA = 40;
export const CLAN_WAR_HOLD_MIN_ASSAULTS = 3;

export type ClanWarSide = 'attacker' | 'defender';
export const otherClanWarSide = (side: ClanWarSide): ClanWarSide => (side === 'attacker' ? 'defender' : 'attacker');

/**
 * How a war ended: one of the two castles fell, the 48 hours went by with both standing, or it was
 * called off because a third clan brought one of the castles down.
 */
export type ClanWarResult = ClanWarSide | 'held' | 'cancelled';

// --- Fairness --------------------------------------------------------------------------------------

/** A player takes part with this many Dinoz at most, between attack and defence. */
export const CLAN_WAR_DINOZ_PER_PLAYER = 3;
const QUOTA_MIN = 9;
const QUOTA_MAX = 45;
/** A member counts as active when seen in this time: only active members weigh on a clan's size. */
export const CLAN_WAR_ACTIVE_MS = 7 * DAY;

/**
 * Dinoz each side may attack with in a war. It is the same for both and follows the smaller clan, so having
 * more players gives a clan more to choose from but never more blows.
 */
export function clanWarQuota(activePlayers: number, rivalActivePlayers: number): number {
	const smaller = Math.min(activePlayers, rivalActivePlayers) * CLAN_WAR_DINOZ_PER_PLAYER;
	return Math.max(QUOTA_MIN, Math.min(QUOTA_MAX, smaller));
}

/**
 * Dinoz that may only defend, on top of those that attack: otherwise the raids would use up every place
 * and nobody would be left to come out. The largest quota gives one to each guard of a full castle.
 */
export const clanWarGuardPlaces = (quota: number) => Math.floor(quota / CLAN_WAR_DINOZ_PER_PLAYER);

/** Neither the attacking group nor the defence may be stronger than this many times the other. */
export const CLAN_WAR_STRENGTH_RATIO = 1.3;
const TRIO = 3;

/**
 * Levels an attacking group may add up to against a clan, from the levels of the Dinoz that clan can
 * bring. A Dinoz on its own may always attack, whatever its level.
 */
export function clanWarGroupLevelLimit(rivalLevels: readonly number[]): number {
	if (rivalLevels.length === 0) return 0;
	const average = rivalLevels.reduce((sum, level) => sum + level, 0) / rivalLevels.length;
	return Math.floor(average * TRIO * CLAN_WAR_STRENGTH_RATIO);
}

export const isClanWarGroupAllowed = (levels: readonly number[], limit: number) =>
	levels.length <= 1 || levels.reduce((sum, level) => sum + level, 0) <= limit;

const MIN_DEFENDERS = 3;
const MAX_DEFENDERS = 5;

/**
 * The guards that come out to face a group: in the order the clan gave them, as many as the attackers
 * (3 to 5), skipping those that would make the defence too strong. When none fits, the weakest one
 * defends alone rather than leaving the wall bare.
 */
export function pickClanWarDefenders<T extends { level: number }>(
	guards: readonly T[],
	attackerLevels: readonly number[]
): T[] {
	if (guards.length === 0) return [];
	const limit = attackerLevels.reduce((sum, level) => sum + level, 0) * CLAN_WAR_STRENGTH_RATIO;
	const wanted = Math.max(MIN_DEFENDERS, Math.min(MAX_DEFENDERS, attackerLevels.length));
	const chosen: T[] = [];
	let strength = 0;
	for (const guard of guards) {
		if (chosen.length >= wanted) break;
		if (strength + guard.level > limit) continue;
		chosen.push(guard);
		strength += guard.level;
	}
	if (chosen.length > 0) return chosen;
	return [guards.reduce((weakest, guard) => (guard.level < weakest.level ? guard : weakest))];
}

// --- Assaults --------------------------------------------------------------------------------------

/** A Dinoz earns one assault every 6 hours and keeps up to 3. */
export const CLAN_WAR_ASSAULT_INTERVAL_MS = 6 * HOUR;
export const CLAN_WAR_MAX_ASSAULTS = 3;
/** Held by every Dinoz when a war starts, whenever it joins it. */
export const CLAN_WAR_START_ASSAULTS = 1;

/** Assaults a Dinoz holds at `now`, and since when it has been earning the next one. */
export function clanWarAssaults(held: number, since: Date, now: Date): { assaults: number; since: Date } {
	if (held >= CLAN_WAR_MAX_ASSAULTS) return { assaults: CLAN_WAR_MAX_ASSAULTS, since: now };
	const earned = Math.floor(Math.max(0, now.getTime() - since.getTime()) / CLAN_WAR_ASSAULT_INTERVAL_MS);
	const assaults = held + earned;
	if (assaults >= CLAN_WAR_MAX_ASSAULTS) return { assaults: CLAN_WAR_MAX_ASSAULTS, since: now };
	return { assaults, since: new Date(since.getTime() + earned * CLAN_WAR_ASSAULT_INTERVAL_MS) };
}

/** A Dinoz that falls defending is back this long after; one that falls attacking is out until the war ends. */
export const CLAN_WAR_GUARD_RECOVERY_MS = 12 * HOUR;

export const isClanWarDinozOut = (dinoz: { fallen: boolean; recoversAt: Date | null }, now: Date) =>
	dinoz.fallen && !(dinoz.recoversAt && dinoz.recoversAt <= now);

/**
 * Whether a player may post one more guard. Guards take up places among the Dinoz the player may use in
 * each war, next to those that already fought in it: one that fits in no war would never defend.
 */
export function canPostClanCastleGuard(dinozId: number, guards: readonly number[], fought: readonly number[][]) {
	if (guards.length >= CLAN_WAR_DINOZ_PER_PLAYER) return false;
	return (
		fought.length === 0 ||
		fought.some(dinoz => new Set([...dinoz, ...guards, dinozId]).size <= CLAN_WAR_DINOZ_PER_PLAYER)
	);
}

/** Life points a Dinoz takes off the wall, whatever its level. A battering ram lets it strike twice. */
export const CLAN_WAR_WALL_DAMAGE = 6;

// --- Loot -----------------------------------------------------------------------------------------

/** Share of the castle's mana that its whole wall is worth, and the bonus for bringing it down. */
export const CLAN_WAR_WALL_LOOT = 0.25;
export const CLAN_WAR_FALL_LOOT = 0.1;
/** What each new victory over the same clan is still worth: beating a friendly clan again does not pay. */
const REPEAT_VALUE: readonly number[] = [1, 0.5, 0.25];

export const clanWarRepeatValue = (earlierVictories: number) => REPEAT_VALUE[earlierVictories] ?? 0;

/** Beating a clan above one's own pays up to half more; one below, down to half. */
export function clanWarRankValue(ownMana: number, rivalMana: number): number {
	return Math.max(0.5, Math.min(1.5, (500 + rivalMana) / (500 + ownMana)));
}

export interface ClanWarLoot {
	/** Mana the besieged castle loses. */
	lost: number;
	/** Mana the besieging clan receives. */
	won: number;
}

/** Mana changing hands after an assault that took `damage` life points off a castle. */
export function clanWarLoot(assault: {
	castleMana: number;
	damage: number;
	maxLife: number;
	fell: boolean;
	ownMana: number;
	rivalMana: number;
	earlierVictories: number;
}): ClanWarLoot {
	const share = CLAN_WAR_WALL_LOOT * (assault.damage / assault.maxLife) + (assault.fell ? CLAN_WAR_FALL_LOOT : 0);
	const lost = assault.castleMana * share * clanWarRepeatValue(assault.earlierVictories);
	return { lost, won: lost * clanWarRankValue(assault.ownMana, assault.rivalMana) };
}

// --- Costs ----------------------------------------------------------------------------------------

/** Ingredients to pay, from the clan's treasure. */
export interface ClanWarIngredient {
	ingredientId: Ingredient;
	quantity: number;
}
export type ClanWarCost = ClanWarIngredient[];

/** What a castle is made of, in the proportions DinoRPG asked for. */
const CASTLE_MATERIALS: ClanWarCost = [
	{ ingredientId: Ingredient.FEUILLES_DE_PELINAE, quantity: 17 },
	{ ingredientId: Ingredient.TOUFFE_DE_FOURRURE, quantity: 21 },
	{ ingredientId: Ingredient.ENERGIE_FOUDRE, quantity: 7 },
	{ ingredientId: Ingredient.ENERGIE_AIR, quantity: 5 }
];
/** Costs are set for a clan of this many active players and follow its size: everyone gives the same. */
const COST_PLAYERS = 10;
const COST_PLAYERS_MAX = 30;

export const CLAN_CASTLE_BUILD_GOLD = 8_000;
/** Gold for each point of mana in the castle a clan goes for. */
const DECLARATION_GOLD_PER_MANA = 25;
const DECLARATION_GOLD_MIN = 5_000;

export const clanWarCostValue = (cost: ClanWarCost) =>
	cost.reduce((sum, { ingredientId, quantity }) => sum + ingredientList[ingredientId].price * quantity, 0);

/** The same mix, but worth about `gold` for a clan of 10 active players, more or less for other sizes. */
function costWorth(mix: ClanWarCost, gold: number, activePlayers: number): ClanWarCost {
	const players = Math.max(1, Math.min(COST_PLAYERS_MAX, activePlayers));
	const factor = (gold * players) / COST_PLAYERS / clanWarCostValue(mix);
	return mix.map(({ ingredientId, quantity }) => ({
		ingredientId,
		quantity: Math.max(1, Math.round(quantity * factor))
	}));
}

export const clanCastleCost = (activePlayers: number) =>
	costWorth(CASTLE_MATERIALS, CLAN_CASTLE_BUILD_GOLD, activePlayers);

/** Declaring a war costs according to what it can bring. */
export function clanWarDeclarationCost(rivalCastleMana: number, activePlayers: number): ClanWarCost {
	const gold = Math.max(DECLARATION_GOLD_MIN, rivalCastleMana * DECLARATION_GOLD_PER_MANA);
	return costWorth(CASTLE_MATERIALS, gold, activePlayers);
}

/** Ingredients the daily recipe draws from: those found by fishing, picking, hunting and digging any day. */
const RECIPE_INGREDIENTS: readonly Ingredient[] = [
	Ingredient.MEROU_LUJIDANE,
	Ingredient.POISSON_VENGEUR,
	Ingredient.TOUFFE_DE_FOURRURE,
	Ingredient.GRIFFES_ACEREES,
	Ingredient.CORNE_EN_CHOCOLAT,
	Ingredient.ROCHE_RADIO_ACTIVE,
	Ingredient.ENERGIE_FOUDRE,
	Ingredient.ENERGIE_AIR,
	Ingredient.SILEX_TAILLE,
	Ingredient.FRAGMENT_DE_TEXTE_ANCIEN,
	Ingredient.FEUILLES_DE_PELINAE,
	Ingredient.BOLET_PHALISK_BLANC,
	Ingredient.ORCHIDEE_FANTASQUE,
	Ingredient.RACINE_DE_FIGONICIA,
	Ingredient.SADIQUAE_MORDICUS
];
const RECIPE_SIZE = 3;
const RECIPE_GOLD_PER_MANA = 100;
const RECIPE_GOLD = CLAN_WAR_RECIPE_MANA * RECIPE_GOLD_PER_MANA;

/** The day a recipe belongs to, as days since 1970: it changes at midnight. */
export const clanWarDay = (now: Date) => Math.floor(now.getTime() / DAY);

/** The recipe of a day: the same three ingredients for every clan, each worth a third of its price. */
export function clanWarRecipe(day: number, activePlayers: number): ClanWarCost {
	const left = [...RECIPE_INGREDIENTS];
	let seed = day;
	const chosen = Array.from({ length: RECIPE_SIZE }, () => {
		seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0;
		return left.splice(((seed >>> 8) ^ seed) % left.length, 1)[0];
	});
	return chosen.flatMap(ingredientId =>
		costWorth([{ ingredientId, quantity: 1 }], RECIPE_GOLD / RECIPE_SIZE, activePlayers)
	);
}

// --- Declaring ------------------------------------------------------------------------------------

export interface ClanWarContender {
	clanId: number;
	castleMana: number;
	savedMana: number;
	/** The castle is up: built, and not in ruins. */
	standing: boolean;
	protectedUntil: Date | null;
	/** It already has a war of each kind running. */
	declared: boolean;
	received: boolean;
}

/** Levels of the Dinoz a clan can bring to a war: the best 3 of each player, up to the quota. */
export function clanWarArmyLevels(playersLevels: readonly (readonly number[])[], quota: number): number[] {
	const strongest = (levels: readonly number[]) => [...levels].sort((a, b) => b - a);
	return strongest(playersLevels.flatMap(levels => strongest(levels).slice(0, CLAN_WAR_DINOZ_PER_PLAYER))).slice(
		0,
		quota
	);
}

export type ClanWarDeclarationBlock =
	| 'phase'
	| 'sameClan'
	| 'ownCastle'
	| 'rivalCastle'
	| 'alreadyDeclared'
	| 'rivalBusy'
	| 'alreadyAtWar'
	| 'rivalProtected'
	| 'rivalTooSmall';

/** Why a clan cannot declare war on another now, or null when it can. */
export function clanWarDeclarationBlock(
	own: ClanWarContender,
	rival: ClanWarContender,
	context: { phase: ClanWarPhase; now: Date; atWarTogether: boolean }
): ClanWarDeclarationBlock | null {
	if (context.phase !== 'war' && context.phase !== 'final') return 'phase';
	if (own.clanId === rival.clanId) return 'sameClan';
	if (!own.standing) return 'ownCastle';
	if (!rival.standing) return 'rivalCastle';
	if (own.declared) return 'alreadyDeclared';
	if (context.atWarTogether) return 'alreadyAtWar';
	if (rival.received) return 'rivalBusy';
	if (rival.protectedUntil && context.now < rival.protectedUntil) return 'rivalProtected';
	if (clanWarTotalMana(rival) < clanWarTotalMana(own) * CLAN_WAR_MIN_RIVAL_SHARE) return 'rivalTooSmall';
	return null;
}
