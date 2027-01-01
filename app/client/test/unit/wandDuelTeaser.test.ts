/**
 * What is seen before the duel of the wands: the banner that says that someone is coming, and the news of its teaser
 * with the time left, in the two pages of news.
 */
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { createI18n } from 'vue-i18n';

import WandDuelBanner from '../../src/components/wandDuel/WandDuelBanner.vue';
import WandDuelTeaser from '../../src/components/wandDuel/WandDuelTeaser.vue';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import NewsPage from '../../src/pages/NewsPage.vue';
import OfficialNewsPage from '../../src/pages/OfficialNewsPage.vue';
import { clockParts } from '../../src/utils/biosha/useBioshaClock';
import { wandDuelClock } from '../../src/utils/wandDuel/useWandDuel';

const service = vi.hoisted(() => ({ clock: vi.fn() }));
const news = vi.hoisted(() => ({ getOfficialPage: vi.fn(), getNewsPage: vi.fn() }));
const user = vi.hoisted(() => ({ isLogged: false, id: undefined as string | undefined }));
const route = vi.hoisted(() => ({ current: { hash: '' } }));
vi.mock('../../src/services/wandDuel.service', () => ({ WandDuelService: service }));
vi.mock('../../src/services/news.service', () => ({ NewsService: news }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => user }));
vi.mock('../../src/utils/getImgURL', () => ({ getImgURL: (dir: string, name: string) => `/${dir}/${name}.webp` }));
vi.mock('vue-router', async original => ({
	...(await original<typeof import('vue-router')>()),
	useRoute: () => route.current
}));
vi.mock('vue-toast-notification', () => ({ useToast: () => ({}) }));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = new Date('2027-01-03T12:00:00Z');
const languages = { ES, EN, FR, DE };
const global = (locale: keyof typeof languages = 'ES') => ({
	plugins: [createI18n({ legacy: false, globalInjection: true, locale, messages: languages as never })],
	directives: { tippy: {} },
	stubs: { RouterLink: RouterLinkStub, GameNewsEditor: true, TitleHeader: true, Roadmap: true, Poll: true },
	mocks: { $route: route.current, $toast: { open: () => undefined } }
});
const at = (ms: number) => new Date(Date.now() + ms).toISOString();
const CALM = { startAt: null, endAt: null, wand: null };
const answer = (clock: object) => service.clock.mockResolvedValue({ ...CALM, ...clock });
const seconds = async (count: number) => {
	await vi.advanceTimersByTimeAsync(count * 1000);
	await flushPromises();
};

// What is on the page shares one clock: nothing of a test may stay for the next one.
enableAutoUnmount(afterEach);

const scrolled = vi.fn();
beforeEach(() => {
	vi.useFakeTimers({ now, toFake: ['Date', 'setInterval', 'clearInterval'] });
	wandDuelClock.value = CALM;
	route.current = reactive({ hash: '' });
	// jsdom has no layout to scroll.
	Element.prototype.scrollIntoView = function (this: Element) {
		scrolled(this.getAttribute('data-news'));
	};
	answer(CALM);
});
afterEach(() => {
	vi.useRealTimers();
	vi.resetAllMocks();
});

