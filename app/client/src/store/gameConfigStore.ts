import { type ActiveGameEvent, GameTheme } from '@dinorpg/core/models/game/gameEvents.js';
import { defineStore } from 'pinia';

import { ConfigService } from '../services/config.service';

export const gameConfigStore = defineStore('gameConfig', {
	state: () => ({
		theme: GameTheme.DEFAULT,
		activeEvents: [] as ActiveGameEvent[],
		isEventLockActive: false,
		clanChampionshipEnabled: false,
		clanWarEnabled: false,
		clanWarStartAt: null as string | null
	}),
	actions: {
		async load(): Promise<void> {
			try {
				const config = await ConfigService.get();
				this.theme = config.appearance.theme;
				this.activeEvents = config.activeEvents;
				this.isEventLockActive = config.isEventLockActive;
				this.clanChampionshipEnabled = config.clanChampionshipEnabled === true;
				this.clanWarEnabled = config.clanWarEnabled === true;
				this.clanWarStartAt = config.clanWarStartAt ?? null;
			} catch {
				this.theme = GameTheme.DEFAULT;
				this.activeEvents = [];
				this.isEventLockActive = false;
				this.clanChampionshipEnabled = false;
				this.clanWarEnabled = false;
				this.clanWarStartAt = null;
			}
		},
		/** For whoever shows the time left until the clan war: it may have been announced, or moved, since the page opened. */
		async refreshClanWarStart(): Promise<void> {
			this.clanWarStartAt = (await ConfigService.get()).clanWarStartAt ?? null;
		}
	}
});
