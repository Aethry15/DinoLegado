import type { ClanCastleWork } from './clanCastleWorks.js';
import type { ClanHeroicAction } from './clanHeroics.js';
import type { ClanSpell, ClanSpellBlock } from './clanSpells.js';
import type { ClanWarCost, ClanWarDeclarationBlock, ClanWarPhase } from './clanWar.js';
import type { ClanWarAllianceBlock } from './clanWarTurnout.js';

/** The war tab of a clan's page, as sent by the server. Dates are ISO strings. */
export interface ClanWarView {
	serverTime: string;
	season: ClanWarSeasonView;
	/** Every clan with a castle, the one with the most mana first. */
	ranking: ClanWarRankingRow[];
	castle: ClanCastleView | null;
	allies: { clanId: number; name: string }[];
	/** The running wars first, then the latest ones. */
	wars: ClanWarSummary[];
	/** Only for the clan's own members. */
	member: ClanWarMemberView | null;
}

export interface ClanWarSeasonView {
	startAt: string;
	truceEndAt: string;
	finalAt: string;
	endAt: string;
	phase: ClanWarPhase;
}

export interface ClanWarRankingRow {
	rank: number;
	clanId: number;
	name: string;
	mana: number;
	standing: boolean;
	/** For those who may declare a war: what it costs, and why not when it is not possible. */
	declaration?: { cost: ClanWarCost; blocked: ClanWarDeclarationBlock | null };
	/** For those who may choose the allies, during the truce: why not when it is not possible. */
	alliance?: ClanWarAllianceBlock | 'asked' | 'open';
}

export interface ClanCastleView {
	life: number;
	maxLife: number;
	/** 1 when painted red and 2 when painted black. */
	color: number;
	castleMana: number;
	savedMana: number;
	rebuildAt: string | null;
	protectedUntil: string | null;
	/** Where it stands: only for the clan's own members. */
	placeId: number | null;
}

export interface ClanWarSideSummary {
	damage: number;
	mana: number;
	/** Dinoz it has attacked with. */
	dinoz: number;
}

export interface ClanWarAssaultView {
	id: number;
	archiveId: string;
	at: string;
	own: boolean;
	won: boolean;
	leader: string;
	attackers: number;
	defenders: number;
	damage: number;
	mana: number;
	/** Heroic action the defenders carried out. */
	heroic: ClanHeroicAction | null;
}

export interface ClanWarSummary {
	id: number;
	rivalId: number;
	rivalName: string;
	/** Whether this clan declared the war. */
	declared: boolean;
	endAt: string;
	outcome: 'running' | 'won' | 'lost' | 'held' | 'cancelled';
	own: ClanWarSideSummary;
	rival: ClanWarSideSummary;
	/** While it runs, for the clan's own members. */
	siege?: {
		castleLife: number;
		castleMaxLife: number;
		/** Where the rival castle stands, once a member has found it. */
		placeId: number | null;
		assaults: ClanWarAssaultView[];
	};
}

/** Members who take part in a day, and what the clan makes with them. */
export interface ClanWarTurnoutView {
	players: number;
	/** How many it takes to make it all. */
	members: number;
	mana: number;
	maxMana: number;
	/** Whether the viewer has taken part today, and on how many days so far. */
	played: boolean;
	days: number;
	prizeDays: number;
}

export interface ClanWarAllyView {
	clanId: number;
	name: string;
	life: number;
	maxLife: number;
	/** Where the castle stands, or null while it lies in ruins. */
	placeId: number | null;
	/** What the shared cauldron gives each clan tonight, so far. */
	cauldron: number;
	maxCauldron: number;
	/** Life points this clan has given back to its wall today. */
	repaired: number;
	maxRepaired: number;
}

export interface ClanCastleWorkView {
	work: ClanCastleWork;
	level: number;
	/** The next level, unless the line is complete. */
	next: { cost: ClanWarCost; ms: number } | null;
	/** When that next level will be ready, once it is under way. */
	readyAt: string | null;
}

export interface ClanSpellView {
	spell: ClanSpell;
	gold: number;
	/** Lasts for a time; the others are used up by an assault. */
	lasting: boolean;
	/** When it ends, if that is before the season does. */
	until: string | null;
	/** How many of them the castle holds. */
	held: number;
	blocked: ClanSpellBlock | null;
}

export type ClanWarGuardBlock = 'dead' | 'busy' | 'elsewhere';

export interface ClanWarDinozView {
	dinozId: number;
	name: string;
	display: string;
	level: number;
	userName: string;
}

export interface ClanWarMemberView {
	/** Joined before the wars began: the only ones who may fight. */
	takesPart: boolean;
	canManage: boolean;
	castleCost: ClanWarCost;
	turnout: ClanWarTurnoutView;
	allies: ClanWarAllyView[];
	/** Clans waiting for an answer to become allies. */
	allianceRequests: { clanId: number; name: string }[];
	recipe: { cost: ClanWarCost; mana: number; done: boolean };
	/** Morale of the castle's defenders, out of 100. */
	morale: number;
	/** What each defence adds to it. */
	moraleGain: number;
	/** Works of the castle, one row for each line. */
	works: ClanCastleWorkView[];
	spells: ClanSpellView[];
	/** Ingredients the clan holds, by id. */
	treasure: Record<number, number>;
	/** In the order they come out to defend, with the clans whose war has already felled them. */
	guards: (ClanWarDinozView & { life: number; maxLife: number; mine: boolean; fallenAgainst: string[] })[];
	/** The viewer's Dinoz that are not guards yet. */
	candidates: (Omit<ClanWarDinozView, 'userName'> & { blocked?: ClanWarGuardBlock })[];
	/** The viewer's Dinoz that already fight in a running war. */
	fighters: {
		warId: number;
		dinozId: number;
		name: string;
		fallen: boolean;
		/** When it will fight again, if it was only sent away. */
		recoversAt: string | null;
		/** When it may attack again, or null when it already can. */
		restsUntil: string | null;
	}[];
}
