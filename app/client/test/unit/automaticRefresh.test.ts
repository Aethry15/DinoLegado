/**
 * The loading screen covers the page and takes every click, so it is for what the player asks for. What a page
 * asks for on its own, now and then, goes without it. The board of a clan battle is not part of this: its button
 * and its automatic refresh stay as they are.
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { createI18n } from 'vue-i18n';

import BankPredictions from '../../src/components/bank/BankPredictions.vue';
import BioshaBanner from '../../src/components/biosha/BioshaBanner.vue';
import DojoChallenge from '../../src/components/dojo/DojoChallenge.vue';
import MissionInformationModal from '../../src/components/modal/MissionInformationModal.vue';
import WandDuelBanner from '../../src/components/wandDuel/WandDuelBanner.vue';
import { mixins } from '../../src/mixins/mixins';
import BankPage from '../../src/pages/BankPage.vue';
import MinePage from '../../src/pages/MinePage.vue';
import { useLoadingStore } from '../../src/store/loadingStore';
import { userStore } from '../../src/store/userStore';
import { useBiosha } from '../../src/utils/biosha/useBiosha';
import { http } from '../../src/utils/http';
import { useWandDuel } from '../../src/utils/wandDuel/useWandDuel';

const now = new Date('2026-12-31T17:00:00Z');
const inSeconds = (seconds: number) => new Date(now.getTime() + seconds * 1000).toISOString();
const SHOWN = true;
const NOT_SHOWN = false;

let answer: (url: string) => unknown;
const requests: [url: string, loadingScreen: boolean][] = [];
/** What was asked for since the last look, and whether the loading screen was up meanwhile. */
const asked = () => requests.splice(0);
const pass = async (seconds: number) => {
	await vi.advanceTimersByTimeAsync(seconds * 1000);
	await flushPromises();
};

const open = async (page: Parameters<typeof mount>[0], props = {}) => {
	const wrapper = mount(page, {
		props,
		global: {
			plugins: [createI18n({ legacy: false, locale: 'ES', missingWarn: false, fallbackWarn: false })],
			mixins: [mixins],
			directives: { tippy: {} },
			stubs: {
				RouterLink: true,
				Tippy: true,
				TitleHeader: true,
				DZDisclaimer: true,
				Loading: true,
				BankTreasureTicketExchange: true
			},
			mocks: { $route: { params: { id: '7' } }, $toast: {} }
		}
	});
	await flushPromises();
	return wrapper;
};

beforeEach(() => {
	vi.useFakeTimers({ now, toFake: ['Date', 'setInterval', 'clearInterval'] });
	setActivePinia(createPinia());
	userStore().$patch({ id: 'ana' });
	asked();
	http().defaults.adapter = async config => {
		const url = config.url ?? '';
		requests.push([url, useLoadingStore().isOn]);
		return { config, headers: {}, status: 200, statusText: '', data: await answer(url) };
	};
});
afterEach(() => {
	expect(useLoadingStore().pendingRequests).toBe(0);
	vi.useRealTimers();
});

it('the reminder of Biosha, on every page', async () => {
	answer = () => ({ endAt: inSeconds(3600), finalPhase: false });
	const banner = await open(BioshaBanner);
	await pass(60);
	expect(asked()).toEqual([
		['/biosha/clock', NOT_SHOWN],
		['/biosha/clock', NOT_SHOWN]
	]);
	expect(banner.html()).not.toBe('<!--v-if-->');
	banner.unmount();
});

it('the life of Biosha', async () => {
	answer = () => ({ event: { status: 'active' } });
	const page = await open(defineComponent({ setup: () => useBiosha(() => undefined), render: () => null }));
	expect(asked()).toEqual([['/biosha', SHOWN]]);
	await pass(30);
	expect(asked()).toEqual([['/biosha', NOT_SHOWN]]);
	// After an attack, the page asks for it without waiting.
	await (page.vm as unknown as ReturnType<typeof useBiosha>).refresh();
	expect(asked()).toEqual([['/biosha', SHOWN]]);
	page.unmount();
});

it('the reminder of the duel of the wands, on every page', async () => {
	answer = () => ({ endAt: inSeconds(3600), wand: null });
	const banner = await open(WandDuelBanner);
	await pass(60);
	expect(asked()).toEqual([
		['/wand-duel/clock', NOT_SHOWN],
		['/wand-duel/clock', NOT_SHOWN]
	]);
	expect(banner.html()).not.toBe('<!--v-if-->');
	banner.unmount();
});

