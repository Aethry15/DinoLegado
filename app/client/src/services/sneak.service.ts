import type { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import type { SneakCheckpoint, SneakMove } from '@dinorpg/core/models/sneak/sneakLevel.js';

import { api, API_BASE } from '../utils/http';

export interface SneakRunResponse {
	sneak: string;
	checkpoint: SneakCheckpoint;
}

/** Nimbao infiltrations: the server replays every route the client reports. */
export const SneakService = {
	get(dinozId: number): Promise<{ run: SneakRunResponse | null }> {
		return api.get<{ run: SneakRunResponse | null }>(`/dinoz/sneak/${dinozId}`);
	},
	start(dinozId: number, sneak: string): Promise<SneakRunResponse> {
		return api.post<SneakRunResponse>(`/dinoz/sneak/${dinozId}/start`, { sneak });
	},
	caught(dinozId: number, tick: number, moves: SneakMove[], autoReequip = false): Promise<FightResult> {
		return api.post<FightResult>(`/dinoz/sneak/${dinozId}/caught`, { tick, moves, autoReequip });
	},
	/** Keeps the position in the level. With keepalive the request outlives the page (closing the tab). */
	save(
		dinozId: number,
		tick: number,
		moves: SneakMove[],
		keepalive = false
	): Promise<{ saved: boolean; checkpoint: SneakCheckpoint } | null> {
		if (keepalive) {
			void fetch(`${API_BASE}/dinoz/sneak/${dinozId}/save`, {
				method: 'POST',
				keepalive: true,
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ tick, moves })
			}).catch(() => undefined);
			return Promise.resolve(null);
		}
		return api.post<{ saved: boolean; checkpoint: SneakCheckpoint }>(`/dinoz/sneak/${dinozId}/save`, { tick, moves });
	},
	finish(dinozId: number, tick: number, moves: SneakMove[]): Promise<{ success: boolean; place: PlaceEnum }> {
		return api.post<{ success: boolean; place: PlaceEnum }>(`/dinoz/sneak/${dinozId}/finish`, { tick, moves });
	}
};
