import type { DojoFightResume } from '@dinorpg/core/models/dojo/dojoFightResume.js';

const PREFIX = 'dojoSimulation:';

/**
 * The last simulation seen of each profile stays in the tab (sessionStorage): reloading the page shows it again
 * without asking the server. Only one is kept, the newest, so the tab never fills up.
 */
export function loadStoredSimulation(profileId: string, storage: Storage = sessionStorage): DojoFightResume | null {
	try {
		const raw = storage.getItem(PREFIX + profileId);
		return raw ? (JSON.parse(raw) as DojoFightResume) : null;
	} catch {
		return null;
	}
}

export function storeSimulation(profileId: string, fight: DojoFightResume, storage: Storage = sessionStorage) {
	try {
		for (let i = storage.length - 1; i >= 0; i--) {
			const key = storage.key(i);
			if (key?.startsWith(PREFIX)) storage.removeItem(key);
		}
		storage.setItem(PREFIX + profileId, JSON.stringify(fight));
	} catch {
		// A full or disabled storage only means the next reload asks the server again.
	}
}
