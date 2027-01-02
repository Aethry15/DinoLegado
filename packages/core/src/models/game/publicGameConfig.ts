import { type ActiveGameEvent, GameTheme } from './gameEvents.js';

export type PublicBrandVariant = 'classic' | 'christmas' | 'halloween' | 'war' | 'anniversary';

export interface PublicBrandConfig {
	variant: PublicBrandVariant;
}

export interface PublicGameAppearanceConfig {
	theme: GameTheme;
}

export interface PublicGameConfig {
	appearance: PublicGameAppearanceConfig;
	activeEvents: ActiveGameEvent[];
	isEventLockActive: boolean;
	clanChampionshipEnabled?: boolean;
	clanWarEnabled?: boolean;
	/** When the clan war already announced starts, until the news that opens it is out; null while there is none. */
	clanWarStartAt?: string | null;
}
