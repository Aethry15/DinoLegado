import type { DojoFightResume } from '@dinorpg/core/models/dojo/dojoFightResume.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { describe, expect, it } from 'vitest';

import { loadStoredSimulation, storeSimulation } from '../../src/utils/dojoSimulationStorage.js';

class MemoryStorage implements Storage {
	private data = new Map<string, string>();
	full = false;
	get length() {
		return this.data.size;
	}
	clear() {
		this.data.clear();
	}
	getItem(key: string) {
		return this.data.get(key) ?? null;
	}
	key(index: number) {
		return [...this.data.keys()][index] ?? null;
	}
	removeItem(key: string) {
		this.data.delete(key);
	}
	setItem(key: string, value: string) {
		if (this.full) throw new Error('QuotaExceededError');
		this.data.set(key, value);
	}
}

const fight = (id: string): DojoFightResume => ({
	id,
	fighters: [],
	history: [],
	result: true,
	seed: id,
	leftPlayer: null,
	rightPlayer: null,
	place: PlaceEnum.DOJO
});

describe('dojo simulation kept in the tab', () => {
	it('shows the same simulation again after a reload', () => {
		const storage = new MemoryStorage();
		storeSimulation('profile', fight('a'), storage);
		expect(loadStoredSimulation('profile', storage)?.id).toBe('a');
	});

	it('has nothing for a profile never simulated', () => {
		expect(loadStoredSimulation('other', new MemoryStorage())).toBeNull();
	});

	it('keeps only the newest simulation, so the tab never fills up', () => {
		const storage = new MemoryStorage();
		storage.setItem('unrelated', 'kept');
		storeSimulation('profile-a', fight('a'), storage);
		storeSimulation('profile-b', fight('b'), storage);
		expect(loadStoredSimulation('profile-a', storage)).toBeNull();
		expect(loadStoredSimulation('profile-b', storage)?.id).toBe('b');
		expect(storage.getItem('unrelated')).toBe('kept');
	});

	it('survives a full storage and a damaged entry', () => {
		const storage = new MemoryStorage();
		storage.full = true;
		expect(() => storeSimulation('profile', fight('a'), storage)).not.toThrow();
		storage.full = false;
		storage.setItem('dojoSimulation:profile', '{broken');
		expect(loadStoredSimulation('profile', storage)).toBeNull();
	});
});