describe('the days of the countdown', () => {
	it('goes down second by second, and never under zero', () => {
		expect(clockParts(6 * DAY + 12 * HOUR + 61_000)).toEqual({ days: 6, hours: 12, minutes: 1, seconds: 1 });
		expect(clockParts(DAY)).toEqual({ days: 1, hours: 0, minutes: 0, seconds: 0 });
		// The second that is running still counts.
		expect(clockParts(DAY - 1)).toEqual({ days: 1, hours: 0, minutes: 0, seconds: 0 });
		expect(clockParts(DAY - 1000)).toEqual({ days: 0, hours: 23, minutes: 59, seconds: 59 });
		expect(clockParts(-5)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
	});
});

describe('the banner before the duel', () => {
	const open = async (clock: object, locale: keyof typeof languages = 'ES') => {
		answer(clock);
		const wrapper = mount(WandDuelBanner, { global: global(locale) });
		await flushPromises();
		return wrapper;
	};
	const timer = (wrapper: Awaited<ReturnType<typeof open>>) => wrapper.find('[role=timer]');

	it('says that someone is coming and how long is left, without saying who, and leads to the news', async () => {
		const wrapper = await open({ startAt: at(6 * DAY + 12.5 * HOUR) });
		expect(wrapper.text()).toContain('Ya vienen…');
		expect(wrapper.text()).not.toMatch(/korgon|varita|duelo/i);
		expect(timer(wrapper).text()).toBe('6 días 12:30:00');
		expect(wrapper.find('img').attributes('src')).toBe('/wandDuel/teaser_eyes.webp');
		expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'NewsPage', hash: '#duelo' });
		await seconds(1);
		expect(timer(wrapper).text()).toBe('6 días 12:29:59');
		wrapper.unmount();
	});

	it('goes from two days to one, and then only counts hours', async () => {
		for (const [left, text] of [
			[2 * DAY, '2 días 00:00:00'],
			[2 * DAY - 1000, '1 día 23:59:59'],
			[DAY, '1 día 00:00:00'],
			[DAY - 1000, '23:59:59'],
			[1000, '00:00:01']
		] as const) {
			const wrapper = await open({ startAt: at(left) });
			expect(timer(wrapper).text()).toBe(text);
			wrapper.unmount();
		}
	});

	it('counts in the four languages', async () => {
		for (const [locale, text] of [
			['EN', 'They are coming… 3 days 00:00:00'],
			['FR', 'Ils arrivent… 3 jours 00:00:00'],
			['DE', 'Sie kommen … 3 Tage 00:00:00']
		] as const) {
			const wrapper = await open({ startAt: at(3 * DAY) }, locale);
			expect(wrapper.findAll('.duel-banner__title > *').map(part => part.text())).toEqual([
				text.slice(0, text.search(/ \d/)),
				text.slice(text.search(/ \d/) + 1)
			]);
			wrapper.unmount();
		}
	});

	it('says that they are here at zero, and turns into the one of the duel as soon as the server opens it', async () => {
		const wrapper = await open({ startAt: at(5000) });
		await seconds(5);
		expect(wrapper.text()).toBe('¡Ya están aquí!');
		const asked = service.clock.mock.calls.length;
		await seconds(10);
		expect(service.clock.mock.calls.length).toBe(asked + 1);
		expect(wrapper.text()).toBe('¡Ya están aquí!');
		answer({ endAt: at(48 * HOUR) });
		await seconds(10);
		expect(wrapper.text()).toContain('El duelo de las varitas');
		expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'WandDuelPage' });
		wrapper.unmount();
	});

	it('asks for the clock once for the whole page, and only now and then', async () => {
		answer({ startAt: at(3 * DAY) });
		const banner = mount(WandDuelBanner, { global: global() });
		const teaser = mount(WandDuelTeaser, { props: { content: 'Hola.' }, global: global() });
		await flushPromises();
		expect(service.clock).toHaveBeenCalledTimes(1);
		await seconds(50);
		expect(service.clock).toHaveBeenCalledTimes(1);
		banner.unmount();
		await seconds(10);
		expect(service.clock).toHaveBeenCalledTimes(2);
		teaser.unmount();
		await seconds(120);
		expect(service.clock).toHaveBeenCalledTimes(2);
	});
});

