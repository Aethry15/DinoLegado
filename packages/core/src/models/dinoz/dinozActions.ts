/**
 * This file contains code derived from or adapted from:
 * Eternaltwin DinoRPG
 * Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/core/src/models/dinoz/ActionList.mts
 *
 * Copyright in the original contributions remains with the respective
 * authors and contributors.
 *
 * Modified by DinoRPG Remastered contributors from 2026-02-09 through 2026-08-04.
 * See NOTICE.md and the Git history for provenance and modification details.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { GatherType } from '../enums/GatherType.js';

export enum Action {
	FIGHT = 'fight',
	FOLLOW = 'follow',
	UNFOLLOW = 'unfollow',
	CHANGE_LEADER = 'change_leader',
	DISBAND = 'disband',
	SHOP = 'shop',
	ITINERANTSHOP = 'itinerant_shop',
	LEVEL_UP = 'levelup',
	NPC = 'npc',
	RESURRECT = 'resurrect',
	MISSION = 'mission',
	DIG = 'dig',
	CONCENTRATE = 'concentrate',
	STOP_CONCEN = 'stop_concen',
	ENTER_PORTAL = 'enter_portal',
	/** Puerta de Caushemesh (MT actions.xml: stop_union, enter_door). */
	STOP_UNION = 'stop_union',
	ENTER_DOOR = 'enter_door',
	MARKET = 'market',
	FISH = 'fish',
	CUEILLE = 'cueille',
	ENERGY = 'energy',
	HUNT = 'hunt',
	SEEK = 'seek',
	ANNIV = 'anniv',
	PARTY = 'party',
	DAILY = 'daily',
	XMAS = 'xmas',
	TICTAC = 'tictac',
	IRMA = 'irma',
	IRMAS = 'irmas',
	IRMA5 = 'irma5',
	IRMAS5 = 'irmas5',
	ACTION = 'action',
	CONGEL = 'congel',
	STOP_CONGEL = 'stop_congel',
	REST = 'rest',
	STOP_REST = 'stop_rest',
	REINCARNATION = 'reincarnation',
	FB_TOURNAMENT = 'fb_tournament',
	BIOSHA = 'biosha',
	CEF = 'CEF',
	TOWER_ATTACK = 'tower_attack',
	TOWER_DEFEND = 'tower_defend',
	STOP_DEFEND_TOWER = 'stop_defend_tower',
	/** Clan war (MT actions.xml: castle_attack, castle_defend, castle_sdefend), and mending an ally's wall. */
	CASTLE_ATTACK = 'castle_attack',
	CASTLE_DEFEND = 'castle_defend',
	STOP_DEFEND_CASTLE = 'castle_sdefend',
	CASTLE_REPAIR = 'castle_repair',
	DEFENDING_DEVOURER = 'defending_devourer',
	BUILD_DOJO = 'build_dojo',
	DUNGEON_ENTER = 'dungeon_enter',
	DUNGEON = 'dungeon',
	CLAN_ACTION = 'clan_action',
	/** The same collective work, ten contributions at once (actions of the Dinoz, then Potions of the Bruja Lola). */
	CLAN_ACTION_BATCH = 'clan_action_batch',
	/** Chest of an NPC's mission list completed by the account: `prop` is the group, `label` the NPC's name. */
	NPC_MISSION_CHEST = 'npc_mission_chest',
	DEMON_SHOP = 'demon_shop',
	/** Nimbao infiltration: `prop` is the sneak key. */
	SNEAK = 'sneak',
	/** La mina de las Minas de Coral: elegir zona, o ver la jornada en curso. */
	MINE = 'mine'
}

/** Potions of the Bruja Lola used at once by the x5 option, per Dinoz. */
export const IRMA_BATCH = 5;

/** Contributions to a collective work (the bricks of the clinic) made at once by the x10 option. */
export const CLAN_ACTION_BATCH = 10;

export type ClanActionBatchPlan = {
	/** Contributions that will be made: ten, or fewer if the work needs fewer to be finished. */
	contributions: number;
	/** Potions of the Bruja Lola that will be used. */
	potions: number;
	/** The Dinoz once the contributions are made. */
	fight: boolean;
	gather: boolean;
	remaining: number;
};

/**
 * The x10 option does what ten clicks in a row would do, in one go. Each contribution uses the action of
 * the Dinoz; when it has none left, a stored action is used (the hourglass of the x5 potions) and then a
 * Potion of the Bruja Lola, which gives it back. After each contribution a stored action takes over at
 * once, as after a single contribution (useStoredAction).
 */
