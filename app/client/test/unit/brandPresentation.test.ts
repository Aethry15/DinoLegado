import { statSync } from 'node:fs';
import { resolve } from 'node:path';

import { GameTheme } from '@dinorpg/core/models/game/gameEvents.js';
import type { PublicBrandVariant } from '@dinorpg/core/models/game/publicGameConfig.js';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defineComponent, h, reactive } from 'vue';
import { createI18n } from 'vue-i18n';
import { createMemoryHistory, createRouter } from 'vue-router';

import BrandLogo from '../../src/components/common/BrandLogo.vue';
import AuthMenu from '../../src/components/tools/AuthMenu.vue';
import { usePublicBrand } from '../../src/composables/usePublicBrand';
import { brandLogos, homeLogo } from '../../src/config/brandAssets';
import { DEFAULT_GAME_THEME } from '../../src/config/gameTheme.config';
import eventBus from '../../src/events';
import de from '../../src/i18n/locales/DE.json';
import en from '../../src/i18n/locales/EN.json';
import es from '../../src/i18n/locales/ES.json';
import fr from '../../src/i18n/locales/FR.json';
import HomePage from '../../src/pages/HomePage.vue';
import MainPage from '../../src/pages/MainPage.vue';
import { UserService } from '../../src/services';

const session = { isLogged: false };
const theme = reactive<{ theme: GameTheme }>({ theme: GameTheme.DEFAULT });
vi.mock('../../src/store/gameConfigStore', () => ({ gameConfigStore: () => theme }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => session }));
vi.mock('../../src/components/fight/FightAnimation.vue', () => ({ default: { template: '<div />' } }));
enableAutoUnmount(afterEach);

const locales = { ES: es, FR: fr, EN: en, DE: de };
const i18n = () => createI18n({ locale: 'ES', fallbackLocale: 'ES', messages: locales });
const brandResponse = (variant: string) => Response.json({ variant });
const endpoints = vi.fn<typeof fetch>();

beforeEach(() => {
	session.isLogged = false;
	theme.theme = GameTheme.DEFAULT;
	endpoints.mockReset().mockResolvedValue(brandResponse('classic'));
	vi.stubGlobal('fetch', endpoints);
	vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});

afterEach(() => {
	eventBus.off('authMenu');
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

it.each(Object.keys(brandLogos) as PublicBrandVariant[])(
	'renders the approved %s wordmark with the same masthead and gem dimensions',
	async variant => {
		const logo = mount(BrandLogo);
		const gem = logo.get('.brand-gem').attributes('src');
		await logo.setProps({ variant });
		expect(logo.attributes()).toMatchObject({ role: 'img', 'aria-label': 'DinoLegado', 'data-variant': variant });
		expect(logo.get('.wordmark').attributes()).toMatchObject({
			src: brandLogos[variant],
			alt: '',
			width: '2170',
			height: '725'
		});
		expect(logo.get('.brand-gem').attributes()).toMatchObject({ src: gem, alt: '', width: '237', height: '275' });
	}
);

it('the logo and the background weigh little: nobody sees the page before downloading them', () => {
	const weight = (image: string) => statSync(resolve(import.meta.dirname, `../..${image}`)).size;
	for (const logo of Object.values(brandLogos)) expect(weight(logo), logo).toBeLessThan(150_000);
	const { sky, header, core, footer } = DEFAULT_GAME_THEME;
	expect([sky, header, core, footer].reduce((total, image) => total + weight(image), 0)).toBeLessThan(300_000);
});

async function mountGameHeader() {
	const BlankPage = { template: '<div />' };
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{ name: 'Start', path: '/start', component: BlankPage },
			// Guests are sent to the home page by the logo.
			{ name: 'HomePage', path: '/', component: BlankPage },
			{ name: 'NewsPage', path: '/news', component: BlankPage }
		]
	});
	await router.push('/start');
	const header = mount(MainPage, {
		global: {
			plugins: [router, i18n()],
			stubs: { RightPanel: true, LeftPanel: true, TutorialObjective: true, TutorialHelpers: true }
		}
	});
	await flushPromises();
	return { header, router };
}

