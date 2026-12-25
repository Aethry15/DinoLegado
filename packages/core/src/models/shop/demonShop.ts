import type { RaceEnum } from '../enums/Race.js';

export interface DemonShopDino {
	raceId: RaceEnum;
	display: string;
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

export interface DemonShopOffer extends DemonShopDino {
	id: number;
	price: number;
	invoked: boolean;
}

export interface DemonShopInventory {
	day: string;
	tickets: number;
	offers: DemonShopOffer[];
	sacrifice: DemonShopTrade | null;
	sacrificed: DemonShopTrade[];
}

export interface DemonShopTrade extends DemonShopDino {
	id: number;
	name: string;
	life: number;
	maxLife: number;
	price: number;
	version: number;
}

export type DemonShopRecovery = Pick<DemonShopInventory, 'tickets' | 'sacrificed'>;
