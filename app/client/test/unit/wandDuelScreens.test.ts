/**
 * The screens of the duel of the wands: the banner of every page, its own page, what a fight leaves on the shield and
 * all its texts in the four languages.
 */
import { wandDuelDialog } from '@dinorpg/core/models/dialogs/data/wandDuel.dialog.js';
import { type Wand, type WandDuelResponse, WANDS } from '@dinorpg/core/models/wandDuel/wandDuel.js';
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import WandDuelBanner from '../../src/components/wandDuel/WandDuelBanner.vue';
import WandDuelResult from '../../src/components/wandDuel/WandDuelResult.vue';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import WandDuelPage from '../../src/pages/WandDuelPage.vue';
import { wandDuelClock } from '../../src/utils/wandDuel/useWandDuel';

const service = vi.hoisted(() => ({ get: vi.fn(), clock: vi.fn() }));
const user = vi.hoisted(() => ({ isLogged: true, id: 'me' }));
const handle = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/wandDuel.service', () => ({ WandDuelService: service }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => user }));
vi.mock('../../src/utils/errorHandler', () => ({ errorHandler: { handle } }));
vi.mock('../../src/utils/getImgURL', () => ({ getImgURL: (dir: string, name: string) => `/${dir}/${name}.webp` }));
vi.mock('../../src/components/utils/TitleHeader.vue', () => ({
	default: { props: ['header'], template: '<h1>{{ header }}</h1>' }
}));
vi.mock('vue-toast-notification', () => ({ useToast: () => ({}) }));

const HOUR = 3_600_000;
const now = new Date('2027-01-09T12:00:00Z');
const languages = { ES, EN, FR, DE };
const global = (locale: keyof typeof languages = 'ES') => ({
	plugins: [createI18n({ legacy: false, globalInjection: true, locale, messages: languages as never })],
	directives: { tippy: {} },
	stubs: { RouterLink: RouterLinkStub },
	mocks: { getImgURL: () => '/img.webp', formatContent: (text: string) => text }
});
const at = (hours: number) => new Date(now.getTime() + hours * HOUR).toISOString();
const shield = (life: Partial<Record<Wand, number>> = {}) => WANDS.map(wand => ({ wand, life: life[wand] ?? 100 }));
const CALM = { startAt: null, endAt: null, wand: null };

beforeEach(() => {
	vi.useFakeTimers({ now, toFake: ['Date', 'setInterval', 'clearInterval'] });
	wandDuelClock.value = CALM;
	service.clock.mockResolvedValue(CALM);
});
afterEach(() => {
	vi.useRealTimers();
	vi.resetAllMocks();
});

describe('the banner of every page', () => {
	const open = async (clock: object) => {
		service.clock.mockResolvedValue({ ...CALM, ...clock });
		const wrapper = mount(WandDuelBanner, { global: global() });
		await flushPromises();
		return wrapper;
	};

	it('has the time left, the wand of the account, and leads to the page of the duel', async () => {
		const wrapper = await open({ endAt: at(36), wand: 'water' });
		expect(wrapper.text()).toContain('El duelo de las varitas');
		expect(wrapper.find('[role=timer]').text()).toBe('36:00:00');
		expect(wrapper.find('img').attributes('src')).toBe('/wandDuel/wand_water.webp');
		expect(wrapper.text()).not.toContain('Universidad');
		expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'WandDuelPage' });
		await vi.advanceTimersByTimeAsync(1000);
		expect(wrapper.find('[role=timer]').text()).toBe('35:59:59');
		wrapper.unmount();
	});

	it('sends to the University whoever has no wand yet', async () => {
		const wrapper = await open({ endAt: at(36) });
		expect(wrapper.text()).toContain('Tu varita te espera en la Universidad');
		service.clock.mockResolvedValue({ ...CALM, endAt: at(36), wand: 'air' });
		await vi.advanceTimersByTimeAsync(60_000);
		await flushPromises();
		expect(wrapper.text()).not.toContain('Universidad');
		wrapper.unmount();
	});

	it('comes out on its own when the duel starts, and goes away when it ends', async () => {
		const wrapper = await open(CALM);
		expect(wrapper.find('a').exists()).toBe(false);
		service.clock.mockRejectedValue(new Error('down'));
		await vi.advanceTimersByTimeAsync(60_000);
		await flushPromises();
		expect(wrapper.find('a').exists()).toBe(false);
		service.clock.mockResolvedValue({ ...CALM, endAt: new Date(Date.now() + 90_000).toISOString() });
		await vi.advanceTimersByTimeAsync(60_000);
		await flushPromises();
		expect(wrapper.find('[role=timer]').text()).toBe('00:00:30');
		await vi.advanceTimersByTimeAsync(30_000);
		expect(wrapper.find('[role=timer]').exists()).toBe(false);
		wrapper.unmount();
	});
});

