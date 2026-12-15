import { defineStore } from 'pinia';

/** Zone music preference, kept in this browser. Muted until the player turns it on. */
export const musicStore = defineStore('musicStore', {
	state: () => ({
		enabled: false,
		volume: 0.6
	}),
	actions: {
		toggle(): void {
			this.enabled = !this.enabled;
		}
	},
	persist: {
		storage: window.localStorage
	}
});
