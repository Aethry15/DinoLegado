import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';

import ClanBattlePage from '../../src/pages/Clan/ClanBattlePage.vue';

const getBattle = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/clanBattle.service.js', () => ({ ClanBattleService: { getBattle } }));
vi.mock('../../src/utils/errorHandler.js', () => ({ errorHandler: { handle: vi.fn() } }));
vi.mock('../../src/store/userStore.js', () => ({ userStore: () => ({ id: 'ana' }) }));
vi.mock('../../src/components/dinoz/DinozMini.vue', () => ({ default: { template: '<i class="mini" />' } }));
vi.mock('../../src/components/dinoz/ClanEggRankBadge.vue', () => ({ default: { template: '<i />' } }));
vi.mock('../../src/components/clan/ClanBattleFight.vue', () => ({ default: { template: '<i />' } }));
vi.mock('../../src/components/clan/ClanBattleFights.vue', () => ({ default: { template: '<i />' } }));
vi.mock('../../src/components/utils/TitleHeader.vue', () => ({ default: { template: '<i />' } }));
vi.stubGlobal(
	'ResizeObserver',
	class {
		observe() {}
		disconnect() {}
	}
);

const unit = (id: number, name: string, userId: string, side: string, x: number, moves: number) => ({
	id,
	dinozId: id,
	name,
	userId,
	userName: `Dueño de ${name}`,
	side,
	x,
	y: 9,
	moves,
	nextMoveAt: null,
	life: 80,
	maxLife: 100,
	level: 20,
	display: '0'
});
const now = '2026-12-31T17:00:00.000Z';
const clan = (clanId: number, name: string) => ({ clanId, name, score: 0, line: 0 });
const battle = () => ({
	id: 1,
	status: 'active',
	placeId: 1,
	theme: 'cactus',
	width: 20,
	height: 20,
	obstacles: [],
	left: clan(1, 'A'),
	right: clan(2, 'B'),
	startAt: now,
	endAt: now,
	nextCountAt: now,
	serverTime: now,
	fights: [],
	dinoz: [unit(1, 'Arghan', 'ana', 'left', 9, 3), unit(2, 'Garras', 'rival', 'right', 10, 0)],
	viewer: {
		side: 'left',
		candidates: [{ dinozId: 3, name: 'Reserva', display: '0', life: 5, maxLife: 9, level: 3 }],
		slotsLeft: 2,
		rankedUsed: 0,
		maxLevel: null
	}
});

const open = async () => {
	const wrapper = mount(ClanBattlePage, {
		global: {
			directives: { tippy: {} },
			stubs: {
				RouterLink: true,
				'i18n-t': { props: ['keypath'], template: '<b>{{ keypath }} <slot name="moves" /></b>' }
			},
			mocks: {
				$route: { params: { id: '1' } },
				$toast: {},
				$i18n: { locale: 'es' },
				$t: (key: string, values = {}) => [key, ...Object.values(values)].join(' '),
				formatContent: (text: string) => text,
				getImgURL: () => ''
			}
		}
	});
	await flushPromises();
	const board = wrapper.find('.board');
	vi.spyOn(board.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 200));
	const point = (pointerType: string, x: number) => {
		const event = new MouseEvent('pointermove', { clientX: x * 10 + 5, clientY: 95 });
		Object.defineProperty(event, 'pointerType', { value: pointerType });
		board.element.dispatchEvent(event);
		return flushPromises();
	};
	return { wrapper, point, card: () => wrapper.find('.unitCard') };
};

beforeEach(() => {
	getBattle.mockReset().mockImplementation(async () => battle());
});

it('writes nothing over the board: the details of a Dinoz are beside it', async () => {
	const { wrapper, card } = await open();
	await wrapper.find('.unit[aria-label^="Garras"]').trigger('click');
	expect(wrapper.findAll('.board .unit').every(piece => piece.text() === '')).toBe(true);
	expect(card().text()).toContain('Garras');
	expect(card().text()).toContain('Dueño de Garras');
	expect(card().find('.count').text()).toBe('0');
	expect(card().find('.count').classes()).toContain('none');
	wrapper.unmount();
});

it('shows the Dinoz under the mouse without changing the selected one, even on a square to attack', async () => {
	const { wrapper, point, card } = await open();
	expect(card().text()).toContain('Arghan');
	expect(wrapper.find('.target.attack').exists()).toBe(true);
	await point('mouse', 10);
	expect(card().text()).toContain('Garras');
	expect(wrapper.find('.unit.selected').attributes('aria-label')).toContain('Arghan');
	await point('mouse', 3);
	expect(card().text()).toContain('Arghan');
	// A finger does not hover: only what it presses counts.
	await point('touch', 10);
	expect(card().text()).toContain('Arghan');
	wrapper.unmount();
});

it("does not repeat the viewer's own Dinoz, and sets those in the battle apart from the others", async () => {
	const { wrapper, point, card } = await open();
	expect(card().classes()).toContain('listed');
	const [fighting, waiting] = wrapper.findAll('.roster li');
	expect(fighting.classes()).toEqual(expect.arrayContaining(['onBoard', 'left', 'selected']));
	expect(fighting.find('.count').text()).toBe('3');
	expect(waiting.text()).toContain('Reserva');
	expect(waiting.classes()).not.toContain('onBoard');
	await point('mouse', 10);
	expect(card().classes()).not.toContain('listed');
	wrapper.unmount();
});
