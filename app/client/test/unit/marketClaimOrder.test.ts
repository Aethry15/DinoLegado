import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';

import Transactions from '../../src/components/market/Transactions.vue';

const market = vi.hoisted(() => ({ getList: vi.fn(), claimOffer: vi.fn(), refreshDinozMenu: vi.fn() }));
const refreshGold = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/market.service', () => ({ MarketService: market }));
vi.mock('../../src/store/dinozStore', () => ({ dinozStore: () => market }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => ({ id: 'owner' }) }));
vi.mock('../../src/utils/errorHandler', () => ({ errorHandler: { handle: vi.fn() } }));
vi.mock('../../src/utils/refreshGold', () => ({ refreshGold }));
vi.mock('../../src/utils/formatText', () => ({ formatText: (text: string) => text }));
vi.mock('../../src/components/market/OfferLine.vue', () => ({ default: { template: '<span />' } }));
vi.mock('../../src/components/utils/DZUser.vue', () => ({ default: { template: '<span />' } }));
vi.mock('../../src/components/utils/DZDisclaimer.vue', () => ({ default: { template: '<span />' } }));

it.each([
	{ role: 'buyer', dinozId: 12 },
	{ role: 'seller', dinozId: 12 },
	{ role: 'buyer', dinozId: null }
])('refreshes the roster only for Dinoz transactions ($role, $dinozId)', async ({ role, dinozId }) => {
	const offer = {
		id: 73,
		dinozId,
		bids: [{ userId: 'buyer', value: 5 }],
		items: [],
		endDate: new Date().toISOString()
	};
	market.getList.mockImplementation(async (_filter, seller, _bidder, expired, _page, _own, _silent, wonBy) => ({
		offers: expired && (role === 'buyer' ? wonBy : seller) ? [offer] : []
	}));
	market.claimOffer.mockResolvedValue({ ok: true });
	market.refreshDinozMenu.mockResolvedValue(undefined);
	const wrapper = mount(Transactions, {
		global: {
			mocks: { $t: (key: string) => key, $toast: { open: vi.fn() }, getImgURL: () => '' },
			stubs: { DZButton: { template: '<button><slot /></button>' }, DZTable: true, Tippy: true }
		}
	});
	try {
		await flushPromises();
		await wrapper.get('button').trigger('click');
		await flushPromises();
		expect(market.claimOffer).toHaveBeenCalledExactlyOnceWith(73);
		expect(refreshGold).toHaveBeenCalledOnce();
		if (dinozId === null) expect(market.refreshDinozMenu).not.toHaveBeenCalled();
		else expect(market.refreshDinozMenu).toHaveBeenCalledExactlyOnceWith({ silent: true }, { force: true });
	} finally {
		wrapper.unmount();
	}
});
