import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';

import BankPredictions from '../../src/components/bank/BankPredictions.vue';
import BankPage from '../../src/pages/BankPage.vue';
import { BankService } from '../../src/services/bank.service';

vi.mock('../../src/utils/errorHandler', () => ({ errorHandler: { handle: vi.fn() } }));
vi.mock('../../src/utils/getImgURL', () => ({ getImgURL: () => '' }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => ({ setGold: vi.fn() }) }));
vi.mock('../../src/services/bank.service', () => ({
	BankService: { dojoBets: vi.fn(), betDojo: vi.fn(), predictions: vi.fn(), predict: vi.fn(), claimPrediction: vi.fn() }
}));
it('requires explicit confirmation of a master and never posts a clan prediction', async () => {
	const board = {
		gold: 5000,
		pot: 0,
		serverTime: new Date().toISOString(),
		currentPickId: null,
		history: [],
		round: 1,
		matches: [
			{
				matchId: 8,
				startAt: new Date(Date.now() + 60000).toISOString(),
				left: { id: 1, name: 'Azul' },
				right: { id: 2, name: 'Verde' }
			}
		]
	};
	vi.mocked(BankService.dojoBets).mockResolvedValue(board);
	vi.mocked(BankService.betDojo).mockResolvedValue({ ...board, matches: [], gold: 0, pot: 5000 });
	const wrapper = mount(BankPredictions, {
		props: { dojo: true },
		global: { mocks: { $t: (s: string) => s, $i18n: { locale: 'es' } } }
	});
	try {
		await flushPromises();
		expect(wrapper.text()).toContain('dojoPick.rules');
		await wrapper.findAll('.pair button')[1].trigger('click');
		expect(BankService.betDojo).not.toHaveBeenCalled();
		await wrapper.get('button.button').trigger('click');
		await flushPromises();
		expect(BankService.betDojo).toHaveBeenCalledWith({ matchId: 8, pickLeft: false });
		expect(BankService.predict).not.toHaveBeenCalled();
		expect(wrapper.find('.pair').exists()).toBe(false);
	} finally {
		wrapper.unmount();
	}
});

it('paginates 64 masters, searches either side and expires a choice at kickoff', async () => {
	vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
	const startAt = new Date(Date.now() + 60000).toISOString();
	const matches = Array.from({ length: 32 }, (_, i) => ({
		matchId: i + 1,
		startAt,
		left: { id: 1, name: 'Left' + i },
		right: { id: 2, name: i === 31 ? 'Ámbar' : 'Right' + i }
	}));
	vi.mocked(BankService.dojoBets).mockResolvedValue({
		round: 1,
		currentPickId: null,
		serverTime: new Date().toISOString(),
		matches,
		history: [],
		gold: 5000,
		pot: 0
	});
	const wrapper = mount(BankPredictions, {
		props: { dojo: true },
		global: { mocks: { $t: (s: string) => s, $i18n: { locale: 'es' } } }
	});
	try {
		await flushPromises();
		expect(wrapper.get('[role=timer]').text()).toBe('00:01:00');
		expect(wrapper.findAll('.tools nav button')).toHaveLength(4);
		const seen = new Set<string>();
		for (const link of wrapper.findAll('.tools nav button')) {
			await link.trigger('click');
			expect(wrapper.findAll('.pair')).toHaveLength(8);
			wrapper.findAll('.pair button').forEach(b => seen.add(b.text()));
		}
		expect(seen.size).toBe(64);
		await wrapper.findAll('.pair button')[15].trigger('click');
		const search = wrapper.get('input');
		await search.setValue('  AMbar ');
		expect(wrapper.findAll('.pair')).toHaveLength(1);
		expect(wrapper.get('.pair').text()).toContain('Left31');
		await search.setValue('missing');
		expect(wrapper.findAll('.pair')).toHaveLength(0);
		await search.setValue('');
		expect(wrapper.get('[aria-current=page]').text()).toBe('1');
		expect(wrapper.get('.confirmation button').attributes('disabled')).toBeUndefined();
		await vi.advanceTimersByTimeAsync(60000);
		expect(wrapper.find('.confirmation').exists()).toBe(false);
		expect(BankService.betDojo).not.toHaveBeenCalled();
	} finally {
		wrapper.unmount();
		vi.useRealTimers();
	}
});

