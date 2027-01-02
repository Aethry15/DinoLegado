import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';

import ClanWar from '../../src/components/clan/ClanWar.vue';

const service = vi.hoisted(() => ({
	getWar: vi.fn(),
	build: vi.fn(),
	orderGuards: vi.fn(),
	removeGuard: vi.fn(),
	bringOffering: vi.fn(),
	hasten: vi.fn(),
	declare: vi.fn()
}));
vi.mock('../../src/services/clanWar.service', () => ({ ClanWarService: service }));
vi.mock('../../src/utils/errorHandler', () => ({ errorHandler: { handle: vi.fn() } }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => ({ gold: 0 }) }));
vi.mock('../../src/store/clanStore', () => ({ clanStore: () => ({ getClan: null }) }));
vi.mock('../../src/components/dinoz/DinozMini.vue', () => ({ default: { template: '<i />' } }));
vi.mock('../../src/components/clan/ClanBattleFight.vue', () => ({ default: { template: '<i />' } }));
vi.mock('../../src/components/clan/ClanWarPrice.vue', () => ({ default: { template: '<i />' } }));
vi.mock('../../src/components/utils/DZDisclaimer.vue', () => ({ default: { template: '<i />' } }));

const at = '2027-02-05T20:00:00.000Z';
let guards: number[];
let fallen: Record<number, string[]>;
const confirm = vi.fn();
const view = (castle = {}, member = {}) => ({
	serverTime: at,
	season: { phase: 'war', startAt: at, truceEndAt: at, endAt: at },
	castle: {
		life: 300,
		maxLife: 300,
		mana: 0,
		honor: 100,
		placeId: null,
		inRuins: false,
		rebuildAt: null,
		color: 0,
		...castle
	},
	wars: [],
	ranking: [],
	member: {
		takesPart: true,
		canManage: true,
		castleCost: [],
		hasteCost: [],
		declarationCost: [],
		offering: { cost: [], honor: 10, done: true, toll: 0 },
		days: 0,
		prizeDays: 7,
		morale: 0,
		moraleGain: 25,
		works: [],
		spells: [],
		treasure: {},
		guards: guards.map(id => ({
			dinozId: id,
			name: `D${id}`,
			level: 1,
			life: 1,
			maxLife: 1,
			mine: true,
			display: '0',
			fallenAgainst: fallen[id] ?? []
		})),
		candidates: [],
		fighters: [],
		...member
	}
});
const open = async () => {
	const page = mount(ClanWar, {
		global: {
			mocks: {
				getImgURL: () => '',
				$confirm: confirm,
				$t: (key: string) => key,
				$n: String,
				$i18n: { locale: 'es' },
				$route: { params: { id: 1 }, query: {} }
			},
			stubs: { RouterLink: { template: '<a><slot /></a>' }, ClanBattleCountdown: true },
			directives: { tippy: {} }
		}
	});
	await flushPromises();
	return page;
};
type Page = Awaited<ReturnType<typeof open>>;
const shown = (page: Page) => page.findAll('.guards strong').map(name => name.text());

beforeEach(() => {
	vi.resetAllMocks();
	guards = [1, 2, 3, 4];
	fallen = {};
	service.getWar.mockImplementation(async () => ({ war: view() }));
	service.orderGuards.mockImplementation(async (order: number[]) => void (guards = order));
	service.removeGuard.mockImplementation(async (id: number) => void (guards = guards.filter(guard => guard !== id)));
});

it('shows the guards first and leaves the works and the spells for their own tab', async () => {
	const page = await open();
	expect(page.findAll('h3').map(title => title.text())).toEqual(['clanWar.guards']);
	await page.findAll('.tabs button')[1].trigger('click');
	expect(page.findAll('h3').map(title => title.text())).toEqual(['clanWar.works.title', 'clanWar.spells.title']);
});

it('puts the first six guards still able to fight in front of the castle, in the order of the list', async () => {
	guards = [1, 2, 3, 4, 5, 6, 7, 8];
	fallen = { 1: ['Beta'], 2: ['Beta', 'Gama'] };
	const war = { ...view({ placeId: 5 }), wars: [1, 2].map(id => ({ id, outcome: 'running', own: {}, rival: {} })) };
	service.getWar.mockResolvedValue({ war });
	const page = await open();
	const standing = () => page.findAll('.stage .guard').map(guard => guard.attributes('title'));
	// The second has fallen in both wars; the first can still defend against one of the clans.
	expect(standing()).toEqual(['D1', 'D3', 'D4', 'D5', 'D6', 'D7']);
	await page.findAll('.guards li')[7].trigger('dragstart');
	await page.findAll('.guards li')[0].trigger('drop');
	expect(standing()).toEqual(['D8', 'D1', 'D3', 'D4', 'D5', 'D6']);
});

