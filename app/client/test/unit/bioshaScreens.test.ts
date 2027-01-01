/**
 * The screens of Biosha Attack: the hacked news, the page of Biosha and its texts in the four languages.
 */
import type { BioshaResponse } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { BIOSHA_DURATION_MS, BIOSHA_TAUNTS } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import BioshaBanner from '../../src/components/biosha/BioshaBanner.vue';
import HackedNews from '../../src/components/biosha/HackedNews.vue';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import BioshaPage from '../../src/pages/BioshaPage.vue';
import { clockText } from '../../src/utils/biosha/useBioshaClock';

const service = vi.hoisted(() => ({ get: vi.fn(), attack: vi.fn(), clock: vi.fn() }));
const user = vi.hoisted(() => ({ isLogged: true, id: 'me' }));
const handle = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/biosha.service', () => ({ BioshaService: service }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => user }));
vi.mock('../../src/utils/errorHandler', () => ({ errorHandler: { handle } }));
vi.mock('../../src/fight/transpileFight', () => ({
	resolveFightingPlace: () => ({ bg: 'forcebrut' }),
	transpileFight: () => [{ action: 'add' }]
}));
vi.mock('../../src/components/fight/FightAnimation.vue', () => ({
	__esModule: true,
	default: { name: 'FightAnimation', props: ['fight'], emits: ['animationEnded'], template: '<div class="fight"/>' }
}));
vi.mock('../../src/components/utils/TitleHeader.vue', () => ({
	default: { props: ['header'], template: '<h1>{{ header }}</h1>' }
}));
vi.mock('vue-router', async original => ({
	...(await original<typeof import('vue-router')>()),
	useRoute: () => ({ params: { id: '7' } })
}));
vi.mock('vue-toast-notification', () => ({ useToast: () => ({}) }));

const HOUR = 3_600_000;
const now = new Date('2026-12-28T12:00:00Z');
const global = () => ({
	plugins: [createI18n({ legacy: false, locale: 'ES', messages: { ES } as never })],
	directives: { tippy: {} },
	stubs: { RouterLink: RouterLinkStub },
	mocks: { getImgURL: () => '/img.webp', formatContent: (text: string) => text }
});

const response = (event: object | null = {}, player: object = {}, cost: object = {}): BioshaResponse =>
	({
		event: event && {
			id: 1,
			status: 'active',
			life: 39.5,
			startAt: new Date(now.getTime() - 3 * HOUR).toISOString(),
			endAt: new Date(now.getTime() + 45 * HOUR).toISOString(),
			defeatedAt: null,
			finisher: null,
			fighters: 2,
			...event
		},
		player: { nextAttackAt: null, damage: 0, attacks: 0, bestAttack: 0, position: null, ...player },
		ranking: [
			{ position: 1, userId: 'other', name: 'Rival', damage: 4790, attacks: 6, bestAttack: 860 },
			{ position: 2, userId: 'me', name: 'Yo', damage: 1337, attacks: 1, bestAttack: 1337 }
		],
		cost: { dinoz: 3, potions: 0, stock: 5, ...cost }
	}) as unknown as BioshaResponse;

async function openPage(answer = response()) {
	service.get.mockResolvedValue(answer);
	const wrapper = mount(BioshaPage, { global: global() });
	await flushPromises();
	return wrapper;
}

beforeEach(() => {
	vi.useFakeTimers({ now, toFake: ['Date', 'setInterval', 'clearInterval'] });
	user.isLogged = true;
});
afterEach(() => {
	vi.useRealTimers();
	vi.resetAllMocks();
});

// jsdom has no layout to scroll.
Element.prototype.scrollIntoView = vi.fn();

describe('the clock', () => {
	it('counts hours over 24 and never goes under zero', () => {
		expect(clockText(48 * HOUR)).toBe('48:00:00');
		expect(clockText(45 * HOUR - 1000)).toBe('44:59:59');
		expect(clockText(-5)).toBe('00:00:00');
	});
});