it.each([0, 5000])('uses only the price disclosed by this CDC edition (%i)', async cost => {
	const board = {
		cost,
		round: 1,
		currentPickId: null,
		serverTime: new Date().toISOString(),
		matches: [
			{
				matchId: 2,
				startAt: new Date(Date.now() + 60000).toISOString(),
				left: { id: 21, name: 'Red' },
				right: { id: 22, name: 'Blue' }
			}
		],
		history: []
	};
	vi.mocked(BankService.predictions).mockResolvedValue(board);
	vi.mocked(BankService.predict).mockResolvedValue({ ...board, matches: [] });
	const wrapper = mount(BankPredictions, { global: { mocks: { $t: (s: string) => s, $i18n: { locale: 'es' } } } });
	try {
		await flushPromises();
		expect(wrapper.text()).toContain(cost ? 'dojoPick.cdcRules' : 'cdcPick.rules');
		await wrapper.get('.pair button').trigger('click');
		expect(BankService.predict).not.toHaveBeenCalled();
		await wrapper.get('button.button').trigger('click');
		expect(BankService.predict).toHaveBeenCalledWith({
			matchId: 2,
			clanId: 21,
			...(cost ? { acceptedCost: cost } : {})
		});
		expect(BankService.betDojo).not.toHaveBeenCalled();
	} finally {
		wrapper.unmount();
	}
});

it.each(['cdc', 'dojo', 'war'])('shows an empty %s without hiding past winnings or enabling war bets', async event => {
	const board = {
		gold: 5000,
		pot: 10000,
		round: null,
		serverTime: new Date().toISOString(),
		matches: [],
		currentPickId: null,
		history: [
			{
				matchId: 1,
				round: 1,
				createdAt: new Date().toISOString(),
				leftName: 'Sol',
				rightName: 'Luna',
				pickedName: 'Sol',
				winnerName: 'Sol',
				status: 'won' as const,
				eggRank: null
			}
		]
	};
	vi.mocked(BankService.dojoBets).mockResolvedValue(board);
	vi.mocked(BankService.predictions).mockResolvedValue(board);
	const wrapper = mount(BankPredictions, {
		props: { dojo: event === 'dojo', war: event === 'war' },
		global: { mocks: { $t: (s: string) => s, $i18n: { locale: 'es' } } }
	});
	try {
		await flushPromises();
		expect(wrapper.get('.empty').text()).toBe('cdcPick.none');
		expect(wrapper.find('.round,.prizes,.confirmation,.matches,.locked').exists()).toBe(false);
		if (event === 'war') {
			expect(BankService.predictions).not.toHaveBeenCalled();
			expect(BankService.dojoBets).not.toHaveBeenCalled();
			expect(wrapper.find('button').exists()).toBe(false);
		} else {
			expect(wrapper.get('.record').text()).toContain('cdcPick.collect');
		}
	} finally {
		wrapper.unmount();
	}
});
it('updates the open CDC panel when the championship ends', async () => {
	vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
	const board = { round: 7, serverTime: new Date().toISOString(), matches: [], currentPickId: null, history: [] };
	vi.mocked(BankService.predictions)
		.mockResolvedValueOnce(board)
		.mockResolvedValueOnce({ ...board, round: null });
	const wrapper = mount(BankPredictions, { global: { mocks: { $t: (s: string) => s, $i18n: { locale: 'es' } } } });
	try {
		await flushPromises();
		expect(wrapper.get('.empty').text()).toBe('cdcPick.noMatch');
		await vi.advanceTimersByTimeAsync(60000);
		expect(wrapper.get('.empty').text()).toBe('cdcPick.none');
		await vi.advanceTimersByTimeAsync(60000);
		expect(BankService.predictions).toHaveBeenCalledTimes(2);
	} finally {
		wrapper.unmount();
	}
});

vi.mock('../../src/components/bank/BankSavings.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('../../src/components/bank/BankTreasureTicketExchange.vue', () => ({
	default: { template: '<div class="exchange"/>' }
}));
const mountBank = () =>
	mount(BankPage, {
		global: {
			stubs: { TitleHeader: true, 'i18n-t': { template: '<slot name="tab"/>' } },
			mocks: { $t: (s: string) => s, $i18n: { locale: 'es' }, formatContent: (s: string) => s, getImgURL: () => '' }
		}
	});
