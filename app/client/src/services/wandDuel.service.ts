import type { WandDuelClock, WandDuelResponse } from '@dinorpg/core/models/wandDuel/wandDuel.js';
import type { AxiosRequestConfig } from 'axios';

import { api } from '../utils/http';

export const WandDuelService = {
	get(config?: AxiosRequestConfig): Promise<WandDuelResponse> {
		return api.get<WandDuelResponse>('/wand-duel', config);
	},
	/** What every page needs of it. Only a reminder: no page waits for it. */
	clock(): Promise<WandDuelClock> {
		return api.get<WandDuelClock>('/wand-duel/clock', { silent: true });
	}
};
