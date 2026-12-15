import { defineStore } from 'pinia';

/** Zone music preference, kept in this browser. */
export const musicStore = defineStore('musicStore', {
	state: () => ({
		enabled: true,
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