const closed = {
	gold: 0,
	pot: 0,
	round: null,
	serverTime: new Date().toISOString(),
	matches: [],
	history: [],
	currentPickId: null
};
it.each(['cdc', 'dojo'])('shows predictions only during an active %s event', async key => {
	vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
	vi.mocked(BankService.predictions).mockResolvedValue(closed);
	vi.mocked(BankService.dojoBets).mockResolvedValue(closed);
	const wrapper = mountBank();
	try {
		await flushPromises();
		expect(wrapper.findAll('.onglets li')).toHaveLength(2);
		expect(wrapper.find('.pickLink').exists()).toBe(false);
		const service = key === 'cdc' ? BankService.predictions : BankService.dojoBets;
		vi.mocked(service).mockResolvedValue({ ...closed, round: 1 });
		await vi.advanceTimersByTimeAsync(60000);
		await flushPromises();
		expect(wrapper.findAll('.onglets li')).toHaveLength(3);
		await wrapper.get('.pickLink').trigger('click');
		await flushPromises();
		expect(wrapper.findAll('.events button')).toHaveLength(1);
		expect(wrapper.get('.events button[aria-pressed=true]').text()).toBe(key === 'cdc' ? 'CDC' : 'Inter-Dojo');
		vi.mocked(service).mockResolvedValue(closed);
		await vi.advanceTimersByTimeAsync(60000);
		await flushPromises();
		expect(wrapper.find('.events,.pickLink,.predictions').exists()).toBe(false);
		expect(wrapper.find('.exchange').exists()).toBe(true);
	} finally {
		wrapper.unmount();
		vi.useRealTimers();
	}
});
it('keeps prize collection available after the last event in both conversion and the CDC tab', async () => {
	vi.mocked(BankService.predictions).mockResolvedValue({
		...closed,
		history: [
			{
				matchId: 2,
				round: 1,
				createdAt: closed.serverTime,
				leftName: 'A',
				rightName: 'B',
				pickedName: 'A',
				winnerName: 'A',
				status: 'won',
				eggRank: null
			}
		]
	});
	vi.mocked(BankService.dojoBets).mockResolvedValue(closed);
	const wrapper = mountBank();
	try {
		await flushPromises();
		expect(wrapper.findAll('.onglets li')).toHaveLength(3);
		expect(wrapper.get('.record').text()).toContain('cdcPick.collect');
		await wrapper.findAll('.onglets button')[2].trigger('click');
		await flushPromises();
		expect(wrapper.get('.events button').text()).toBe('CDC');
		expect(wrapper.find('.pair,.pickLink,.empty,.reload').exists()).toBe(false);
		vi.mocked(BankService.claimPrediction).mockRejectedValueOnce(new Error('predictionFull'));
		await wrapper.get('.record button').trigger('click');
		await flushPromises();
		expect(wrapper.get('.record').text()).toContain('cdcPick.collect');
		const first = (await BankService.predictions()).history[0];
		vi.mocked(BankService.claimPrediction).mockResolvedValueOnce({
			...closed,
			history: [
				{ ...first, status: 'claimed' },
				{ ...first, matchId: 3, round: 2 }
			]
		});
		await wrapper.get('.record button').trigger('click');
		await flushPromises();
		expect(wrapper.findAll('.record')).toHaveLength(1);
		vi.mocked(BankService.claimPrediction).mockResolvedValueOnce({
			...closed,
			history: [{ ...first, status: 'claimed' }]
		});
		await wrapper.get('.record button').trigger('click');
		await flushPromises();
		expect(BankService.claimPrediction).toHaveBeenLastCalledWith(3);
		expect(wrapper.findAll('.onglets li')).toHaveLength(2);
		expect(wrapper.find('.exchange').exists()).toBe(true);
		expect(wrapper.find('.record').exists()).toBe(false);
	} finally {
		wrapper.unmount();
	}
});

it.each(['cdc', 'dojo'])('switches to the remaining event when %s ends', async ending => {
	vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
	vi.mocked(BankService.predictions).mockResolvedValue({ ...closed, round: 2 });
	vi.mocked(BankService.dojoBets).mockResolvedValue({ ...closed, round: 1 });
	const wrapper = mountBank();
	try {
		await flushPromises();
		await wrapper.get('.pickLink').trigger('click');
		await flushPromises();
		const buttons = wrapper.findAll('.events button');
		expect(buttons.map(b => b.text())).toEqual(['CDC', 'Inter-Dojo']);
		await buttons[ending === 'cdc' ? 0 : 1].trigger('click');
		await flushPromises();
		vi.mocked(ending === 'cdc' ? BankService.predictions : BankService.dojoBets).mockResolvedValue(closed);
		await vi.advanceTimersByTimeAsync(60000);
		await flushPromises();
		expect(wrapper.findAll('.events button')).toHaveLength(1);
		expect(wrapper.get('.events button[aria-pressed=true]').text()).toBe(ending === 'cdc' ? 'Inter-Dojo' : 'CDC');
		expect(wrapper.get('.predictions h3').text()).toBe(ending === 'cdc' ? 'dojoPick.title' : 'cdcPick.title');
	} finally {
		wrapper.unmount();
		vi.useRealTimers();
	}
});
