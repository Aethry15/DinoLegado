/**
 * The badges ask the server on their own, from every open tab, so they ask for little: two numbers a minute, nothing
 * while the tab is hidden, and the notifications themselves only for the menu that shows them.
 */
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createI18n } from 'vue-i18n';

import TopBar from '../../src/components/tools/TopBar.vue';
import UserMenu from '../../src/components/tools/UserMenu.vue';
import { mixins } from '../../src/mixins/mixins';
import { useLoadingStore } from '../../src/store/loadingStore';
import { userStore } from '../../src/store/userStore';
import { http } from '../../src/utils/http';

// Nobody asked for these two, so the loading screen does not cover the page.
const COUNTERS = 'get /notifications/counters';
const LIST = 'get /notifications/';
const WITH_LOADING_SCREEN = ' with the loading screen';

let page: ReturnType<typeof open>;
let gifts: string[];
let unreadThreads: number;
let serverIsDown: boolean;
const requests: string[] = [];
/** What was asked for since the last look. */
const asked = () => requests.splice(0);

const open = () =>
	mount(() => [h(TopBar), h(UserMenu)], {
		global: {
			plugins: [createI18n({ legacy: false, locale: 'ES', missingWarn: false, fallbackWarn: false })],
			mixins: [mixins],
			stubs: { RouterLink: true, DZLocale: true, DZMusic: true }
		}
	});
const logIn = (id: string) => userStore().$patch({ id, rewards: [Reward.MSG] });
const pass = async (seconds: number) => {
	await vi.advanceTimersByTimeAsync(seconds * 1000);
	await flushPromises();
};
const showTab = async (shown: boolean) => {
	vi.spyOn(document, 'hidden', 'get').mockReturnValue(!shown);
	document.dispatchEvent(new Event('visibilitychange'));
	await flushPromises();
};
const click = async (selector: string) => {
	await page.get(selector).trigger('click');
	await flushPromises();
};
/** The notifications on the button of the menu and the messages on its envelope. */
const badges = () =>
	['.playerBadge .notifications', '.inbox strong'].map(badge => page.find(badge).exists() && page.get(badge).text());

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
	setActivePinia(createPinia());
	gifts = ['first', 'second', 'third'];
	unreadThreads = 12;
	serverIsDown = false;
	asked();
	http().defaults.adapter = async config => {
		const { method, url = '' } = config;
		requests.push(`${method} ${url}${useLoadingStore().isOn ? WITH_LOADING_SCREEN : ''}`);
		if (serverIsDown) throw new Error('Network Error');
		if (method === 'delete') gifts = gifts.filter(id => url !== `/notifications/${id}` && url !== '/notifications/');
		const list = gifts.map(id => ({ id, type: NotificationType.NEW_REWARD, content: [] }));
		const data = url === '/notifications/counters' ? { notifications: gifts.length, unreadThreads } : list;
		return { config, headers: {}, status: 200, statusText: '', data };
	};
	logIn('ana');
	page = open();
	await flushPromises();
});
afterEach(() => {
	page.unmount();
	vi.useRealTimers();
});

it('ask for two numbers a minute', async () => {
	expect(asked()).toEqual([COUNTERS]);
	expect(badges()).toEqual(['3', '9+']);
	gifts = [];
	unreadThreads = 1;
	await pass(59);
	expect(asked()).toEqual([]);
	await pass(1);
	expect(asked()).toEqual([COUNTERS]);
	expect(badges()).toEqual([false, '1']);
});

it('ask for nothing in a hidden tab, and once on coming back to it', async () => {
	await pass(30);
	asked();
	await showTab(false);
	await pass(600);
	expect(asked()).toEqual([]);
	gifts = ['fourth'];
	await showTab(true);
	expect(asked()).toEqual([COUNTERS]);
	expect(badges()).toEqual(['1', '9+']);
	await pass(59);
	expect(asked()).toEqual([]);
	await pass(1);
	expect(asked()).toEqual([COUNTERS]);
});

it('wait for someone to look at a tab opened in the background', async () => {
	page.unmount();
	await showTab(false);
	asked();
	page = open();
	await pass(600);
	expect(asked()).toEqual([]);
	await showTab(true);
	expect(asked()).toEqual([COUNTERS]);
	expect(badges()).toEqual(['3', '9+']);
});

it('load the list only for the open menu, where what has just arrived shows up too', async () => {
	asked();
	await click('.playerBadge');
	expect(asked()).toEqual([LIST]);
	expect(page.findAll('.notification')).toHaveLength(3);
	await pass(60);
	expect(asked()).toEqual([COUNTERS]);
	gifts = [...gifts, 'fourth'];
	await pass(60);
	expect(asked()).toEqual([COUNTERS, LIST]);
	expect(page.findAll('.notification')).toHaveLength(4);

	await click('.burgerClose');
	gifts = [...gifts, 'fifth'];
	await pass(60);
	expect(asked()).toEqual([COUNTERS]);
	expect(badges()).toEqual(['5', '9+']);
});

it('count down with what the player deletes', async () => {
	await click('.playerBadge');
	asked();
	await click('.notification .go');
	expect(badges()).toEqual(['2', '9+']);
	expect(page.findAll('.notification')).toHaveLength(2);
	await click('.section button');
	expect(badges()).toEqual([false, '9+']);
	expect(asked()).toEqual([
		`delete /notifications/first${WITH_LOADING_SCREEN}`,
		`delete /notifications/${WITH_LOADING_SCREEN}`
	]);
});

it('stay as they were when the server does not answer', async () => {
	serverIsDown = true;
	asked();
	await pass(60);
	await click('.playerBadge');
	expect(asked()).toEqual([COUNTERS, LIST]);
	expect(badges()).toEqual(['3', '9+']);
});

it('end with the session, and the next player does not see them', async () => {
	asked();
	userStore().clearUser();
	await pass(120);
	await showTab(true);
	expect(asked()).toEqual([]);
	serverIsDown = true;
	logIn('bruno');
	await flushPromises();
	expect(asked()).toEqual([COUNTERS]);
	expect(badges()).toEqual([false, false]);
});
