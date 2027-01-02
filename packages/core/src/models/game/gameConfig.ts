import { GameEventConfig } from './gameEvents.js';

export const INITIAL_GOLD = 1_000_000;
export const INITIAL_DAILY_TICKETS = 25;

export function getRenacerPrice(completedSpecialReincarnations: number): number {
	return Math.min(completedSpecialReincarnations + 1, 5) * 10_000;
}

export interface DinozConfig {
	maxLevel: number;
	maxQuantity: number;
	initialMaxLevel: number;
}

export interface ShopConfig {
	dinozNumber: number;
}

export interface WorldConfig {
	disableSwampMovementBlock: boolean;
	disableSwampFightRules: boolean;
	allowNewInterdojoEditions: boolean;
	clanChampionshipEnabled?: boolean;
	clanWarEnabled?: boolean;

	activeFeatures: string[];
}

export interface StarterItem {
	itemId: number;
	quantity: number;
}

export interface GeneralConfig {
	initialMoney: number;
	initialTreasureTicket: number;
	starterPack: StarterItem[];
	gameTimeZone: string;
}

export interface GameConfig {
	dinoz: DinozConfig;
	shop: ShopConfig;
	world: WorldConfig;
	general: GeneralConfig;
	events: GameEventConfig[];
}