describe('the page of the duel', () => {
	const response = (duel: object | null = {}, player: object = {}): WandDuelResponse =>
		({
			duel: duel && {
				id: 1,
				status: 'active',
				startAt: at(-12),
				endAt: at(36),
				shield: shield({ fire: 42.5, air: 0 }),
				duelists: 2,
				...duel
			},
			player: { wand: 'fire', damage: 7, fights: 2, position: 2, ...player },
			ranking: [
				{ position: 1, userId: 'other', name: 'Rival', wand: 'wood', damage: 4790, fights: 900 },
				{ position: 2, userId: 'me', name: 'Yo', wand: 'fire', damage: 7, fights: 2 }
			]
		}) as WandDuelResponse;
	const open = async (answer = response()) => {
		service.get.mockResolvedValue(answer);
		const wrapper = mount(WandDuelPage, { global: global() });
		await flushPromises();
		return wrapper;
	};

	it('shows the five parts of the shield, the wand of the account and who wears it down the most', async () => {
		const wrapper = await open();
		expect(wrapper.find('h1').text()).toBe('El duelo de las varitas');
		const bars = wrapper.findAll('[role=progressbar]');
		expect(bars.map(bar => [bar.attributes('aria-label'), bar.attributes('aria-valuenow')])).toEqual([
			['Escudo de fuego', '42.5'],
			['Escudo de agua', '100'],
			['Escudo de rayo', '100'],
			['Escudo de madera', '100'],
			['Escudo de aire', '0']
		]);
		// The one who has lost his part of the shield has fallen.
		const band = wrapper.findAll('.duel-band__korgon').map(korgon => korgon.find('img').attributes('src'));
		expect(band).toEqual([
			...['fire', 'water', 'lightning', 'wood'].map(wand => `/wandDuel/korgon_${wand}.webp`),
			'/wandDuel/fallen_air.webp'
		]);
		expect(wrapper.findAll('.duel-band__ball')).toHaveLength(4);
		expect(wrapper.find('[role=timer]').text()).toBe('36:00:00');
		expect(wrapper.find('.duel__wand').text()).toBe('Varita de fuego');
		expect(wrapper.find('.duel-board__mine').text()).toBe('Vas en el puesto 2 con 7 de desgaste.');
		expect(wrapper.find('.duel-board__me').text()).toContain('Yo');
		const [spheres, napodino] = wrapper.findAll('.duel__prizes');
		expect(spheres.findAll('img')).toHaveLength(5);
		expect(spheres.text()).toBe('×2 Esferas elementales al azar');
		expect(napodino.find('img').attributes('src')).toBe('/item/item_golden_napodino.webp');
		expect(napodino.text()).toBe('×1 Napodino de oro');
		expect(wrapper.text()).toContain(ES.wandDuel.rules);
		wrapper.unmount();
	});

	it('tells how it ended', async () => {
		const ending = async (duel: object) => {
			const wrapper = await open(response(duel));
			const text = wrapper.find('.duel__panel').text();
			// With no more bands around, how they choose whom to go after is of no use.
			expect(wrapper.text()).not.toContain(ES.wandDuel.rules);
			wrapper.unmount();
			return text;
		};
		const won = await ending({ status: 'won' });
		expect(won).toContain(ES.wandDuel.won);
		expect(won).toContain('36:00:00');
		expect(await ending({ status: 'won', endAt: at(-1) })).toContain(ES.wandDuel.wonOver);
		const lost = await ending({ status: 'lost', endAt: at(-1) });
		expect(lost).toContain(ES.wandDuel.lost);
		expect(lost).not.toContain(':');
	});

	it('sends to the University who has no wand, and has nobody in the board at first', async () => {
		const wrapper = await open({
			...response({ shield: shield(), duelists: 0 }, { wand: null, position: null, damage: 0, fights: 0 }),
			ranking: []
		});
		expect(wrapper.find('.duel__wand').text()).toBe('Tu varita te espera en la Universidad');
		expect(wrapper.find('.duel-board__mine').exists()).toBe(false);
		expect(wrapper.text()).toContain(ES.wandDuel.empty);
		wrapper.unmount();
	});

	it('looks at the shield every 30 seconds while it lasts, and says when there is no duel', async () => {
		const wrapper = await open();
		service.get.mockResolvedValue(response({ status: 'won', shield: shield({ fire: 0 }) }));
		await vi.advanceTimersByTimeAsync(30_000);
		await flushPromises();
		expect(wrapper.find('[role=progressbar]').attributes('aria-valuenow')).toBe('0');
		await vi.advanceTimersByTimeAsync(90_000);
		expect(service.get).toHaveBeenCalledTimes(2);
		wrapper.unmount();
		const empty = await open(response(null));
		expect(empty.text()).toContain('No hay ningún duelo en este momento.');
		empty.unmount();
	});
});

