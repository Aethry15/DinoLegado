import type {
	BankConversionResponse,
	BankExchangeRateResponse,
	BankSavingsResponse,
	ClaimBankSavingResponse
} from '@dinorpg/core/models/bank/bank.js';
import type {
	ChampionshipPick,
	DojoBoard,
	DojoPick,
	PredictionBoard
} from '@dinorpg/core/models/bank/championshipPrediction.js';
import axios, { type AxiosRequestConfig } from 'axios';

import { userStore } from '../store/userStore';
import { newDirectFightOperationId as newOperationId } from '../utils/fightOperation';
import { api } from '../utils/http';

export type BankDirection = 'buy' | 'convert';
type PendingExchange = { direction: BankDirection; operationId: string; quantity: number };

function exchangeKey() {
	const accountId = userStore().id;
	if (!accountId) throw new Error('notConnected');
	return `bank-r6:v1:${accountId}`;
}

function readPending(key: string): PendingExchange | null {
	const raw = localStorage.getItem(key);
	if (!raw) return null;
	const value = JSON.parse(raw) as Partial<PendingExchange> | null;
	if (
		!value ||
		(value.direction !== 'buy' && value.direction !== 'convert') ||
		typeof value.operationId !== 'string' ||
		!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value.operationId) ||
		typeof value.quantity !== 'number' ||
		!Number.isSafeInteger(value.quantity) ||
		value.quantity <= 0
	)
		throw new Error('bankExchangePending');
	return { direction: value.direction, operationId: value.operationId, quantity: value.quantity };
}

export const BankService = {
	dojoBets(config?: AxiosRequestConfig): Promise<DojoBoard> {
		return api.get('/bank/dojo-bets', config);
	},
	betDojo(pick: DojoPick): Promise<DojoBoard> {
		return api.post('/bank/dojo-bets', pick);
	},
	claimDojo(matchId: number): Promise<DojoBoard> {
		return api.post('/bank/dojo-bets/claim', { matchId });
	},
	predictions(config?: AxiosRequestConfig): Promise<PredictionBoard> {
		return api.get('/bank/predictions', config);
	},
	predict(pick: ChampionshipPick): Promise<PredictionBoard> {
		return api.post('/bank/predictions', pick);
	},
	claimPrediction(matchId: number): Promise<PredictionBoard> {
		return api.post('/bank/predictions/claim', { matchId });
	},
	getExchangeRate(): Promise<BankExchangeRateResponse> {
		return api.get('/bank/rate');
	},
	pendingExchange(): PendingExchange | null {
		return readPending(exchangeKey());
	},
	async exchange(direction: BankDirection, quantity: number): Promise<BankConversionResponse> {
		const key = exchangeKey();
		const reserve = () => {
			const pending = readPending(key) ?? { direction, quantity, operationId: newOperationId() };
			if (pending.direction !== direction || pending.quantity !== quantity) throw new Error('bankExchangePending');
			localStorage.setItem(key, JSON.stringify(pending));
			return pending;
		};
		const pending = navigator.locks ? await navigator.locks.request(key, reserve) : reserve();
		const acknowledge = () => {
			if (readPending(key)?.operationId === pending.operationId) localStorage.removeItem(key);
		};
		try {
			const result = await api.post<BankConversionResponse>(`/bank/treasure-tickets/${direction}`, {
				quantity,
				operationId: pending.operationId
			});
			acknowledge();
			return result;
		} catch (error) {
			if (axios.isAxiosError(error) && [400, 422].includes(error.response?.status ?? 0)) {
				// These rejections precede any committed exchange. Unknown outcomes retain their operation ID.
				acknowledge();
			}
			throw error;
		}
	},
	getSavings(): Promise<BankSavingsResponse> {
		return api.get('/bank/savings');
	},
	claimSaving(id: string): Promise<ClaimBankSavingResponse> {
		return api.post(`/bank/savings/${id}/claim`);
	}
};
