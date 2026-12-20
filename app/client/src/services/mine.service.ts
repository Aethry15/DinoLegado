import type { MineView, MineZoneKey } from '@dinorpg/core/models/mine/mine.js';

import { api } from '../utils/http';

export const MineService = {
	getMine(dinozId: number): Promise<MineView> {
		return api.get<MineView>(`/mine/${dinozId}`);
	},
	startMine(dinozId: number, zone: MineZoneKey): Promise<MineView> {
		return api.post<MineView>(`/mine/${dinozId}/start`, { zone });
	},
	setLeaving(dinozId: number, leaving: boolean): Promise<MineView> {
		return api.put<MineView>(`/mine/${dinozId}/leave`, { leaving });
	}
};
