import type { AxiosRequestConfig } from 'axios';

import { UserService } from '../services';
import { userStore } from '../store/userStore';

/** El oro y los boletos del tesoro llegan juntos: una sola petición pone al día los dos. */
export const refreshGold = async (config?: AxiosRequestConfig) => {
	const wallet = await UserService.wallet(config);
	userStore().setGold(wallet.gold);
	userStore().setTicket(wallet.treasureTicket);
};

export const refreshTreasureTicket = () => refreshGold();
