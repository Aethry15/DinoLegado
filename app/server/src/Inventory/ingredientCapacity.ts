import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

// Resolve from the base catalogue so the account bonus is never applied twice.
export function getIngredientMaxQuantity(shopKeeper: boolean, ingredientId: number) {
	const ingredient = Object.values(ingredientList).find(i => i.ingredientId === ingredientId);
	if (!ingredient) {
		throw new ExpectedError(`Ingredient ${ingredientId} does not exist`);
	}
	return shopKeeper ? Math.round(ingredient.maxQuantity * 1.5) : ingredient.maxQuantity;
}
