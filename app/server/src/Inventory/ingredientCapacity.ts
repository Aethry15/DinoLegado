import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

// The account flag can be stale while the only keeper is frozen. Check ownership
// in the same user query, without treating the frozen Dinoz as an active one.
export const frozenKeeperWhere = {
	state: 'frozen',
	skills: { some: { skillId: Skill.MAGASINIER } }
} as const;

export const ingredientKeeperSelect = {
	shopKeeper: true,
	_count: { select: { dinoz: { where: frozenKeeperWhere } } }
} as const;

export function hasIngredientKeeper(user: { shopKeeper: boolean; _count: { dinoz: number } }) {
	return user.shopKeeper || user._count.dinoz > 0;
}

// Resolve from the base catalogue so the account bonus is never applied twice.
export function getIngredientMaxQuantity(shopKeeper: boolean, ingredientId: number) {
	const ingredient = Object.values(ingredientList).find(i => i.ingredientId === ingredientId);
	if (!ingredient) {
		throw new ExpectedError(`Ingredient ${ingredientId} does not exist`);
	}
	return shopKeeper ? Math.round(ingredient.maxQuantity * 1.5) : ingredient.maxQuantity;
}
