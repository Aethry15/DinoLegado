import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { userStore } from '../../src/store/userStore.js';

describe('userStore keepSeedReincarnation', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	it('initializes the reincarnation counters at zero', () => {
		const store = userStore();
		expect(store.keepSeedReincarnationCount).toBe(0);
		expect(store.classicReincarnationCount).toBe(0);
	});

	it('loads both reincarnation counters from user data', () => {
		const store = userStore();
		store.setUser({
			id: 'user-1',
			name: 'TestUser',
			role: 'PLAYER',
			gold: 1000,
			treasureTicket: 0,
			dinoz: [],
			maxDinoz: 18,
			rewards: [],
			discoveredSkills: [],
			clanId: null,
			dojoId: null,
			gameRules: {
				currentVersion: 1,
				acceptedVersion: 1,
				acceptedAt: null,
				required: false
			},
			keepSeedReincarnationCount: 3,
			classicReincarnationCount: 7
		});

		expect(store.keepSeedReincarnationCount).toBe(3);
		expect(store.classicReincarnationCount).toBe(7);
	});

	it('keeps counting special reincarnations beyond the former limit', () => {
		const store = userStore();
		store.setUser({
			id: 'user-1',
			name: 'TestUser',
			role: 'PLAYER',
			gold: 1000,
			treasureTicket: 0,
			dinoz: [],
			maxDinoz: 18,
			rewards: [],
			discoveredSkills: [],
			clanId: null,
			dojoId: null,
			gameRules: {
				currentVersion: 1,
				acceptedVersion: 1,
				acceptedAt: null,
				required: false
			},
			keepSeedReincarnationCount: 6,
			classicReincarnationCount: 0
		});

		expect(store.keepSeedReincarnationCount).toBe(6);
		store.incrementKeepSeedReincarnationCount();
		expect(store.keepSeedReincarnationCount).toBe(7);
	});

	it('increments the keepSeed count via incrementKeepSeedReincarnationCount', () => {
		const store = userStore();
		expect(store.keepSeedReincarnationCount).toBe(0);
		store.incrementKeepSeedReincarnationCount();
		expect(store.keepSeedReincarnationCount).toBe(1);
	});

	it('increments the classic count via incrementClassicReincarnationCount', () => {
		const store = userStore();
		expect(store.classicReincarnationCount).toBe(0);
		store.incrementClassicReincarnationCount();
		expect(store.classicReincarnationCount).toBe(1);
	});
});
