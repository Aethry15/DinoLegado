import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import type { IngredientFiche } from '@dinorpg/core/models/ingredients/ingredientFiche.js';
import type { DemonShopInventory, DemonShopRecovery, DemonShopTrade } from '@dinorpg/core/models/shop/demonShop.js';
import type { DinozShopFicheLite } from '@dinorpg/core/models/shop/dinozShopFiche.js';
import type { ItemShopFiche, ShopDTO, ShopFeedBack } from '@dinorpg/core/models/shop/shopFiche.js';

import { api } from '../utils/http';

export const ShopService = {
	getDemonShop(dinozId?: number): Promise<DemonShopInventory> {
		return api.get<DemonShopInventory>('/shop/demon/' + (dinozId ?? 'offers'));
	},
	getSacrificedDinoz(): Promise<DemonShopRecovery> {
		return api.get<DemonShopRecovery>('/shop/demon/sacrificed');
	},
	sacrificeDinoz({ id, version, price }: DemonShopTrade): Promise<{ tickets: number }> {
		return api.post('/shop/demon/' + id + '/sacrifice', { version, price });
	},
	recoverDinoz({ id, version, price }: DemonShopTrade): Promise<{ tickets: number }> {
		return api.post('/shop/demon/' + id + '/recover', { version, price });
	},
	invokeDemon(offerId: number, dinozId?: number): Promise<{ dinozId: number }> {
		return api.post<{ dinozId: number }>('/shop/demon/' + (dinozId ?? 'offers') + '/buy/' + offerId);
	},
	getDinozFromDinozShop(): Promise<DinozShopFicheLite[]> {
		return api.get<DinozShopFicheLite[]>('/shop/dinoz');
	},
	buyDinoz(id: number): Promise<DinozFiche> {
		return api.post<DinozFiche>(`/shop/dinoz/buydinoz/${id}`);
	},
	getItemsFromItemShop(shopId: number): Promise<ItemShopFiche[]> {
		return api.get<ItemShopFiche[]>(`/shop/getshop/${shopId}`);
	},
	buyItem(shopId: number, itemId: number, quantity: number): Promise<ShopFeedBack> {
		return api.put<ShopFeedBack>(`/shop/buyitem/${shopId}`, {
			itemId,
			quantity
		});
	},
	getIngredientsFromIngredientsShop(dinozId: number): Promise<IngredientFiche[]> {
		return api.get<IngredientFiche[]>(`/shop/getitinerantshop/${dinozId}`);
	},
	sellIngredient(dinozId: number, ingredients: ShopDTO[]): Promise<{ gold: number; soldGold: number }> {
		return api.put<{ gold: number; soldGold: number }>(`/shop/sellingredient/${dinozId}`, {
			ingredients
		});
	}
};