describe('the hacked news', () => {
	const content = 'JA JA JA JA. Soy Biosha.\n\n## Resistirse\n\n- Vengan\n\nNi así me van a despeinar.';
	const open = (props = {}) =>
		mount(HackedNews, {
			props: { content, publishedAt: new Date(now.getTime() - HOUR), ...props },
			global: global()
		});

	it('shows the codes, the countdown and every word of Biosha, without his life or the ranking', async () => {
		const wrapper = open();
		expect(wrapper.find('.hacked__code').text()).toContain('admins/aethry ..... LOCKED');
		expect(wrapper.find('.hacked__clock').text()).toContain('119:00:00');
		expect(wrapper.findAll('.hacked__text').map(text => text.text())).toEqual([
			'JA JA JA JA. Soy Biosha.',
			'Ni así me van a despeinar.'
		]);
		expect(wrapper.text()).not.toMatch(/ranking|clasificaci|vida|[35]0.?000/i);
		await vi.advanceTimersByTimeAsync(1000);
		expect(wrapper.find('.hacked__clock').text()).toContain('118:59:59');
		wrapper.unmount();
	});

	it('stops the countdown when the time is up or Biosha has already fallen', () => {
		for (const wrapper of [
			open({ publishedAt: new Date(now.getTime() - BIOSHA_DURATION_MS - HOUR) }),
			open({ over: true })
		]) {
			expect(wrapper.find('.hacked__clock').text()).toBe('El plazo de Biosha ha terminado');
			wrapper.unmount();
		}
	});

	it('links to the ranking only for who can open it', () => {
		expect(open().findComponent(RouterLinkStub).props('to')).toEqual({ name: 'RankingBiosha' });
		user.isLogged = false;
		expect(open().findComponent(RouterLinkStub).exists()).toBe(false);
	});
});

describe('the banner of every page', () => {
	const open = async (endAt: string | null, finalPhase = false) => {
		service.clock.mockResolvedValue({ endAt, finalPhase });
		const wrapper = mount(BioshaBanner, { global: global() });
		await flushPromises();
		return wrapper;
	};

	it('has the title and the time left, and leads to the news of Biosha', async () => {
		const wrapper = await open(new Date(now.getTime() + 100 * HOUR).toISOString());
		expect(wrapper.text()).toContain('Biosha Attack');
		expect(wrapper.find('[role=timer]').text()).toBe('100:00:00');
		expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'NewsPage', hash: '#biosha' });
		await vi.advanceTimersByTimeAsync(1000);
		expect(wrapper.find('[role=timer]').text()).toBe('99:59:59');
		// He falls: a minute later it is gone.
		service.clock.mockResolvedValue({ endAt: null });
		await vi.advanceTimersByTimeAsync(60_000);
		await flushPromises();
		expect(wrapper.find('[role=timer]').exists()).toBe(false);
		wrapper.unmount();
	});

	it('announces the double damage and the final phase, and says when each one is on', async () => {
		const calm = await open(new Date(now.getTime() + 48 * HOUR + 1000).toISOString());
		expect(calm.text()).toContain('Los 2 últimos días recibe el doble de daño');
		expect(calm.text()).toContain('Con el 10 % de su vida empieza su fase final');
		expect(calm.find('.biosha-banner__on').exists()).toBe(false);
		// The last two days start while the page is open.
		await vi.advanceTimersByTimeAsync(1000);
		expect(calm.findAll('.biosha-banner__on').map(note => note.text())).toEqual(['¡Recibe el doble de daño!']);
		calm.unmount();
		const final = await open(new Date(now.getTime() + 60 * HOUR).toISOString(), true);
		expect(final.findAll('.biosha-banner__on').map(note => note.text())).toEqual([
			'¡Fase final! +20 % de oro y experiencia'
		]);
		final.unmount();
	});

	it('comes out on its own when the event starts, and stays hidden if the server does not answer', async () => {
		const wrapper = await open(null);
		expect(wrapper.findComponent(RouterLinkStub).exists()).toBe(false);
		service.clock.mockRejectedValue(new Error('down'));
		await vi.advanceTimersByTimeAsync(60_000);
		await flushPromises();
		expect(wrapper.findComponent(RouterLinkStub).exists()).toBe(false);
		service.clock.mockResolvedValue({ endAt: new Date(Date.now() + HOUR).toISOString() });
		await vi.advanceTimersByTimeAsync(60_000);
		await flushPromises();
		expect(wrapper.find('[role=timer]').text()).toBe('00:59:00');
		wrapper.unmount();
	});
});