it.each([
	[GameTheme.EASTER, 'christmas'],
	[GameTheme.APRIL_FOOLS, 'anniversary'],
	[GameTheme.BASTILLE_DAY, 'anniversary'],
	[GameTheme.VALENTINE, 'anniversary']
] as const)('keeps the shared background, server logo and signed-in news link for %s', async (gameTheme, variant) => {
	session.isLogged = true;
	theme.theme = gameTheme;
	endpoints.mockResolvedValueOnce(brandResponse(variant));
	const { header, router } = await mountGameHeader();
	const style = header.get('.mainpage').attributes('style');
	expect(style).toContain(DEFAULT_GAME_THEME.header);
	expect(style).toContain(DEFAULT_GAME_THEME.footer);
	expect(header.findAll('[data-testid="brand-home-link"]')).toHaveLength(1);
	const link = header.get('[data-testid="brand-home-link"]');
	expect(link.attributes()).toMatchObject({ href: '/news', 'aria-label': es.brand.newsLink });
	expect(link.get('[data-testid="brand-wordmark"]').attributes('data-variant')).toBe(variant);
	expect(link.get('.wordmark').attributes('src')).toBe(brandLogos[variant]);
	expect(link.findAll('.brand-gem')).toHaveLength(1);
	await link.trigger('click', { button: 0 });
	await flushPromises();
	expect(router.currentRoute.value.name).toBe('NewsPage');
});

it('sends guests to the public home page through the logo', async () => {
	const { header, router } = await mountGameHeader();
	const link = header.get('[data-testid="brand-home-link"]');
	expect(link.attributes()).toMatchObject({ href: '/', 'aria-label': es.brand.homeLink });
	await link.trigger('click', { button: 0 });
	await flushPromises();
	expect(router.currentRoute.value.name).toBe('HomePage');
});
const Query = defineComponent({
	setup() {
		return { variant: usePublicBrand() };
	},
	render() {
		return h('span', this.variant);
	}
});

it('refreshes the brand on focus without credentials, declines unknown variants and falls back on error', async () => {
	endpoints
		.mockResolvedValueOnce(brandResponse('halloween'))
		.mockResolvedValueOnce(brandResponse('anniversary'))
		.mockResolvedValueOnce(brandResponse('__proto__'))
		.mockRejectedValueOnce(new Error('Network offline'));
	const probe = mount(Query);
	expect(probe.text()).toBe('');
	await flushPromises();
	expect(probe.text()).toBe('halloween');
	expect(endpoints).toHaveBeenNthCalledWith(
		1,
		expect.stringMatching(/\/api\/brand$/),
		expect.objectContaining({ credentials: 'omit', cache: 'no-store', signal: expect.any(AbortSignal) })
	);
	window.dispatchEvent(new Event('focus'));
	await flushPromises();
	expect(probe.text()).toBe('anniversary');
	window.dispatchEvent(new Event('focus'));
	await flushPromises();
	expect(probe.text()).toBe('classic');
	window.dispatchEvent(new Event('focus'));
	await flushPromises();
	expect(probe.text()).toBe('classic');
});

it('revalidates a visible open tab and recovers when a refresh does not respond', async () => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
	endpoints
		.mockResolvedValueOnce(brandResponse('halloween'))
		.mockImplementationOnce((_input, options) => {
			return new Promise<never>((_resolve, reject) => {
				options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
			});
		})
		.mockResolvedValueOnce(brandResponse('christmas'));
	const probe = mount(Query);
	await flushPromises();
	expect(probe.text()).toBe('halloween');
	await vi.advanceTimersByTimeAsync(60_000);
	expect(endpoints).toHaveBeenCalledTimes(2);
	await vi.advanceTimersByTimeAsync(5_000);
	expect(probe.text()).toBe('classic');
	window.dispatchEvent(new Event('focus'));
	await flushPromises();
	expect(probe.text()).toBe('christmas');
});

it('drops concurrent refreshes and cancels an in-flight request when the view closes', async () => {
	let signal: AbortSignal | null | undefined;
	endpoints.mockImplementation((_input, options) => {
		signal = options?.signal;
		return new Promise<never>((_resolve, reject) => {
			signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
		});
	});
	const probe = mount(Query);
	window.dispatchEvent(new Event('focus'));
	document.dispatchEvent(new Event('visibilitychange'));
	expect(endpoints).toHaveBeenCalledOnce();
	probe.unmount();
	await flushPromises();
	expect(signal?.aborted).toBe(true);
	window.dispatchEvent(new Event('focus'));
	document.dispatchEvent(new Event('visibilitychange'));
	expect(endpoints).toHaveBeenCalledOnce();
});

