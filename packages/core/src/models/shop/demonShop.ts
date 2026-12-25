import type { RaceEnum } from '../enums/Race.js';

/** Days a sacrificed Dinoz can be recovered before it is deleted for good. */
export const DEMON_CEMETERY_DAYS = 30;
/** Hours a recovered Dinoz has to wait before it can be sacrificed again. */
export const DEMON_SACRIFICE_WAIT_HOURS = 48;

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
	/** Only for a sacrificed Dinoz: when it is deleted for good. */
	deletedAt?: string;
	/** Only while a recovered Dinoz has to wait: when it can be sacrificed again. */
	sacrificeAt?: string;
}

export type DemonShopRecovery = Pick<DemonShopInventory, 'tickets' | 'sacrificed'>;
