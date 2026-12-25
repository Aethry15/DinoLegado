import { Action } from '@dinorpg/core/models/dinoz/dinozActions.js';
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import type { DinozStore } from '@dinorpg/core/models/store/dinozStore.js';
import type { AxiosRequestConfig } from 'axios';
import { defineStore } from 'pinia';

import { DinozService } from '../services/dinoz.service.js';

let dinozMenuRefreshPromise: Promise<void> | null = null;
let lastDinozMenuRefreshAt = 0;
const DINOZ_MENU_REFRESH_TTL_MS = 10_000;

// Order of requests and local changes: an answer asked for before the latest known state of a Dinoz is outdated.
let revision = 0;
const knownRevisions = new Map<number, number>();
const isOutdated = (dinozId: number, askedAt: number) => (knownRevisions.get(dinozId) ?? 0) > askedAt;

export const dinozStore = defineStore('dinozStore', {
	state: (): DinozStore => ({
		dinozList: [],
		currentDinozId: undefined,
		isHydrated: false
	}),
	getters: {
		getDinozList: (state: DinozStore) => state.dinozList,
		getDinoz: (state: DinozStore) => {
			return (dinozId: number) => state.dinozList?.find((dinoz: DinozFiche) => dinoz.id === dinozId);
		},
		getCurrentDinozId: (state: DinozStore) => state.currentDinozId
	},
	actions: {
		setDinoz(dinoz: DinozFiche): void {
			const index = this.dinozList.findIndex(current => current.id === dinoz.id);
			if (index === -1) {
				this.dinozList = [...this.dinozList, dinoz];
				return;
			}
			this.dinozList = this.dinozList.map(current => (current.id === dinoz.id ? dinoz : current));
		},
		/** Call it before asking the server for a fiche, and give the result to `receiveFiche`. */
		startFicheRequest(): number {
			return ++revision;
		},
		/** Stores a fiche from the server, unless something newer is already known. Returns whether it was stored. */
		receiveFiche(dinoz: DinozFiche, askedAt: number): boolean {
			if (isOutdated(dinoz.id, askedAt)) return false;
			knownRevisions.set(dinoz.id, askedAt);
			this.setDinoz(dinoz);
			return true;
		},
		/** The server confirmed a mission step: drop what is no longer true until the new fiche arrives. */
		settleMissionStep(dinozId: number, completed: boolean): void {
			const dinoz = this.getDinoz(dinozId);
			if (!dinoz?.currentMission) return;
			knownRevisions.set(dinozId, ++revision);
			this.setDinoz({ ...dinoz, currentMission: completed ? null : { ...dinoz.currentMission, currentGoal: null } });
		},
		/** The Dinoz arrived somewhere after a won fight: its place goal and its kill count may have changed. */
		settleMissionOnArrival(dinozId: number, places: number[]): void {
			const dinoz = this.getDinoz(dinozId);
			if (!dinoz) return;
			knownRevisions.set(dinozId, ++revision);
			// The mission buttons belong to the place it left.
			this.setDinoz({ ...dinoz, actions: dinoz.actions?.filter(action => action.name !== Action.MISSION) });
			const goal = dinoz.currentMission?.currentGoal;
			if (goal?.type === 'KILL' || (goal?.type === 'AT' && goal.place !== null && places.includes(goal.place))) {
				this.settleMissionStep(dinozId, false);
			}
		},
		setDinozList(dinozList: DinozFiche[]): void {
			this.dinozList = [...dinozList];
		},
		removeDinoz(dinozId: number): void {
			this.dinozList = this.dinozList.filter(dinoz => dinoz.id !== dinozId);
			if (this.currentDinozId === dinozId) this.currentDinozId = undefined;
		},
		async refreshDinozMenu(config?: AxiosRequestConfig, options: { force?: boolean } = {}): Promise<void> {
			const now = Date.now();
			if (!options.force && now - lastDinozMenuRefreshAt < DINOZ_MENU_REFRESH_TTL_MS) {
				return;
			}
			if (dinozMenuRefreshPromise) {
				return dinozMenuRefreshPromise;
			}
			const askedAt = ++revision;
			dinozMenuRefreshPromise = DinozService.getDinozMenu(config)
				.then(dinozList => {
					this.setDinozList(
						dinozList.map(dinoz => (isOutdated(dinoz.id, askedAt) ? (this.getDinoz(dinoz.id) ?? dinoz) : dinoz))
					);
					lastDinozMenuRefreshAt = Date.now();
				})
				.finally(() => {
					dinozMenuRefreshPromise = null;
				});
			return dinozMenuRefreshPromise;
		},
		setCurrentDinozId(dinozId: number): void {
			this.currentDinozId = dinozId;
		},
		clearDinoz() {
			this.dinozList = [];
			this.currentDinozId = undefined;
			this.isHydrated = false;
		}
	},
	persist: {
		storage: window.localStorage
	}
});