describe('the page of Biosha', () => {
	it('shows his life, the time left and who hits him hardest', async () => {
		const wrapper = await openPage();
		expect(wrapper.find('h1').text()).toBe('Biosha Attack');
		expect(wrapper.find('[role=progressbar]').attributes('aria-valuenow')).toBe('39.5');
		expect(wrapper.find('[role=timer]').text()).toBe('45:00:00');
		// The bar is all they see of his life.
		expect(wrapper.find('.biosha-life').text().replace('45:00:00', '')).not.toMatch(/\d/);
		expect(wrapper.find('.biosha__attack').text()).toBe('Atacar a Biosha');
		expect(wrapper.text()).toContain('cada 5 minutos, todas las veces que quieras');
		expect(wrapper.find('.biosha-board__me').text()).toContain('Yo');
		wrapper.unmount();
	});

	it('shows his other look in the final phase, and the double damage only in the last two days', async () => {
		const calm = await openPage(response({ endAt: new Date(now.getTime() + 60 * HOUR).toISOString() }));
		expect(calm.find('.biosha__boss').attributes('alt')).toBe(ES.biosha.boss);
		expect(calm.find('.biosha-life__note').exists()).toBe(false);
		calm.unmount();
		const final = await openPage(response({ life: 9.5, finalPhase: true }));
		expect(final.find('.biosha__boss').attributes('alt')).toBe(ES.biosha.bossRage);
		expect(final.findAll('.biosha-life__note').map(note => note.text())).toEqual([
			ES.biosha.finalNow,
			ES.biosha.weakNow
		]);
		final.unmount();
	});

	it('attacks once with the Dino of the page, and lets the player skip to the result', async () => {
		const wrapper = await openPage();
		service.attack.mockResolvedValue({
			fighters: [],
			history: [],
			result: false,
			goldEarned: 6100,
			xpEarned: 159,
			levelUp: true,
			biosha: {
				damage: 379,
				totalDamage: 1716,
				position: 2,
				defeated: false,
				eggRank: 'S',
				eggs: 2
			}
		});
		const button = wrapper.find('.biosha__attack');
		await Promise.all([button.trigger('click'), button.trigger('click')]);
		expect(service.attack).toHaveBeenCalledTimes(1);
		await flushPromises();
		await vi.dynamicImportSettled();
		await flushPromises();
		expect(service.get).toHaveBeenCalledWith(7, undefined);
		expect(service.attack.mock.calls).toEqual([[7, 0]]);
		expect(wrapper.find('.fight').exists()).toBe(true);
		expect(wrapper.find('.biosha-result').text()).not.toContain('379');
		await wrapper.find('.biosha-result button').trigger('click');
		const result = wrapper.find('.biosha-result').text();
		expect(result).toContain('Le quitaste 379 puntos de vida a Biosha.');
		expect(result).toMatch(/Ganaste 6.?100 de oro y 159 de experiencia\./);
		expect(result).toContain('¡Encontraste un huevo de rango S! Llevas 2 de 3.');
		expect(result).toContain('¡Hay un Dino listo para subir de nivel!');
		await wrapper.find('.biosha-result button').trigger('click');
		expect(wrapper.find('.fight').exists()).toBe(false);
		expect(wrapper.find('.biosha__attack').exists()).toBe(true);
		wrapper.unmount();
	});

	it('says what the attack takes, and asks for the potions that are missing', async () => {
		const actions = await openPage();
		expect(actions.find('.biosha__cost').text()).toBe('Este ataque gasta una acción de cada uno de tus 3 Dinos.');
		actions.unmount();
		const potions = await openPage(response({}, {}, { potions: 2 }));
		expect(potions.find('.biosha__cost').text()).toBe('Este ataque gasta 2 Pociones de la Bruja Lola. Tienes 5.');
		service.attack.mockRejectedValue(new Error('stop'));
		await potions.find('.biosha__attack').trigger('click');
		expect(service.attack).toHaveBeenCalledWith(7, 2);
		potions.unmount();
		const poor = await openPage(response({}, {}, { potions: 3, stock: 1 }));
		expect(poor.find('.biosha__cost').text()).toContain('necesitas 3 Pociones de la Bruja Lola y tienes 1.');
		expect(poor.find('.biosha__attack').attributes('disabled')).toBeDefined();
		poor.unmount();
	});

	it('says that the attack is waiting for its turn', async () => {
		const wrapper = await openPage();
		service.attack.mockReturnValue(new Promise(() => undefined));
		await wrapper.find('.biosha__attack').trigger('click');
		expect(wrapper.find('.biosha__attack').text()).toBe('Esperando tu turno…');
		expect(wrapper.find('.biosha__attack').attributes('disabled')).toBeDefined();
		wrapper.unmount();
	});

	it('counts the five minutes to the next attack, and then lets the player attack', async () => {
		const wrapper = await openPage(response({}, { nextAttackAt: new Date(now.getTime() + 2000).toISOString() }));
		expect(wrapper.text()).toContain('Podrás volver a atacar en 00:00:02.');
		expect(wrapper.find('.biosha__attack').attributes('disabled')).toBeDefined();
		await vi.advanceTimersByTimeAsync(2000);
		expect(wrapper.text()).not.toContain('Podrás volver a atacar');
		expect(wrapper.find('.biosha__attack').attributes('disabled')).toBeUndefined();
		wrapper.unmount();
	});

	it('shows one prize for everyone', async () => {
		const wrapper = await openPage();
		expect(wrapper.find('.biosha-prizes h3').text()).toBe('Premio para todos si Biosha cae');
		expect(wrapper.findAll('.biosha-prizes__prize').map(prize => prize.text())).toEqual([
			'×1',
			'×10',
			'×1 F–SSS',
			'×50'
		]);
		wrapper.unmount();
	});

	it('looks again at Biosha when an attack is refused', async () => {
		const wrapper = await openPage();
		service.attack.mockRejectedValue(new Error('biosha.defeated'));
		service.get.mockResolvedValue(response({ status: 'defeated', life: 0, finisher: { id: 'other', name: 'Rival' } }));
		await wrapper.find('.biosha__attack').trigger('click');
		await flushPromises();
		expect(handle).toHaveBeenCalledTimes(1);
		expect(wrapper.text()).toContain('Biosha ha caído. Aethry y Freenzy están libres.');
		expect(wrapper.text()).toContain('Golpe final: Rival.');
		expect(wrapper.find('.biosha__attack').exists()).toBe(false);
		wrapper.unmount();
	});

	it('refreshes the shared life every 30 seconds, and stays quiet without an event', async () => {
		const wrapper = await openPage();
		service.get.mockResolvedValue(response({ life: 12 }));
		await vi.advanceTimersByTimeAsync(30_000);
		await flushPromises();
		expect(wrapper.find('[role=progressbar]').attributes('aria-valuenow')).toBe('12');
		wrapper.unmount();
		const empty = await openPage(response(null));
		expect(empty.text()).toContain('No hay ninguna batalla contra Biosha en este momento.');
		empty.unmount();
	});
});

