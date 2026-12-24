import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, expect, it } from 'vitest';

import { useLoadingStore } from '../../src/store/loadingStore';
import { api } from '../../src/utils/http';

const answers = (refusals: number, code = 'fightTooSoon') => {
	const sent: unknown[] = [];
	const loading: boolean[] = [];
	const adapter = async (config: InternalAxiosRequestConfig) => {
		sent.push(JSON.parse(config.data));
		loading.push(useLoadingStore().isOn);
		const refused = sent.length <= refusals;
		const response = {
			config,
			headers: {},
			statusText: '',
			status: refused ? 429 : 200,
			data: refused ? { code, params: { ms: 5 } } : { result: true }
		};
		if (refused) throw new AxiosError('refused', undefined, config, undefined, response);
		return response;
	};
	return { sent, loading, adapter };
};

beforeEach(() => setActivePinia(createPinia()));

it('waits for its turn and sends the same fight again', async () => {
	const server = answers(1);
	const body = { dinozId: 1, operationId: 'op' };
	await expect(api.put('/fight/1', body, { adapter: server.adapter })).resolves.toEqual({ result: true });
	expect(server.sent).toEqual([body, body]);
	expect(server.loading).toEqual([true, true]);
	expect(useLoadingStore().pendingRequests).toBe(0);
});

it('gives up after a few turns', async () => {
	const server = answers(99);
	await expect(api.put('/fight/1', {}, { adapter: server.adapter })).rejects.toThrow();
	expect(server.sent).toHaveLength(4);
	expect(useLoadingStore().pendingRequests).toBe(0);
});

it('does not insist on any other refusal', async () => {
	const server = answers(1, 'Rate_limit_exceeded');
	await expect(api.put('/fight/1', {}, { adapter: server.adapter })).rejects.toThrow();
	expect(server.sent).toHaveLength(1);
});