it('keeps the classic mark and original menu actions and restores the home tab title', () => {
	const home = mount(HomePage, {
		global: {
			plugins: [i18n()],
			stubs: { FightAnimation: true, PterozFlock: true }
		}
	});
	expect(home.get('[data-testid="brand-wordmark"]').attributes('data-variant')).toBe('classic');
	// Here the logo is drawn four times larger than in the game.
	expect(home.get('.wordmark').attributes('src')).toBe(homeLogo);
	expect(home.findAll('.welcome-guide a').map(a => a.attributes('href'))).toEqual([
		'/primeros-pasos.html',
		'/guia-de-dinos.html',
		'/clanes.html'
	]);
	expect(home.get('.homepage-slogan').text()).toBe('La aventura continúa');
	expect(home.get('.homepage-banner').attributes()).toMatchObject({ alt: '', width: '1536', height: '1024' });
	// Signing in lives in the top bar: the home menu only links to public pages.
	expect(home.get('.homepage-menu').text()).toContain(es.homepage.news);
	expect(home.get('.homepage-menu').text()).not.toContain(es.homepage.connexion);
	expect(document.title).toBe('DinoLegado | Juego gratis para fans de DinoRPG en español');
	expect(endpoints).not.toHaveBeenCalled();
});

it('loads registration documents and keeps the login controls separate', async () => {
	const status = vi.spyOn(UserService, 'getAdmissionStatus').mockResolvedValue({ open: true });
	endpoints.mockResolvedValueOnce(
		Response.json({
			id: 'docs',
			termsVersion: '1',
			privacyVersion: '1',
			betaVersion: '1',
			terms: 'T',
			privacy: 'P',
			beta: 'B'
		})
	);
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{ name: 'RulesPage', path: '/rules', component: { template: '<div />' } },
			{ name: 'LegalNoticesPage', path: '/legal', component: { template: '<div />' } }
		]
	});
	await router.push('/rules');
	const auth = mount(AuthMenu, { global: { plugins: [router, i18n()] } });
	expect(auth.find('[data-testid="brand-wordmark"]').exists()).toBe(false);
	eventBus.emit('authMenu', { show: true, mode: 'register' });
	await flushPromises();
	await flushPromises();
	expect(status).toHaveBeenCalledOnce();
	expect(endpoints).toHaveBeenCalledOnce();
	expect(endpoints.mock.calls[0][0]).toMatch(/^\/api\/admission\/documents\?language=/);
	expect(auth.get('[data-testid="brand-wordmark"]').attributes('data-variant')).toBe('classic');
	const form = auth.get('.beta-admission form');
	for (const field of [
		'input[autocomplete=username]',
		'input[type=email]',
		'input[type=password][autocomplete=new-password]',
		'input[type=checkbox]'
	]) {
		expect(form.get(field).attributes()).toHaveProperty('required');
	}
	expect(form.get('button[type=submit]').exists()).toBe(true);
	expect((form.element as HTMLFormElement).checkValidity()).toBe(false);
	eventBus.emit('authMenu', { show: true, mode: 'login' });
	await flushPromises();
	expect(auth.get('[data-testid="brand-wordmark"]').attributes('data-variant')).toBe('classic');
	expect(auth.get('input#name').exists()).toBe(true);
	expect(auth.get('input#password').attributes('type')).toBe('password');
	expect(auth.find('input[type=checkbox]').exists()).toBe(false);
	expect(endpoints).toHaveBeenCalledOnce();
});

it('keeps signup closed when admission status cannot be read', async () => {
	vi.spyOn(UserService, 'getAdmissionStatus').mockRejectedValue(new Error('offline'));
	const auth = mount(AuthMenu, { global: { plugins: [i18n()] } });
	eventBus.emit('authMenu', { show: true, mode: 'register' });
	await flushPromises();
	expect(auth.get('[role=status]').text()).toBe(es.betaAdmission.unavailable);
	expect(auth.find('.beta-admission').exists()).toBe(false);
	expect(endpoints).not.toHaveBeenCalled();
});
it('shows beta capacity for a closed registration without showing the signup form', async () => {
	const status = vi.spyOn(UserService, 'getAdmissionStatus').mockResolvedValue({
		open: false,
		capacity: 50,
		admitted: 7,
		available: 43
	});
	try {
		const auth = mount(AuthMenu, { global: { plugins: [i18n()] } });
		eventBus.emit('authMenu', { show: true, mode: 'register' });
		await flushPromises();
		expect(auth.get('.admission-seats').text()).toBe(
			'Capacidad total: 50 · Cuentas admitidas: 7 · Cupos disponibles: 43'
		);
		expect(auth.get('[role="status"]').text()).toBe(es.betaAdmission.closed);
		expect(auth.find('section.beta-admission').exists()).toBe(false);
	} finally {
		status.mockRestore();
	}
});
