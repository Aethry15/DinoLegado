/**
 * What is seen before the clan war: the banner of its last days and the news of its teaser with the time left, in the
 * two pages of news.
 */
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { createI18n } from 'vue-i18n';

import ClanWarBanner from '../../src/components/clan/ClanWarBanner.vue';
import ClanWarTeaser from '../../src/components/clan/ClanWarTeaser.vue';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import NewsPage from '../../src/pages/NewsPage.vue';
import OfficialNewsPage from '../../src/pages/OfficialNewsPage.vue';
import { gameConfigStore } from '../../src/store/gameConfigStore';

const config = vi.hoisted(() => ({ get: vi.fn() }));
const news = vi.hoisted(() => ({ getOfficialPage: vi.fn(), getNewsPage: vi.fn() }));
const route = vi.hoisted(() => ({ current: { hash: '' } }));
vi.mock('../../src/services/config.service', () => ({ ConfigService: config }));
vi.mock('../../src/services/news.service', () => ({ NewsService: news }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => ({ isLogged: false, id: undefined }) }));
vi.mock('../../src/utils/getImgURL', () => ({ getImgURL: (dir: string, name: string) => `/${dir}/${name}.webp` }));
vi.mock('vue-router', async original => ({
	...(await original<typeof import('vue-router')>()),
	useRoute: () => route.current
}));
vi.mock('vue-toast-notification', () => ({ useToast: () => ({}) }));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = new Date('2027-01-27T20:00:00Z');
const languages = { ES, EN, FR, DE };
type Lang = keyof typeof languages;
const global = (locale: Lang = 'ES') => ({
	plugins: [createI18n({ legacy: false, globalInjection: true, locale, messages: languages as never })],
	directives: { tippy: {} },
	stubs: { RouterLink: RouterLinkStub, GameNewsEditor: true, TitleHeader: true, Roadmap: true, Poll: true },
	mocks: { $route: route.current, $toast: { open: () => undefined } }
});
const at = (ms: number) => new Date(Date.now() + ms).toISOString();
/** What the server says from now on, and what the page already knew when it opened. */
const answer = (clanWarStartAt: string | null) => config.get.mockResolvedValue({ clanWarStartAt });
const announced = (startAt: string | null) => {
	answer(startAt);
	gameConfigStore().clanWarStartAt = startAt;
};
const seconds = async (count: number) => {
	await vi.advanceTimersByTimeAsync(count * 1000);
	await flushPromises();
};

enableAutoUnmount(afterEach);

const scrolled = vi.fn();
beforeEach(() => {
	vi.useFakeTimers({ now, toFake: ['Date', 'setInterval', 'clearInterval'] });
	setActivePinia(createPinia());
	route.current = reactive({ hash: '' });
	// jsdom has no layout to scroll.
	Element.prototype.scrollIntoView = function (this: Element) {
		scrolled(this.getAttribute('data-news'));
	};
	answer(null);
});
afterEach(() => {
	vi.useRealTimers();
	vi.resetAllMocks();
});

describe('the banner before the war', () => {
	const open = async (startAt: string | null, locale: Lang = 'ES') => {
		announced(startAt);
		const wrapper = mount(ClanWarBanner, { global: global(locale) });
		await flushPromises();
		return wrapper;
	};
	const timer = (wrapper: Awaited<ReturnType<typeof open>>) => wrapper.find('[role=timer]');

	it('counts down only the last five days, without saying what comes, and leads to the news', async () => {
		const wrapper = await open(at(5 * DAY + 1000));
		expect(wrapper.find('a').exists()).toBe(false);
		await seconds(1);
		expect(wrapper.text()).toContain('Cada noche son más…');
		expect(wrapper.text()).not.toMatch(/guerra|castillo|man[aá]/i);
		expect(timer(wrapper).text()).toBe('5 días 00:00:00');
		expect(wrapper.find('img').attributes('src')).toBe('/clanWar/teaser_banner.webp');
		expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'NewsPage', hash: '#guerra' });
		await seconds(1);
		expect(timer(wrapper).text()).toBe('4 días 23:59:59');
		// It was already told by the page: nothing else to ask.
		expect(config.get).not.toHaveBeenCalled();
	});

	it.each([
		['EN', 'More of them every night…', '1 day 01:00:00'],
		['FR', 'Chaque nuit, ils sont plus nombreux…', '1 jour 01:00:00'],
		['DE', 'Jede Nacht werden es mehr …', '1 Tag 01:00:00']
	] as const)('counts in %s', async (locale, coming, left) => {
		const wrapper = await open(at(DAY + HOUR), locale);
		expect(wrapper.find('strong').text()).toBe(coming);
		expect(timer(wrapper).text()).toBe(left);
	});

	it('sounds the horns at zero, and goes away as soon as the server opens the war', async () => {
		const startAt = at(5000);
		const wrapper = await open(startAt);
		await seconds(5);
		expect(wrapper.text()).toBe('¡Suenan los cuernos!');
		await seconds(10);
		expect(config.get).toHaveBeenCalled();
		expect(wrapper.text()).toBe('¡Suenan los cuernos!');
		answer(null);
		await seconds(10);
		expect(wrapper.find('a').exists()).toBe(false);
		const asked = config.get.mock.calls.length;
		await seconds(60);
		expect(config.get).toHaveBeenCalledTimes(asked);
	});

	it('is not there without a war announced', async () => {
		expect((await open(null)).find('a').exists()).toBe(false);
	});
});