it('the shield of the Korgons', async () => {
	answer = () => ({ duel: { status: 'active' } });
	const page = await open(defineComponent({ setup: () => useWandDuel(() => undefined), render: () => null }));
	expect(asked()).toEqual([['/wand-duel', SHOWN]]);
	await pass(30);
	expect(asked()).toEqual([['/wand-duel', NOT_SHOWN]]);
	page.unmount();
});

const board = { round: null as number | null, serverTime: inSeconds(0), matches: [], history: [], currentPickId: null };

it('the events of the bank', async () => {
	answer = () => board;
	const page = await open(BankPage);
	expect(asked()).toEqual([
		['/bank/predictions', SHOWN],
		['/bank/dojo-bets', SHOWN]
	]);
	const silently = [
		['/bank/predictions', NOT_SHOWN],
		['/bank/dojo-bets', NOT_SHOWN]
	];
	await pass(60);
	expect(asked()).toEqual(silently);
	// Back from another tab.
	document.dispatchEvent(new Event('visibilitychange'));
	await flushPromises();
	expect(asked()).toEqual(silently);
	page.unmount();
});

it.each([
	[false, '/bank/predictions'],
	[true, '/bank/dojo-bets']
])('the results of a prediction (dojo: %s)', async (dojo, url) => {
	answer = () => ({ ...board, round: 1 });
	const panel = await open(BankPredictions, { dojo });
	expect(asked()).toEqual([[url, SHOWN]]);
	await pass(60);
	expect(asked()).toEqual([[url, NOT_SHOWN]]);
	await panel.get('.reload').trigger('click');
	await flushPromises();
	expect(asked()).toEqual([[url, SHOWN]]);
	panel.unmount();
});

it('the end of a shift in the mine, and the gold it gives', async () => {
	const rules = { shiftHours: 24, actionsPerShift: 3, goldPerShift: 1 };
	const view = { rules, zones: [], blocks: [], gatherTypes: [], mining: false, mine: null as object | null };
	answer = () => ({ ...view, mining: true, mine: { zone: 'reef', shifts: 0, shiftEndsAt: inSeconds(5) } });
	const page = await open(MinePage);
	expect(asked()).toEqual([['/mine/7', SHOWN]]);
	answer = url => (url === '/users/me/wallet' ? { gold: 1234, treasureTicket: 56 } : view);
	await pass(6);
	expect(asked()).toEqual([
		['/mine/7', NOT_SHOWN],
		['/users/me/wallet', NOT_SHOWN]
	]);
	expect(userStore()).toMatchObject({ gold: 1234, treasureTicket: 56 });
	page.unmount();
});

it('the open window of a mission, when its Dinoz is refreshed', async () => {
	const mission = { missionKey: 'bob', status: 'ongoing' };
	answer = () => ({ beginKey: 'missions.bob.begin' });
	const panel = await open(MissionInformationModal, { enabled: true, dinozId: 7, mission });
	expect(asked()).toEqual([['/missions/dinoz/7/mission/bob', SHOWN]]);
	await panel.setProps({ mission: { ...mission } });
	await flushPromises();
	expect(asked()).toEqual([['/missions/dinoz/7/mission/bob', NOT_SHOWN]]);
	expect(panel.text()).toContain('missions.bob.begin');
	panel.unmount();
});

it('the dojo, once the fight of a challenge has been seen', async () => {
	const dojo = { id: 'dojo', reputation: 4, DojoChallengeHistory: [], TournamentTeam: [] };
	answer = url => {
		if (url === '/dojo/challenge/myTeam') return { team: [], DojoOpponents: [], dailyReset: 0 };
		return url === '/dojo/my' ? { dojo, rank: 1, tournament: null } : [];
	};
	const page = await open(DojoChallenge);
	expect(asked()).toEqual([
		['/dojo/challenge/myTeam', SHOWN],
		['/dojo/my', SHOWN],
		['/dojo/tournament/info', SHOWN],
		['/dojo/tournament/team', SHOWN]
	]);
	await page.setData({ fightAnimationEnded: true });
	await flushPromises();
	expect(asked()).toEqual([
		['/dojo/my', NOT_SHOWN],
		['/dojo/tournament/info', NOT_SHOWN],
		['/dojo/tournament/team', NOT_SHOWN]
	]);
	page.unmount();
});
