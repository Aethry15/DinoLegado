import type { RaceEnum } from '../enums/Race.js';

export interface DemonShopOffer {
	id: number;
	raceId: RaceEnum;
	display: string;
	price: number;
	invoked: boolean;
	level: number;
	elements: {
		fire: number;
		wood: number;
		water: number;
		lightning: number;
		air: number;
	};
	skillIds: number[];
}

export interface DemonShopInventory {
	day: string;
	tickets: number;
	offers: DemonShopOffer[];
	sacrifice: DemonShopTrade | null;
	sacrificed: DemonShopTrade[];
}

export interface DemonShopTrade {
	id: number;
	name: string;
	level: number;
	price: number;
	version: number;
}

export type DemonShopRecovery = Pick<DemonShopInventory, 'tickets' | 'sacrificed'>;