describe('the news of the teaser', () => {
	const content = 'Anoche alguien entró en su casa.\n\nÉl ya va de camino.\n\n## «Ya vienen.»\n\nEl mar no hace ruido.';
	const open = async (clock: object, props: object = {}, locale: keyof typeof languages = 'ES') => {
		answer(clock);
		const wrapper = mount(WandDuelTeaser, { props: { content, ...props }, global: global(locale) });
		await flushPromises();
		return wrapper;
	};
	const plates = (wrapper: Awaited<ReturnType<typeof open>>) =>
		wrapper.findAll('.teaser__plate').map(plate => plate.text());

	it('has the picture, the time left and the note of the Master apart', async () => {
		const wrapper = await open({ startAt: at(6 * DAY + 5 * HOUR + 4 * 60_000 + 3000) });
		expect(wrapper.find('.teaser__picture img').attributes('alt')).toBe(ES.wandDuel.teaser.picture);
		expect(wrapper.find('.teaser__coming').text()).toBe('Ya vienen…');
		expect(plates(wrapper)).toEqual(['6 días', '05 h', '04 min', '03 s']);
		expect(wrapper.find('blockquote').text()).toBe('«Ya vienen.»');
		expect(wrapper.findAll('.teaser__text').map(text => text.text())).toEqual([
			'Anoche alguien entró en su casa.',
			'Él ya va de camino.',
			'El mar no hace ruido.'
		]);
		await seconds(4);
		expect(plates(wrapper)).toEqual(['6 días', '05 h', '03 min', '59 s']);
		wrapper.unmount();
	});

	it('leaves the days out on the last one, and has nothing to count once they are here', async () => {
		const wrapper = await open({ startAt: at(DAY - 1000) });
		expect(plates(wrapper)).toEqual(['23 h', '59 min', '59 s']);
		vi.setSystemTime(Date.now() + DAY - 2000);
		await seconds(1);
		expect(wrapper.find('.teaser__coming').text()).toBe('¡Ya están aquí!');
		expect(plates(wrapper)).toEqual([]);
		wrapper.unmount();
	});

	it('keeps only its story once the duel has come out, or if there is none', async () => {
		for (const [clock, props] of [
			[{ startAt: at(DAY) }, { over: true }],
			[{ endAt: at(DAY) }, {}],
			[CALM, {}]
		]) {
			const wrapper = await open(clock, props);
			expect(wrapper.find('.teaser__wait').exists()).toBe(false);
			expect(wrapper.find('blockquote').exists()).toBe(true);
			wrapper.unmount();
		}
	});

	it('stays readable without the clock if the server does not answer', async () => {
		service.clock.mockRejectedValue(new Error('down'));
		const wrapper = mount(WandDuelTeaser, { props: { content }, global: global() });
		await flushPromises();
		expect(wrapper.find('.teaser__wait').exists()).toBe(false);
		expect(wrapper.findAll('.teaser__text')).toHaveLength(3);
		wrapper.unmount();
	});

	it.each(Object.entries(languages))('has its words in %s, and they do not say who is coming', async (lang, texts) => {
		const wrapper = await open({ startAt: at(DAY) }, {}, lang as keyof typeof languages);
		const { coming, here, days, picture } = texts.wandDuel.teaser;
		expect(wrapper.find('.teaser__coming').text()).toBe(coming);
		expect(plates(wrapper)[0]).toBe(`1 ${days.split(' | ')[0]}`);
		expect([coming, here, days, picture].join(' ')).not.toMatch(/korgon|varita|wand|baguette|zauberstab/i);
		wrapper.unmount();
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
	const teaser = article(8, 'wand_duel_teaser');
	const open = async (list: object[], hash = '') => {
		news[method].mockResolvedValue(list);
		route.current.hash = hash;
		const wrapper = mount(page as never, { global: global(), attachTo: document.body });
		await flushPromises();
		return wrapper;
	};
	const clockOf = (wrapper: Awaited<ReturnType<typeof open>>) => wrapper.find('.teaser__clock').exists();

	it('counts for visitors too, and the duel comes out on top by itself when it opens', async () => {
		answer({ startAt: at(20_000) });
		const wrapper = await open([teaser, article(7, 'update')]);
		expect(wrapper.find('.teaser__coming').text()).toBe('Ya vienen…');
		expect(clockOf(wrapper)).toBe(true);
		expect(news[method]).toHaveBeenCalledTimes(1);
		await seconds(20);
		expect(wrapper.find('.teaser__coming').text()).toBe('¡Ya están aquí!');
		news[method].mockResolvedValue([article(9, 'wand_duel_start'), teaser, article(7, 'update')]);
		answer({ endAt: at(48 * HOUR) });
		await seconds(10);
		expect(news[method]).toHaveBeenCalledTimes(2);
		expect(wrapper.findAll('[data-news]').map(item => item.attributes('data-news'))).toEqual([
			'wand_duel_start',
			'wand_duel_teaser',
			'update'
		]);
		expect(wrapper.find('.teaser__wait').exists()).toBe(false);
		wrapper.unmount();
	});

	it('takes the player from the banner to the teaser, even under other news', async () => {
		answer({ startAt: at(DAY) });
		const wrapper = await open([article(9, 'update'), teaser], '#duelo');
		expect(scrolled).toHaveBeenCalledWith('wand_duel_teaser');
		expect(wrapper.find('.teaser').exists()).toBe(true);
		expect(clockOf(wrapper)).toBe(true);
		wrapper.unmount();
	});

	it('does not stop counting the next one because of an older duel', async () => {
		answer({ startAt: at(DAY) });
		const wrapper = await open([teaser, article(3, 'wand_duel_start')]);
		expect(clockOf(wrapper)).toBe(true);
		wrapper.unmount();
	});

	it('still opens the news of Biosha with his link', async () => {
		const wrapper = await open([article(9, 'update'), article(5, 'biosha_hack')], '#biosha');
		expect(scrolled).toHaveBeenCalledWith('biosha_hack');
		expect(wrapper.find('.hacked').exists()).toBe(true);
		wrapper.unmount();
	});
});