it('asks for the offering of the day and warns of what the King takes without it', async () => {
	const offering = { cost: [], honor: 10, done: false, toll: 0.02 };
	service.getWar.mockResolvedValue({ war: view({}, { offering }) });
	service.bringOffering.mockResolvedValue(view());
	const page = await open();
	expect(page.find('.gift').text()).toContain('clanWar.offering.toll');
	await page.find('.gift button').trigger('click');
	await flushPromises();
	expect(service.bringOffering).toHaveBeenCalledOnce();
	expect(page.find('.gift').text()).toContain('clanWar.offering.done');
	expect(page.find('.gift button').exists()).toBe(false);
});

it('asks to pay for a castle in ruins, then offers an hour less, and has no tab for its works', async () => {
	service.getWar.mockResolvedValue({ war: view({ inRuins: true }) });
	service.build.mockResolvedValue(view({ inRuins: true, rebuildAt: at }));
	service.hasten.mockResolvedValue(view());
	const page = await open();
	expect(page.find('.tabs').text()).toBe('clanWar.tabs.battleclanWar.tabs.ranking');
	expect(page.find('.keep .alert').text()).toBe('clanWar.inRuins');
	expect(page.find('.gift').text()).toContain('clanWar.raise.takes');
	await page.find('.gift button').trigger('click');
	await flushPromises();
	expect(service.build).toHaveBeenCalledOnce();
	expect(page.find('.gift').text()).toContain('clanWar.haste.title');
	await page.find('.gift button').trigger('click');
	await flushPromises();
	expect(service.hasten).toHaveBeenCalledOnce();
	expect(page.find('.gift').text()).toContain('clanWar.offering.done');
});

it('declares war only on the clans it may, saying first what it does to the honor', async () => {
	const row = (rank: number, name: string, declaration?: object) => ({
		rank,
		clanId: rank,
		name,
		mana: 1_000,
		honor: 90 + rank,
		standing: true,
		declaration
	});
	const ranking = [
		row(1, 'Alfa'),
		row(2, 'Beta', { honor: { cost: 1, prize: 0 }, blocked: null }),
		row(3, 'Gama', { honor: { cost: 2, prize: 0 }, blocked: 'rivalHonor' })
	];
	service.getWar.mockResolvedValue({ war: { ...view(), ranking } });
	service.declare.mockResolvedValue({ ...view(), ranking });
	const page = await open();
	await page.findAll('.tabs button')[2].trigger('click');
	const [own, beta, gama] = page.findAll('.ranking tbody tr');
	expect(own.find('button').exists()).toBe(false);
	expect(gama.find('button').exists()).toBe(false);
	expect(gama.text()).toContain('clanWar.blocked.rivalHonor');
	confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
	await beta.find('button').trigger('click');
	await flushPromises();
	expect(service.declare).not.toHaveBeenCalled();
	expect(confirm.mock.calls[0][0].message).toBe('clanWar.declareConfirm clanWar.honorCost');
	service.declare.mockResolvedValue({
		...view(),
		ranking: ranking.map(({ declaration, ...rest }) => ({
			...rest,
			declaration: declaration && { ...declaration, blocked: 'alreadyDeclared' }
		}))
	});
	await beta.find('button').trigger('click');
	await flushPromises();
	expect(service.declare).toHaveBeenCalledWith(2);
	// What keeps it from any other war is said once.
	expect(page.text().split('clanWar.blocked.alreadyDeclared')).toHaveLength(2);
	expect(page.find('.ranking .declare').exists()).toBe(false);
});

it('moves a guard to any place, by choosing it and then its place or by dragging it', async () => {
	const page = await open();
	await page.findAll('.guards li')[3].find('.up').trigger('click');
	await page.findAll('.guards li')[0].trigger('click');
	expect(shown(page)).toEqual(['D4', 'D1', 'D2', 'D3']);
	await page.findAll('.guards li')[0].trigger('dragstart');
	await page.findAll('.guards li')[2].trigger('drop');
	expect(shown(page)).toEqual(['D1', 'D2', 'D4', 'D3']);
	await flushPromises();
	expect(service.orderGuards.mock.calls).toEqual([[[4, 1, 2, 3]], [[1, 2, 4, 3]]]);
	expect(shown(page)).toEqual(['D1', 'D2', 'D4', 'D3']);
});

it('withdraws several guards in a row without waiting for the server', async () => {
	const page = await open();
	const leave = () => page.findAll('.guards li')[0].findAll('.up')[1].trigger('click');
	await leave();
	await leave();
	expect(shown(page)).toEqual(['D3', 'D4']);
	await flushPromises();
	expect(service.removeGuard.mock.calls).toEqual([[1], [2]]);
	expect(shown(page)).toEqual(['D3', 'D4']);
});

it('brings back a guard that could not be withdrawn', async () => {
	service.removeGuard.mockRejectedValue(new Error('no'));
	const page = await open();
	await page.findAll('.guards li')[0].findAll('.up')[1].trigger('click');
	await flushPromises();
	expect(shown(page)).toEqual(['D1', 'D2', 'D3', 'D4']);
});