export function planClanActionBatch(
	dinoz: { fight: boolean; gather: boolean; remaining: number },
	contributions: number
): ClanActionBatchPlan {
	let { fight, gather, remaining } = dinoz;
	let potions = 0;
	for (let i = 0; i < contributions; i++) {
		if (!fight) {
			if (remaining > 0) remaining--;
			else potions++;
			fight = true;
			gather = true;
		}
		fight = false;
		if (remaining > 0) {
			remaining--;
			fight = true;
			gather = true;
		}
	}
	return { contributions, potions, fight, gather, remaining };
}

export interface ActionFiche {
	name: Action | GatherType;
	imgName: string;
	confirm?: boolean;
	confirmMessageKey?: string;
	prop?: number | string;
	label?: string;
	special?: boolean;
	forDinoz?: number;
	/**
	 * Phase depuis laquelle reprendre un dialogue.
	 * UtilisÃ© notamment pour les continuations
	 * post-combat.
	 */
	dialogPhaseId?: string;
	clanAction?: {
		clanId: number;
		actionKey: string;
		progress: number;
		total: number;
		percentage: number;
		completed: boolean;
		/** Only on CLAN_ACTION_BATCH: what the ten contributions will cost. */
		batch?: ClanActionBatchPlan;
	};
}

export const actionList: Readonly<Record<Action, ActionFiche>> = {
	[Action.FIGHT]: {
		name: Action.FIGHT,
		imgName: 'act_fight'
	},
	[Action.FOLLOW]: {
		name: Action.FOLLOW,
		imgName: 'act_follow'
	},
	[Action.UNFOLLOW]: {
		name: Action.UNFOLLOW,
		imgName: 'act_follow_stop'
	},
	[Action.CHANGE_LEADER]: {
		name: Action.CHANGE_LEADER,
		imgName: 'act_leader'
	},
	[Action.DISBAND]: {
		name: Action.DISBAND,
		imgName: 'act_follow_stop',
		confirm: true
	},
	[Action.SHOP]: {
		name: Action.SHOP,
		imgName: 'act_shop'
	},
	[Action.ITINERANTSHOP]: {
		name: Action.ITINERANTSHOP,
		imgName: 'act_shop'
	},
	[Action.LEVEL_UP]: {
		name: Action.LEVEL_UP,
		imgName: 'act_levelup'
	},
	[Action.NPC]: {
		name: Action.NPC,
		imgName: 'act_talk'
	},
	[Action.RESURRECT]: {
		name: Action.RESURRECT,
		imgName: 'act_resurrect'
	},
	[Action.MISSION]: {
		name: Action.MISSION,
		imgName: 'act_mission'
	},
	[Action.DIG]: {
		name: Action.DIG,
		imgName: 'act_dig',
		confirm: true
	},
	[Action.CONCENTRATE]: {
		name: Action.CONCENTRATE,
		imgName: 'act_default'
	},
	[Action.STOP_CONCEN]: {
		name: Action.STOP_CONCEN,
		imgName: 'act_default',
		confirm: true,
		confirmMessageKey: 'action.confirm.stop_concen'
	},
	[Action.ENTER_PORTAL]: {
		name: Action.ENTER_PORTAL,
		imgName: 'act_default',
		confirm: true,
		confirmMessageKey: 'action.confirm.enter_portal'
	},
	[Action.STOP_UNION]: {
		name: Action.STOP_UNION,
		imgName: 'act_default',
		confirm: true,
		confirmMessageKey: 'action.confirm.stop_union'
	},
	[Action.ENTER_DOOR]: {
		name: Action.ENTER_DOOR,
		imgName: 'act_default',
		confirm: true,
		confirmMessageKey: 'action.confirm.enter_door'
	},
	[Action.MARKET]: {
		name: Action.MARKET,
		imgName: 'act_market'
	},
	[Action.FISH]: {
		name: Action.FISH,
		imgName: 'act_fish'
	},
	[Action.CUEILLE]: {
		name: Action.CUEILLE,
		imgName: 'act_cueille'
	},
	[Action.ENERGY]: {
		name: Action.ENERGY,
		imgName: 'act_energy'
	},
	[Action.HUNT]: {
		name: Action.HUNT,
		imgName: 'act_hunt'
	},
	[Action.SEEK]: {
		name: Action.SEEK,
		imgName: 'act_seek'
	},
	[Action.ANNIV]: {
		name: Action.ANNIV,
		imgName: 'act_gather'
	},
	[Action.PARTY]: {
		name: Action.PARTY,
		imgName: 'act_gather'
	},
	[Action.DAILY]: {
		name: Action.DAILY,
		imgName: 'act_gather'
	},
	[Action.XMAS]: {
		name: Action.XMAS,
		imgName: 'act_gather'
	},
	[Action.TICTAC]: {
		name: Action.TICTAC,
		imgName: 'act_gather'
	},
	[Action.IRMA]: {
		name: Action.IRMA,
		imgName: 'act_irma'
	},
	[Action.IRMAS]: {
		name: Action.IRMAS,
		imgName: 'act_irmas'
	},
	[Action.IRMA5]: {
		name: Action.IRMA5,
		imgName: 'act_irma'
	},
	[Action.IRMAS5]: {
		name: Action.IRMAS5,
		imgName: 'act_irmas'
	},
	[Action.ACTION]: {
		name: Action.ACTION,
		imgName: 'act_action'
	},
	[Action.CONGEL]: {
		name: Action.CONGEL,
		imgName: 'act_congel',
		confirm: true
	},
	[Action.STOP_CONGEL]: {
		name: Action.STOP_CONGEL,
		imgName: 'act_stop_congel',
		confirm: true
	},
	[Action.REST]: {
		name: Action.REST,
		imgName: 'act_rest'
	},
	[Action.STOP_REST]: {
		name: Action.STOP_REST,
		imgName: 'act_stop_rest'
	},
	[Action.REINCARNATION]: {
		name: Action.REINCARNATION,
		imgName: 'act_resurrect'
	},
	[Action.FB_TOURNAMENT]: {
		name: Action.FB_TOURNAMENT,
		imgName: 'act_tournament'
	},
	[Action.BIOSHA]: {
		name: Action.BIOSHA,
		imgName: 'act_defi'
	},
	[Action.CEF]: {
		name: Action.CEF,
		imgName: 'act_train'
	},
	[Action.DEMON_SHOP]: {
		name: Action.DEMON_SHOP,
		imgName: 'act_treasure'
	},
	[Action.SNEAK]: {
		name: Action.SNEAK,
		imgName: 'act_explore'
	},
	[Action.NPC_MISSION_CHEST]: {
		name: Action.NPC_MISSION_CHEST,
		imgName: 'act_treasure'
	},
	[Action.TOWER_ATTACK]: {
		name: Action.TOWER_ATTACK,
		imgName: 'act_defi',
		confirm: true,
		confirmMessageKey: 'action.confirm.tower_attack'
	},
	[Action.TOWER_DEFEND]: {
		name: Action.TOWER_DEFEND,
		imgName: 'act_castle'
	},
	[Action.STOP_DEFEND_TOWER]: {
		name: Action.STOP_DEFEND_TOWER,
		imgName: 'act_castle_sdefend',
		confirm: true,
		confirmMessageKey: 'action.confirm.stop_defend_tower'
	},
	[Action.DEFENDING_DEVOURER]: {
		name: Action.DEFENDING_DEVOURER,
		imgName: 'act_castle_defend'
	},
	[Action.CASTLE_ATTACK]: {
		name: Action.CASTLE_ATTACK,
		imgName: 'act_castle',
		confirm: true,
		confirmMessageKey: 'action.confirm.castle_attack'
	},
	[Action.CASTLE_DEFEND]: {
		name: Action.CASTLE_DEFEND,
		imgName: 'act_castle_defend'
	},
	[Action.STOP_DEFEND_CASTLE]: {
		name: Action.STOP_DEFEND_CASTLE,
		imgName: 'act_castle_sdefend'
	},
	[Action.CASTLE_REPAIR]: {
		name: Action.CASTLE_REPAIR,
		imgName: 'act_construct'
	},
	[Action.BUILD_DOJO]: {
		name: Action.BUILD_DOJO,
		imgName: 'act_dojo'
	},
	[Action.DUNGEON_ENTER]: {
		name: Action.DUNGEON_ENTER,
		imgName: 'act_train',
		confirm: true,
		confirmMessageKey: 'action.description.dungeon_enter'
	},
	[Action.DUNGEON]: {
		name: Action.DUNGEON,
		imgName: 'act_train'
	},
	[Action.CLAN_ACTION]: {
		name: Action.CLAN_ACTION,
		imgName: 'act_construct',
		confirm: true,
		confirmMessageKey: 'action.clanAction.confirm'
	},
	[Action.CLAN_ACTION_BATCH]: {
		name: Action.CLAN_ACTION_BATCH,
		imgName: 'act_construct',
		confirm: true,
		confirmMessageKey: 'action.clanAction.confirmBatch'
	},
	[Action.MINE]: {
		name: Action.MINE,
		imgName: 'act_explore'
	}
};
