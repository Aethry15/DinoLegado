import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';

import ClanWar from '../../src/components/clan/ClanWar.vue';

const service = vi.hoisted(() => ({ getWar: vi.fn(), orderGuards: vi.fn(), removeGuard: vi.fn() }));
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
const view = (castle = {}) => ({
	serverTime: at,
	season: { phase: 'war', startAt: at, truceEndAt: at, finalAt: at, endAt: at },
	castle: { life: 300, maxLife: 300, castleMana: 0, savedMana: 0, placeId: null, rebuildAt: null, color: 0, ...castle },
	allies: [],
	wars: [],
	ranking: [],
	member: {
		takesPart: true,
		canManage: true,
		turnout: { players: 0, members: 5, mana: 0, maxMana: 150, days: 0, prizeDays: 7 },
		allies: [],
		allianceRequests: [{ clanId: 9, name: 'Zeta' }],
		recipe: { cost: [], mana: 60, done: true },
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
		fighters: []
	}
});
const open = async () => {
	const page = mount(ClanWar, {
		global: {
			mocks: {
				getImgURL: () => '',
				$t: (key: string) => key,
				$n: String,
				$i18n: { locale: 'es' },
				$route: { params: { id: 1 }, query: {} }
			},
			stubs: { RouterLink: true, ClanBattleCountdown: true },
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

it('shows the guards first and leaves the works, the spells and the allies for their own tabs', async () => {
	const page = await open();
	expect(page.findAll('h3').map(title => title.text())).toEqual(['clanWar.guards']);
	const [, castle, clan] = page.findAll('.tabs button');
	expect(clan.text()).toContain('(1)');
	await castle.trigger('click');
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

it('has no tab for the works while the castle is in ruins', async () => {
	service.getWar.mockResolvedValue({ war: view({ rebuildAt: at }) });
	expect((await open()).findAll('.tabs button')).toHaveLength(2);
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