describe('the texts', () => {
	const keys = (value: unknown, path = ''): string[] =>
		typeof value === 'object' && value
			? Object.entries(value).flatMap(([key, child]) => keys(child, `${path}.${key}`))
			: [path];

	it('are the same in the four languages, with the title the event chose', () => {
		for (const locale of [ES, EN, FR, DE]) {
			expect(keys(locale.biosha)).toEqual(keys(ES.biosha));
			expect(keys(locale.toast.biosha)).toEqual(keys(ES.toast.biosha));
			expect(locale.biosha.title).toBe('Biosha Attack');
			expect(locale.pageTitle.biosha).toContain(locale.biosha.title);
			expect(locale.action.name.biosha && locale.action.description.biosha).toBeTruthy();
			expect(locale.fight.monster.biosha).toBe('Biosha');
			expect(Object.keys(locale.biosha.taunts)).toEqual([...BIOSHA_TAUNTS]);
			const lines = [...Object.values(locale.biosha.taunts), locale.biosha.rageOpening];
			expect(new Set(lines).size).toBe(27);
			for (const line of lines) expect(line.trim()).not.toBe('');
			const { BioshaBinary, BioshaReboot, BioshaVirus } = locale.skill.name;
			expect(new Set([BioshaBinary, BioshaReboot, BioshaVirus]).size).toBe(3);
			expect(locale.notifications.bioshaReward).toContain('{rewards}');
		}
	});
});
