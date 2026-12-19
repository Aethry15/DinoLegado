import type { DojoFightResume } from '@dinorpg/core/models/dojo/dojoFightResume.js';

import { DOJO_SIMULATION_COOLDOWN_MS } from '@dinorpg/core/models/dojo/constants.js';

type StoredSimulation = DojoFightResume & { readyAt?: number };

export function remainingSeconds(readyAt = 0, now = Date.now()) {
	return Math.ceil(Math.max(0, Math.min(DOJO_SIMULATION_COOLDOWN_MS, readyAt - now)) / 1000);
}

const PREFIX = 'dojoSimulation:';

/**
 * The last simulation seen of each profile stays in the tab (sessionStorage): reloading the page shows it again
 * without asking the server. Only one is kept, the newest, so the tab never fills up.
 */
export function loadStoredSimulation(profileId: string, storage?: Storage): StoredSimulation | null {
	try {
		storage ??= sessionStorage;
		const raw = storage.getItem(PREFIX + profileId);
		const value = raw ? JSON.parse(raw) : null;
		return Array.isArray(value?.fighters) && Array.isArray(value?.history) ? value : null;
	} catch {
		return null;
	}
}

export function storeSimulation(profileId: string, fight: DojoFightResume, storage?: Storage) {
	try {
		storage ??= sessionStorage;
		for (let i = storage.length - 1; i >= 0; i--) {
			const key = storage.key(i);
			if (key?.startsWith(PREFIX)) storage.removeItem(key);
		}
		storage.setItem(
			PREFIX + profileId,
			JSON.stringify({ ...fight, readyAt: Date.now() + DOJO_SIMULATION_COOLDOWN_MS })
		);
	} catch {
		// A full or disabled storage only means the next reload asks the server again.
	}
}
