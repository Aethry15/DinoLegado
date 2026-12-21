import type { EnhancedMarketOffer } from '@dinorpg/core/models/market/market.js';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import OfferLine from '../../src/components/market/OfferLine.vue';
import ES from '../../src/i18n/locales/ES.json';

const bidOffer = vi.hoisted(() => vi.fn());
const handle = vi.hoisted(() => vi.fn());
vi.mock('../../src/services', () => ({ MarketService: { bidOffer } }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => ({ id: 'buyer', name: 'Buyer' }) }));
vi.mock('../../src/utils/errorHandler', () => ({ errorHandler: { handle } }));
vi.mock('../../src/components/dinoz/DinozMini.vue', () => ({ default: { template: '<span />' } }));
vi.mock('../../src/components/dinoz/SkillTooltip.vue', () => ({ default: { template: '<span />' } }));
vi.mock('../../src/components/utils/DZUser.vue', () => ({ default: { template: '<span />' } }));

enableAutoUnmount(afterEach);
beforeEach(() => {
	bidOffer.mockReset().mockResolvedValue({});
	// jsdom does not implement the native top layer.
	HTMLDialogElement.prototype.showModal ??= function () {
		this.open = true;
	};
	HTMLDialogElement.prototype.close ??= function () {
		this.open = false;
		this.dispatchEvent(new Event('close'));
	};
});

const dialog = () => document.querySelector<HTMLDialogElement>('dialog[open]');
function setup(overrides: Partial<EnhancedMarketOffer> = {}) {
	const now = Math.floor(Date.now() / 1000);
	const offer: EnhancedMarketOffer = {
		id: 37,
		sellerId: 'seller',
		sellerName: 'Maestra',
		seller: null,
		dinozId: null,
		dinoz: null,
		items: [{ id: 7, itemId: 16, quantity: 3, name: 'energie_feu', isIngredient: true }],
		status: 'ONGOING',
		total: 12000,
		bids: [{ value: 20 }],
		endDate: new Date((now + 60) * 1000),
		...overrides
	};
	const updateOffer = vi.fn();
	const wrapper = mount(OfferLine, {
		props: { offer, now, updateOffer },
		global: {
			plugins: [createI18n({ legacy: false, locale: 'es', messages: { es: ES } })],
			mocks: { getImgURL: () => '', $toast: {} },
			stubs: { Tippy: true }
		}
	});
	const open = async (value: string) => {
		await wrapper.get('input').setValue(value);
		await wrapper.get('form').trigger('submit');
		await flushPromises();
	};
	return { wrapper, open, offer, updateOffer, now };
}

it('offers no bid controls for the seller', () => {
	const { wrapper } = setup({ sellerId: 'buyer' });
	expect(wrapper.find('form').exists()).toBe(false);
	expect(dialog()).toBeNull();
});

it('also asks for confirmation on the first bid at the minimum price', async () => {
	const { open } = setup({ bids: [] });
	await open('12');
	expect(dialog()?.querySelector('h3')?.textContent).toBe('¿Confirmar la puja?');
	expect(bidOffer).not.toHaveBeenCalled();
});

it('does not submit a bid past the exact deadline between clock updates', async () => {
	const { open, offer } = setup();
	await open('21');
	const clock = vi.spyOn(Date, 'now').mockReturnValue(offer.endDate.getTime());
	try {
		dialog()!.querySelector<HTMLButtonElement>('button:last-child')!.click();
		expect(bidOffer).not.toHaveBeenCalled();
	} finally {
		clock.mockRestore();
	}
});

it('shows only the question and two actions, then cancels without losing the input', async () => {
	const { wrapper, open, updateOffer } = setup();
	await open('182');
	expect(dialog()?.textContent).not.toMatch(/\d|Bonos|Maestra|Energía/);
	expect(Array.from(dialog()!.querySelectorAll('button'), button => button.textContent?.trim())).toEqual([
		'Cancelar',
		'Confirmar'
	]);
	expect(dialog()?.querySelectorAll('button svg[aria-hidden="true"]')).toHaveLength(2);
	expect(dialog()?.querySelector('img, input')).toBeNull();
	expect(bidOffer).not.toHaveBeenCalled();
	dialog()!.querySelector<HTMLButtonElement>('button[autofocus]')!.click();
	await flushPromises();
	expect(dialog()).toBeNull();
	expect(wrapper.get('input').element.value).toBe('182');
	expect(bidOffer).not.toHaveBeenCalled();
	expect(updateOffer).not.toHaveBeenCalled();
	expect(wrapper.emitted('bid')).toBeUndefined();
});

it('sends the entered value once even if the input changes or the player double clicks', async () => {
	let finish!: () => void;
	bidOffer.mockReturnValueOnce(
		new Promise<void>(resolve => {
			finish = resolve;
		})
	);
	const { wrapper, open, updateOffer } = setup();
	await open('41');
	await wrapper.get('input').setValue('410');
	const confirm = dialog()!.querySelector<HTMLButtonElement>('button:last-child')!;
	confirm.click();
	confirm.click();
	await flushPromises();
	expect(bidOffer).toHaveBeenCalledExactlyOnceWith(37, 41);
	expect(wrapper.get('input').element.disabled).toBe(true);
	expect(wrapper.emitted('bid')).toBeUndefined();
	finish();
	await flushPromises();
	expect(updateOffer.mock.calls[0][0].bids[0].value).toBe(41);
	expect(wrapper.emitted('bid')).toEqual([[{ offerId: 37, bidValue: 41 }]]);
	expect(wrapper.get('input').element.value).toBe('42');
});

it.each(['outbid', 'expired', 'restricted', 'another offer'])(
	'blocks a stale confirmation after refresh (%s)',
	async reason => {
		const { wrapper, open, offer, now } = setup();
		await open('21');
		if (reason === 'expired') await wrapper.setProps({ now: now + 61 });
		if (reason === 'outbid') await wrapper.setProps({ offer: { ...offer, bids: [{ value: 21 }] } });
		if (reason === 'restricted') await wrapper.setProps({ offer: { ...offer, demyomRestricted: true } });
		if (reason === 'another offer') await wrapper.setProps({ offer: { ...offer, id: 99 } });
		expect(dialog()!.querySelector('[role="alert"]')).toBeTruthy();
		const confirm = dialog()!.querySelector<HTMLButtonElement>('button:last-child')!;
		expect(confirm.disabled).toBe(true);
		confirm.click();
		expect(bidOffer).not.toHaveBeenCalled();
	}
);

it('ignores invalid amounts, handles native dismissal and requires review on retry after a server error', async () => {
	const { open, wrapper } = setup();
	for (const value of ['0', '20', '', '21.5']) {
		await open(value);
		expect(dialog()).toBeNull();
	}
	await open('21');
	dialog()!.close();
	await flushPromises();
	expect(bidOffer).not.toHaveBeenCalled();
	bidOffer.mockRejectedValueOnce(new Error('offerEnded'));
	await open('21');
	dialog()!.querySelector<HTMLButtonElement>('button:last-child')!.click();
	await flushPromises();
	expect(handle).toHaveBeenCalledOnce();
	expect(wrapper.emitted('bid')).toBeUndefined();
	await open('22');
	expect(dialog()?.querySelector('h3')?.textContent).toBe('¿Confirmar la puja?');
	expect(bidOffer).toHaveBeenCalledOnce();
});
