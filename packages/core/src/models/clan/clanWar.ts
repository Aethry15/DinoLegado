import { PlaceEnum } from '../enums/PlaceEnum.js';
import { Ingredient, ingredientList } from '../ingredients/ingredientList.js';
import { CLAN_CASTLE_WALLS_LIFE, clanCastleRepairs } from './clanCastleWorks.js';

/**
 * The clan war: one single event. Clans besiege each other's castles, and the one holding the most mana
 * when the season ends wins it.
 *
 * Every number of the event lives here. The mana, the King's offering, the honor, the 40 hours and the loot
 * come from DinoRPG's mana wars; the works, the spells and the morale of a castle, from its clan wars.
 */
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// --- Season -----------------------------------------------------------------------------------------

export const CLAN_WAR_SEASON_DAYS = 28;
/** Castles are built and manned during the truce; nobody can declare a war yet. */
export const CLAN_WAR_TRUCE_DAYS = 2;
/** A season is announced this long before it starts; until then, the last one's ranking stays up. */
export const CLAN_WAR_ANNOUNCE_MS = 14 * DAY;
/**
 * From the 1st of February, July and November. Championships are played in March, June, September and
 * December, from the 12th on, so the two never overlap.
 */
const SEASON_MONTHS: readonly number[] = [1, 6, 10];
const SEASON_START_HOUR = 20;

export type ClanWarPhase = 'scheduled' | 'truce' | 'war' | 'finished';

export interface ClanWarSeasonDates {
	startAt: Date;
	truceEndAt: Date;
	endAt: Date;
}