describe('what a fight leaves on the shield', () => {
	const open = (duel: object, locale: keyof typeof languages = 'ES') =>
		mount(WandDuelResult, {
			props: { duel: { mask: 'wood', beaten: 3, damage: 3, double: false, shield: shield({ wood: 80 }), ...duel } },
			global: global(locale)
		});

	it('tells how many Korgons fell and whether they count twice', () => {
		expect(open({}).find('p').text()).toBe('Cayeron 3 Korgons de máscara verde.');
		expect(open({ beaten: 1, double: true }).find('p').text()).toBe(
			'Cayó 1 Korgon de máscara verde. Son del elemento de tu varita: el escudo se desgasta el doble.'
		);
		const none = open({ beaten: 0, damage: 0, double: true });
		expect(none.find('p').text()).toBe('No cayó ningún Korgon y el escudo sigue igual.');
		expect(none.find('.duel-bars__part--hit').exists()).toBe(false);
		expect(open({}).find('.duel-bars__part--hit [role=progressbar]').attributes('aria-valuenow')).toBe('80');
	});

	it('celebrates only the fight that brings the whole shield down', () => {
		const down = { fire: 0, water: 0, lightning: 0, wood: 0, air: 0 };
		expect(
			open({ shield: shield({ ...down, air: 0.5 }) })
				.find('.duel-result__won')
				.exists()
		).toBe(false);
		expect(
			open({ shield: shield(down) })
				.find('.duel-result__won')
				.text()
		).toMatch(/^El escudo de los Korgons ha caído/);
	});

	it('reads well in the four languages', () => {
		expect(open({}, 'EN').find('p').text()).toBe('3 Korgons with the green mask fell.');
		expect(open({ beaten: 1 }, 'FR').find('p').text()).toBe('1 Korgon au masque vert est tombé.');
		expect(open({ mask: 'air' }, 'DE').find('p').text()).toBe('3 Korgons mit der lila Maske sind gefallen.');
	});
});

describe.each(Object.entries(languages))('the texts in %s', (_lang, texts) => {
	const read = (path: string) =>
		path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], texts);

	it('has everything that the Elemental Master says, and each wand with the colour of its mask', () => {
		const { phases, links } = wandDuelDialog;
		const keys = [...Object.values(phases), ...Object.values(links)].map(({ text }) => String(text));
		expect(keys).toHaveLength(25);
		for (const key of keys) expect(read(key), key).toMatch(/\S/);
		// The first line of each wand is its own.
		const said = WANDS.map(wand => String(read(`npc.elMaster.wand.dialog.${wand}`)));
		expect(new Set(said.map(text => text.split('!')[1])).size).toBe(5);
		for (const text of said) expect(text).not.toMatch(/\{|\}/);
	});

	it('has the notice, the history and the page, without names of other stories', () => {
		for (const key of ['notifications.wandDuelReward', 'fight.step.enchant', 'pageTitle.wandDuel', 'wandDuel.rules'])
			expect(read(key), key).toMatch(/\S/);
		expect(read('notifications.wandDuelReward')).toContain('{rewards}');
		expect(read('fight.step.enchant')).toContain('{fighter}');
		for (const wand of WANDS) {
			expect(read(`wandDuel.wand.${wand}`)).toMatch(/\S/);
			expect(read(`wandDuel.beaten.${wand}`)).toMatch(/\{count\}[^|]+\|[^|]*\{count\}/);
		}
		expect(Object.keys(texts.wandDuel).sort()).toEqual(Object.keys(ES.wandDuel).sort());
		expect(JSON.stringify([texts.wandDuel, texts.npc.elMaster.wand])).not.toMatch(/potter|hogwarts|voldemort|muggle/i);
	});
});
