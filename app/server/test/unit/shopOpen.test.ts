import { ShopType } from '@dinorpg/core/models/enums/ShopType.js';
import { shopListV2 } from '@dinorpg/core/models/shop/shopListV2.js';
import { describe, expect, it } from 'vitest';

import { isShopOpen } from '../../src/Dinoz/Service/getDinozActions.service.js';

describe('tiendas sin objetos', () => {
	it('la tienda de Gégé (Acrópolis de Caushemesh) no se ofrece mientras no venda nada', () => {
		expect(shopListV2.GEGE.listItemsSold).toHaveLength(0);
		expect(isShopOpen(shopListV2.GEGE)).toBe(false);
	});

	it('las demás tiendas normales siguen abiertas', () => {
		const closed = Object.entries(shopListV2)
			.filter(([key, shop]) => key !== 'GEGE' && shop.type !== ShopType.ITINERANT && !isShopOpen(shop))
			.map(([key]) => key);
		expect(closed).toEqual([]);
	});
});
