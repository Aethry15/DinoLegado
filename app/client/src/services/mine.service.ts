import type { MineView, MineZoneKey } from '@dinorpg/core/models/mine/mine.js';
import type { AxiosRequestConfig } from 'axios';

import { api } from '../utils/http';

export const MineService = {
	getMine(dinozId: number, config?: AxiosRequestConfig): Promise<MineView> {
		return api.get<MineView>(`/mine/${dinozId}`, config);
	},
	startMine(dinozId: number, zone: MineZoneKey): Promise<MineView> {
		return api.post<MineView>(`/mine/${dinozId}/start`, { zone });
	},
	leaveMine(dinozId: number): Promise<MineView> {
		return api.post<MineView>(`/mine/${dinozId}/leave`);
	}
};
