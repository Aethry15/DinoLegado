import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import Sell from '../../src/components/market/Sell.vue';

const send = vi.hoisted(() => vi.fn());
vi.mock('../../src/services', () => ({
	InventoryService: {
		getAllIngredientsData: async () => [1, 2, 3, 4, 5, 6].map(id => ({ id, quantity: 3000 })),
		getAllItemsData: async () => [{ id: 7, quantity: 10 }, { id: 92, quantity: 3 }]
	}
}));
vi.mock('../../src/services/market.service', () => ({ MarketService: { createOffer: send } }));
vi.mock('../../src/store/dinozStore', () => ({
	dinozStore: () => ({ getCurrentDinozId: 1, getDinoz: () => ({ status: [], name: 'Test' }) })
}));
vi.mock('../../src/utils/errorHandler', () => ({ errorHandler: { handle: vi.fn() } }));
vi.mock('../../src/utils/formatText', () => ({ formatText: (s: string) => s }));
vi.mock('@dinorpg/core/models/items/itemList.js', () => ({
	itemList: {
		7: { name: 'example', price: 100, itemId: 7 },
		92: { name: 'kabuki_egg', price: 500, itemId: 92 }
	}
}));
vi.mock('../../src/components/utils/DZDisclaimer.vue', () => ({ default: { template: '<span/>' } }));
async function setup() {
	const wrapper = mount(Sell, {
		props: { changeTab: vi.fn() },
		global: {
			mocks: { $toast: { open: vi.fn() }, $t: (key: string) => key, getImgURL: () => '' },
			stubs: { Tippy: true, DZButton: { template: '<button>OK</button>' } }
		}
	});
	await flushPromises();
	return {
		rows: wrapper.findAll('.item'),
		inputs: wrapper.findAll<HTMLInputElement>('input.count'),
		price: wrapper.get<HTMLInputElement>('.price'),
		submit: wrapper.get('button')
	};
}
it('accepts exact quantities and price and sends numbers', async () => {
	const { inputs, price, submit } = await setup();
	await inputs[0].setValue('2500');
	await inputs[6].setValue('7');
	await price.setValue('200000000');
	await submit.trigger('click');
	expect(send).toHaveBeenCalledWith(
		expect.objectContaining({
			total: 200000000,
			items: [{ itemId: 7, quantity: 7 }],
			ingredients: [{ ingredientId: 1, quantity: 2500 }]
		})
	);
});
it('rejects fractions, signs and exponents instead of combining digits', async () => {
	const { inputs, price } = await setup();
	for (const field of [inputs[0], inputs[6], price]) {
		await field.setValue('3');
		for (const value of ['1.5', '1,5', '-3', '3e2', '+4', '2147483648']) {
			await field.setValue(value);
			expect(field.element.value).toBe('3');
		}
	}
});
it('checks stock, five slots, clearing, keyboard arrows and recalculation', async () => {
	const { inputs, price } = await setup();
	for (const input of inputs.slice(0, 5)) await input.setValue('22');
	await inputs[5].setValue('33');
	expect(inputs[5].element.value).toBe('');
	await inputs[0].setValue('');
	await inputs[6].setValue('7');
	await inputs[6].setValue('11');
	expect(inputs[6].element.value).toBe('7');
	const before = Number(price.element.value);
	await inputs[6].trigger('keydown', { key: 'ArrowUp' });
	expect(price.element.value).toBe(String(before + 100));
	await inputs[6].trigger('keydown', { key: 'ArrowDown' });
	expect(price.element.value).toBe(String(before));
});

it('selects full ingredient stock only on decrement from zero and respects the five slots', async () => {
	const { inputs, rows } = await setup();
	const down = () => inputs[0].trigger('keydown', { key: 'ArrowDown' });
	await inputs[0].setValue('1');
	await down();
	expect(inputs[0].element.value).toBe('');
	await down();
	expect(inputs[0].element.value).toBe('3000');
	await down();
	expect(inputs[0].element.value).toBe('2999');
	for (let i = 1; i <= 5; i++) {
		await rows[i].findAll('tippy-stub')[2].trigger('click');
		expect(inputs[i].element.value).toBe(i < 5 ? '3000' : '');
	}
});
it('selects the full stock for objects and eggs without submitting the sale', async () => {
	send.mockClear();
	const { inputs, rows } = await setup();
	await inputs[6].trigger('keydown', { key: 'ArrowDown' });
	expect(inputs[6].element.value).toBe('10');
	await rows[7].findAll('tippy-stub')[2].trigger('click');
	expect(inputs[7].element.value).toBe('3');
	await inputs[7].trigger('keydown', { key: 'ArrowDown' });
	expect(inputs[7].element.value).toBe('2');
	expect(send).not.toHaveBeenCalled();
});