describe('the news of the teaser', () => {
	const content = 'Anoche nadie pegó ojo.\n\nFaltaban piedras.\n\n## «Id llenando el tesoro.»\n\nCada vez son más.';
	const open = async (startAt: string | null, props: object = {}, locale: Lang = 'ES') => {
		announced(startAt);
		const wrapper = mount(ClanWarTeaser, { props: { content, ...props }, global: global(locale) });
		await flushPromises();
		return wrapper;
	};
	const clock = (wrapper: Awaited<ReturnType<typeof open>>) =>
		wrapper.findAll('.teaser__merlon').map(merlon => merlon.text());

	it('has the picture, the time left and the notice of the King apart', async () => {
		const wrapper = await open(at(13 * DAY + 5 * HOUR + 4 * 60_000 + 3000));
		expect(wrapper.find('.teaser__picture img').attributes('alt')).toBe(ES.clanWar.teaser.picture);
		expect(wrapper.find('.teaser__picture .teaser__flame').exists()).toBe(true);
		expect(wrapper.find('.teaser__coming').text()).toBe('Cada noche son más…');
		expect(clock(wrapper)).toEqual(['13 días', '05 h', '04 min', '03 s']);
		expect(wrapper.find('blockquote').text()).toBe('«Id llenando el tesoro.»');
		expect(wrapper.findAll('.teaser__text').map(text => text.text())).toEqual([
			'Anoche nadie pegó ojo.',
			'Faltaban piedras.',
			'Cada vez son más.'
		]);
		await seconds(4);
		expect(clock(wrapper)).toEqual(['13 días', '05 h', '03 min', '59 s']);
	});

	it('keeps only its story once the war has come out, or if there is none', async () => {
		for (const [startAt, props] of [
			[at(DAY), { over: true }],
			[null, {}]
		] as const) {
			const wrapper = await open(startAt, props);
			expect(wrapper.find('.teaser__wait').exists()).toBe(false);
			expect(wrapper.find('blockquote').exists()).toBe(true);
		}
	});

	it('asks for the date when it was announced with the game already open, and reads well without an answer', async () => {
		answer(at(DAY));
		const wrapper = mount(ClanWarTeaser, { props: { content }, global: global() });
		await flushPromises();
		expect(clock(wrapper)).toEqual(['1 día', '00 h', '00 min', '00 s']);

		setActivePinia(createPinia());
		config.get.mockRejectedValue(new Error('down'));
		const silent = mount(ClanWarTeaser, { props: { content }, global: global() });
		await flushPromises();
		expect(silent.find('.teaser__wait').exists()).toBe(false);
		expect(silent.findAll('.teaser__text')).toHaveLength(3);
	});

	it.each(Object.entries(languages))('has its words in %s, and they do not say what comes', async (lang, texts) => {
		const wrapper = await open(at(DAY), {}, lang as Lang);
		const { coming, here, days, picture } = texts.clanWar.teaser;
		expect(wrapper.find('.teaser__coming').text()).toBe(coming);
		expect(clock(wrapper)[0]).toBe(`1 ${days.split(' | ')[0]}`);
		expect([coming, here, days, picture].join(' ')).not.toMatch(/guerr[ae]|\bwar\b|krieg|man[aá]\b/i);
	});
});

describe.each([
	['published game', OfficialNewsPage, 'getOfficialPage'],
	['other builds', NewsPage, 'getNewsPage']
] as const)('the page of news of the %s', (_name, page, method) => {
	const article = (id: number, type: string) => ({
		id,
		type,
		title: `Noticia ${id}`,
		content: `Texto ${id}.`,
		category: 'event',
		likes: 0,
		likedByMe: false,
		publishedAt: now.toISOString(),
		createdAt: now.toISOString(),
		poll: null
	});
	const teaser = article(8, 'clan_war_teaser');
	const open = async (list: object[], hash = '') => {
		news[method].mockResolvedValue(list);
		route.current.hash = hash;
		const wrapper = mount(page as never, { global: global(), attachTo: document.body });
		await flushPromises();
		return wrapper;
	};
	const clockOf = (wrapper: Awaited<ReturnType<typeof open>>) => wrapper.find('.teaser__clock').exists();

	it('counts for visitors too, and the war comes out on top by itself when it opens', async () => {
		announced(at(20_000));
		const wrapper = await open([teaser, article(7, 'update')]);
		expect(clockOf(wrapper)).toBe(true);
		await seconds(20);
		expect(wrapper.find('.teaser__coming').text()).toBe('¡Suenan los cuernos!');
		expect(news[method]).toHaveBeenCalledTimes(1);
		news[method].mockResolvedValue([article(9, 'clan_war_start'), teaser, article(7, 'update')]);
		answer(null);
		await seconds(10);
		expect(news[method]).toHaveBeenCalledTimes(2);
		expect(wrapper.findAll('[data-news]').map(item => item.attributes('data-news'))).toEqual([
			'clan_war_start',
			'clan_war_teaser',
			'update'
		]);
		expect(wrapper.find('.teaser__wait').exists()).toBe(false);
	});

	it('takes the player from the banner to the teaser, even under other news', async () => {
		announced(at(DAY));
		const wrapper = await open([article(9, 'update'), teaser], '#guerra');
		expect(scrolled).toHaveBeenCalledWith('clan_war_teaser');
		expect(clockOf(wrapper)).toBe(true);
	});

	it('does not stop counting the next one because of an older war', async () => {
		announced(at(DAY));
		expect(clockOf(await open([teaser, article(3, 'clan_war_start')]))).toBe(true);
	});
});
