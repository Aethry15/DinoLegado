import type { ClanCastleWork } from './clanCastleWorks.js';
import type { ClanHeroicAction } from './clanHeroics.js';
import type { ClanSpell, ClanSpellBlock } from './clanSpells.js';
import type { ClanWarCost, ClanWarDeclarationBlock, ClanWarHonor, ClanWarPhase } from './clanWar.js';

/** The war tab of a clan's page, as sent by the server. Dates are ISO strings. */
export interface ClanWarView {
	serverTime: string;
	season: ClanWarSeasonView;
	/** Every clan with a castle, the one with the most mana first. */
	ranking: ClanWarRankingRow[];
	castle: ClanCastleView | null;
	/** The running wars first, then the latest ones. */
	wars: ClanWarSummary[];
	/** Only for the clan's own members. */
	member: ClanWarMemberView | null;
}

export interface ClanWarSeasonView {
	startAt: string;
	truceEndAt: string;
	endAt: string;
	phase: ClanWarPhase;
}

export interface ClanWarRankingRow {
	rank: number;
	clanId: number;
	name: string;
	mana: number;
	honor: number;
	standing: boolean;
	/** For those who may declare a war: what it does to the honor, and why not when it is not possible. */
	declaration?: { honor: ClanWarHonor; blocked: ClanWarDeclarationBlock | null };
}

export interface ClanCastleView {
	life: number;
	maxLife: number;
	/** 1 when painted red and 2 when painted black. */
	color: number;
	mana: number;
	honor: number;
	/** It lies in ruins until the clan pays for it again and, from then on, until it is rebuilt. */
	inRuins: boolean;
	rebuildAt: string | null;
	protectedUntil: string | null;
	/** Where it stands: only for the clan's own members. */
	placeId: number | null;
}

export interface ClanWarSideSummary {
	damage: number;
	/** What its assaults have brought out so far or, once the war is over, what it took. */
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
	/** When the first assault may be made, while it has to wait. */
	opensAt: string | null;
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

/** The King's offering of the day. */
export interface ClanWarOfferingView {
	cost: ClanWarCost;
	/** What it adds to the honor, up to its limit. */
	honor: number;
	done: boolean;
	/** Share of the mana the King will take tonight if nobody brings it. Zero while he lets it pass. */
	toll: number;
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
	/** What raising the castle costs, the first time and each time it falls. */
	castleCost: ClanWarCost;
	/** What an hour less of rebuilding costs. */
	hasteCost: ClanWarCost;
	/** What declaring a war costs, whoever the rival is. */
	declarationCost: ClanWarCost;
	offering: ClanWarOfferingView;
	/** Days the viewer has taken part in, and how many the prize asks for. */
	days: number;
	prizeDays: number;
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
