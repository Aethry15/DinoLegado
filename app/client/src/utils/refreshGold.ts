import type { AxiosRequestConfig } from 'axios';

import { UserService } from '../services';
import { userStore } from '../store/userStore';

export const refreshGold = async (config?: AxiosRequestConfig) => {
	const me = await UserService.me(config);
	userStore().setGold(+me.gold);
};

export const refreshTreasureTicket = async () => {
	const me = await UserService.me();
	userStore().setTicket(+me.treasureTicket);
};