export function clanWarSeasonDates(startAt: Date): ClanWarSeasonDates {
	const start = startAt.getTime();
	return {
		startAt,
		truceEndAt: new Date(start + CLAN_WAR_TRUCE_DAYS * DAY),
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
	if (now >= season.truceEndAt) return 'war';
	return now >= season.startAt ? 'truce' : 'scheduled';
}

// --- Castle -----------------------------------------------------------------------------------------

export const CLAN_CASTLE_LIFE = 300;
/** A castle just built, and what is left of one that falls: no works, finished or under way, and no morale. */
export const BARE_CLAN_CASTLE = {
	maxLife: CLAN_CASTLE_LIFE,
	works: [] as string[],
	work: null,
	workReadyAt: null,
	morale: 0
};
/**
 * A fallen castle lies in ruins until its clan pays for it again. It then takes this long to stand, somewhere else,
 * and is left in peace for a while.
 */
export const CLAN_CASTLE_REBUILD_MS = 10 * HOUR;
/** Each gift of ingredients to the goblins who rebuild it saves this much. */
export const CLAN_CASTLE_HASTE_MS = HOUR;
export const CLAN_CASTLE_PROTECTION_MS = 24 * HOUR;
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
/** One every two minutes while the castle stands: the same for every clan, whatever its size. */
export const CLAN_CASTLE_MANA_PER_HOUR = 30;

/** Mana a standing castle makes between two moments. */
export function clanCastleManaMade(from: Date, to: Date): number {
	return (Math.max(0, to.getTime() - from.getTime()) / HOUR) * CLAN_CASTLE_MANA_PER_HOUR;
}

/** The day something belongs to, as days since 1970: it changes at midnight. */
export const clanWarDay = (now: Date) => Math.floor(now.getTime() / DAY);

// --- Honor -------------------------------------------------------------------------------------------

export const CLAN_WAR_START_HONOR = 100;
export const CLAN_WAR_MAX_HONOR = 200;
/**
 * No clan may declare war on another with more honor than this above its own. The mana wars allowed no difference:
 * with a few dozen clans instead of hundreds, a day without an offering would leave one with nobody to fight.
 */
export const CLAN_WAR_HONOR_MARGIN = 20;
/** What the day's offering to the King is worth. */
export const CLAN_WAR_OFFERING_HONOR = 10;
/** Lost with each whole day a castle lies in ruins before its clan pays for it. */
export const CLAN_RUINS_HONOR = 10;
/** Declaring war on the same clan again within this time is looked down on. */
export const CLAN_WAR_GRUDGE_MS = 4 * DAY;
const GRUDGE_HONOR = 10;
/** Going for a clan above or below is worth a point for each place between both, up to this many. */
const RANK_HONOR_MAX = 10;
/** Honor spent besides joining the siege of a castle that another clan already attacks. */
const CROWD_HONOR = 5;
const TOLL_MAX = 0.05;

/** Share of its mana the King takes at midnight from a clan that brought no offering: 1 % more each day in a row. */
export const clanWarToll = (missedDays: number) => Math.min(TOLL_MAX, missedDays / 100);

export const clanWarHonorAfter = (honor: number, change: number) =>
	Math.max(0, Math.min(CLAN_WAR_MAX_HONOR, honor + change));

export interface ClanWarHonor {
	/** Lost on declaring, for going for a clan below or for the same one again. */
	cost: number;
	/** Won with the war, for going for a clan above. */
	prize: number;
}

/** What declaring war on a clan does to the honor of the one that declares it, by their places in the ranking. */
export function clanWarHonor(
	ownRank: number,
	rivalRank: number,
	{ again, besieged }: { again: boolean; besieged: boolean }
): ClanWarHonor {
	const places = Math.min(RANK_HONOR_MAX, Math.abs(rivalRank - ownRank));
	return {
		cost: (rivalRank > ownRank ? places : 0) + (again ? GRUDGE_HONOR : 0) + (besieged ? CROWD_HONOR : 0),
		prize: rivalRank < ownRank ? places : 0
	};
}

// --- The castle as time goes by ----------------------------------------------------------------------

const nextMidnight = (from: number) => (Math.floor(from / DAY) + 1) * DAY;
/** Whether the King comes for his offering that midnight: only while clans may declare war. */
const isTollNight = (midnight: number, { truceEndAt, endAt }: ClanWarSeasonDates) =>
	midnight > truceEndAt.getTime() && midnight < endAt.getTime();

export interface ClanCastleState {
	placeId: number;
	life: number;
	maxLife: number;
	castleMana: number;
	honor: number;
	/** Until when the mana and the honor above are counted. */
	settledAt: Date;
	/** Last day the clan brought the King's offering, and how many it has missed since, one after another. */
	offeringDay: number | null;
	missedOfferings: number;
	/** Set while the castle lies in ruins: when it fell and, once paid for, when it will stand again. */
	ruinedAt: Date | null;
	rebuildAt: Date | null;
	protectedUntil: Date | null;
	/** Finished works, and the one under way with the moment it will be ready. */
	works: string[];
	work: string | null;
	workReadyAt: Date | null;
	spells: string[];
	/** Until when the reinforcements last, once cast. */
	reinforcedUntil: Date | null;
}

/** The next moment a castle in ruins costs its clan some honor: each whole day since it fell, until it is paid for. */
function nextShame({ ruinedAt, rebuildAt }: ClanCastleState, time: number): number {
	if (!ruinedAt || rebuildAt) return Infinity;
	const fell = ruinedAt.getTime();
	return fell + (Math.floor((time - fell) / DAY) + 1) * DAY;
}

/**
 * What a castle has become at `now`: the mana it made while standing, what the King took each midnight of the war
 * for the offerings that never came, its works and repairs, the honor its ruins cost, its rebuilding, somewhere
 * else, once its time has come, and the end of its reinforcements.
 */
export function settleClanCastle<T extends ClanCastleState>(
	castle: T,
	season: ClanWarSeasonDates,
	now: Date,
	random: () => number
): T {
	let state = castle;
	let time = castle.settledAt.getTime();
	const end = Math.max(time, Math.min(now.getTime(), season.endAt.getTime()));
	const isDue = ({ rebuildAt, workReadyAt }: T) =>
		[rebuildAt, workReadyAt].some(date => date && date.getTime() <= time);
	while (time < end || isDue(state)) {
		const midnight = nextMidnight(time);
		const rebuilt = state.rebuildAt ? Math.max(time, state.rebuildAt.getTime()) : Infinity;
		const ready = state.workReadyAt ? Math.max(time, state.workReadyAt.getTime()) : Infinity;
		const shame = nextShame(state, time);
		const next = Math.min(end, midnight, rebuilt, ready, shame);
		let { castleMana, missedOfferings, life } = state;
		const honor = next === shame ? clanWarHonorAfter(state.honor, -CLAN_RUINS_HONOR) : state.honor;
		if (!state.ruinedAt) {
			castleMana += clanCastleManaMade(new Date(time), new Date(next));
			life = Math.min(state.maxLife, life + clanCastleRepairs(state.works, time, next));
			if (next === midnight && isTollNight(midnight, season)) {
				missedOfferings = state.offeringDay === clanWarDay(new Date(time)) ? 0 : missedOfferings + 1;
				castleMana *= 1 - clanWarToll(missedOfferings);
			}
		}
		state = { ...state, castleMana, honor, missedOfferings, life, settledAt: new Date(next) };
		if (next === ready && state.work) {
			const added = state.work === 'walls' ? CLAN_CASTLE_WALLS_LIFE : 0;
			state = {
				...state,
				life: state.life + added,
				maxLife: state.maxLife + added,
				works: [...state.works, state.work],
				work: null,
				workReadyAt: null
			};
		}
		if (next === rebuilt) {
			state = {
				...state,
				ruinedAt: null,
				rebuildAt: null,
				life: state.maxLife,
				placeId: pickClanCastlePlace(random, state.placeId),
				protectedUntil: new Date(next + CLAN_CASTLE_PROTECTION_MS)
			};
		}
		time = next;
	}
	if (state.reinforcedUntil && state.reinforcedUntil <= now) {
		state = {
			...state,
			spells: state.spells.filter(spell => spell !== 'reinforcements'),
			reinforcedUntil: null
		};
	}
	return state;
}

/** Share of its mana the King will take from a castle tonight unless his offering comes first. */
export function clanWarTollTonight(
	castle: Pick<ClanCastleState, 'ruinedAt' | 'offeringDay' | 'missedOfferings'>,
	season: ClanWarSeasonDates,
	now: Date
): number {
	const waits = !castle.ruinedAt && castle.offeringDay !== clanWarDay(now);
	return waits && isTollNight(nextMidnight(now.getTime()), season) ? clanWarToll(castle.missedOfferings + 1) : 0;
}

/** Share of the lost life a wall gets back once its clan's last war is over: the next one is not won in a blow. */
export const CLAN_CASTLE_REPAIR_SHARE = 0.5;

/** Life of a castle after its repairs. Ruins are not repaired: they rise again whole. */
export const repairedClanCastleLife = ({ life, maxLife, ruinedAt }: ClanCastleState) =>
	ruinedAt ? life : life + Math.ceil((maxLife - life) * CLAN_CASTLE_REPAIR_SHARE);

// --- War --------------------------------------------------------------------------------------------

export const CLAN_WAR_DURATION_MS = 40 * HOUR;
/** From the declaration to the first assault, whichever side makes it. */
export const CLAN_WAR_NOTICE_MS = 10 * MINUTE;
export const CLAN_WAR_DECLARATIONS_A_DAY = 3;

export type ClanWarSide = 'attacker' | 'defender';
export const otherClanWarSide = (side: ClanWarSide): ClanWarSide => (side === 'attacker' ? 'defender' : 'attacker');

/**
 * How a war ended: one of the two castles fell, the 40 hours went by with both standing, or it was
 * called off because a third clan brought one of the castles down.
 */
export type ClanWarResult = ClanWarSide | 'held' | 'cancelled';

// --- Fighters --------------------------------------------------------------------------------------

/** A member counts as active when seen in this time: only active members weigh on a clan's size. */
export const CLAN_WAR_ACTIVE_MS = 7 * DAY;

const MIN_DEFENDERS = 3;

/**
 * The guards that come out to face a group: the first ones in the order the clan gave them, as many as
 * the attackers and never fewer than 3, besides those a spell adds. Their level does not matter.
 */
export const pickClanWarDefenders = <T>(guards: readonly T[], attackers: number, added = 0): T[] =>
	guards.slice(0, Math.max(MIN_DEFENDERS, attackers) + added);

// --- Assaults --------------------------------------------------------------------------------------

/** Time a Dinoz rests after each assault it makes, whichever the castle. */
export const CLAN_WAR_REST_MS = 10 * MINUTE;

/** A Dinoz that falls, attacking or defending, is out until the war ends. One merely sent away comes back sooner. */
export const isClanWarDinozOut = (dinoz: { fallen: boolean; recoversAt: Date | null }, now: Date) =>
	dinoz.fallen && !(dinoz.recoversAt && dinoz.recoversAt <= now);

/** Life points a Dinoz takes off the wall, whatever its level. A battering ram lets it strike twice. */
export const CLAN_WAR_WALL_DAMAGE = 10;

// --- Loot -----------------------------------------------------------------------------------------

/** Share of a castle's mana that breaking its whole wall brings out. The castle does not lose it. */
const BRICKS_LOOT = 0.05;
/** Share of its own mana that a castle loses when it falls. */
const FALL_LOOT = 0.05;

/** Mana an assault brings out of the bricks it breaks. It only reaches the attackers if the castle falls. */
export const clanWarBricksMana = (castle: { castleMana: number; maxLife: number }, damage: number) =>
	castle.castleMana * BRICKS_LOOT * (damage / castle.maxLife);

export interface ClanWarRaid {
	/** Life points a clan has taken off the castle, and the mana its assaults brought out. */
	damage: number;
	mana: number;
}

/**
 * What is taken from a fallen castle: each clan that besieged it gets the mana its own assaults brought out, and its
 * part of what the castle loses, by the damage it did.
 */
export function clanWarLoot(castleMana: number, raids: readonly ClanWarRaid[]): { lost: number; won: number[] } {
	const lost = castleMana * FALL_LOOT;
	const damage = raids.reduce((sum, raid) => sum + raid.damage, 0);
	return { lost, won: raids.map(raid => raid.mana + (lost * raid.damage) / damage) };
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
/** What the goblins who rebuild one ask for: the leaves and the fur alone. */
const HASTE_MATERIALS = CASTLE_MATERIALS.slice(0, 2);
/** Costs are set for a clan of this many active players and follow its size: everyone gives the same. */
const COST_PLAYERS = 10;
const COST_PLAYERS_MAX = 30;

export const CLAN_CASTLE_BUILD_GOLD = 8_000;
/** Gold for each point of mana of the clan that declares: the richer it is, the more its wars cost. */
const DECLARATION_GOLD_PER_MANA = 2.5;
const DECLARATION_GOLD_MIN = 5_000;
const DECLARATION_GOLD_MAX = 30_000;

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

/** An hour less to wait for a fallen castle: ten of them are worth a new one. */
export const clanCastleHasteCost = (activePlayers: number) =>
	costWorth(HASTE_MATERIALS, (CLAN_CASTLE_BUILD_GOLD * CLAN_CASTLE_HASTE_MS) / CLAN_CASTLE_REBUILD_MS, activePlayers);

export function clanWarDeclarationCost(ownMana: number, activePlayers: number): ClanWarCost {
	const gold = Math.max(DECLARATION_GOLD_MIN, Math.min(DECLARATION_GOLD_MAX, ownMana * DECLARATION_GOLD_PER_MANA));
	return costWorth(CASTLE_MATERIALS, gold, activePlayers);
}

/** Ingredients the King asks for: those found by fishing, picking, hunting and digging any day. */
const OFFERING_INGREDIENTS: readonly Ingredient[] = [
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
const OFFERING_SIZE = 3;
const OFFERING_GOLD = 6_000;

/** The King's offering of a day: the same three ingredients for every clan, each worth a third of its price. */
export function clanWarOffering(day: number, activePlayers: number): ClanWarCost {
	const left = [...OFFERING_INGREDIENTS];
	let seed = day;
	const chosen = Array.from({ length: OFFERING_SIZE }, () => {
		seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0;
		return left.splice(((seed >>> 8) ^ seed) % left.length, 1)[0];
	});
	return chosen.flatMap(ingredientId =>
		costWorth([{ ingredientId, quantity: 1 }], OFFERING_GOLD / OFFERING_SIZE, activePlayers)
	);
}

// --- Declaring ------------------------------------------------------------------------------------

/**
 * How many clans may have declared war on the same one at once. The mana wars set no limit: here two are enough for
 * nobody to be left without a rival, and keep several clans from feeding on the same one.
 */
export const CLAN_WAR_BESIEGERS = 2;

export interface ClanWarContender {
	clanId: number;
	honor: number;
	/** The castle is up: built, and not in ruins. */
	standing: boolean;
	protectedUntil: Date | null;
	/** Whether a war it declared is running, and how many that others declared on it. */
	declared: boolean;
	besiegers: number;
}

export type ClanWarDeclarationBlock =
	| 'phase'
	| 'sameClan'
	| 'ownCastle'
	| 'rivalCastle'
	| 'alreadyDeclared'
	| 'tooManyToday'
	| 'rivalBusy'
	| 'alreadyAtWar'
	| 'rivalProtected'
	| 'rivalHonor';

/** Why a clan cannot declare war on another now, or null when it can. */
export function clanWarDeclarationBlock(
	own: ClanWarContender,
	rival: ClanWarContender,
	context: { phase: ClanWarPhase; now: Date; atWarTogether: boolean; declaredToday: number }
): ClanWarDeclarationBlock | null {
	if (context.phase !== 'war') return 'phase';
	if (own.clanId === rival.clanId) return 'sameClan';
	if (!own.standing) return 'ownCastle';
	if (!rival.standing) return 'rivalCastle';
	if (own.declared) return 'alreadyDeclared';
	if (context.declaredToday >= CLAN_WAR_DECLARATIONS_A_DAY) return 'tooManyToday';
	if (context.atWarTogether) return 'alreadyAtWar';
	if (rival.besiegers >= CLAN_WAR_BESIEGERS) return 'rivalBusy';
	if (rival.protectedUntil && context.now < rival.protectedUntil) return 'rivalProtected';
	return rival.honor > own.honor + CLAN_WAR_HONOR_MARGIN ? 'rivalHonor' : null;
}
