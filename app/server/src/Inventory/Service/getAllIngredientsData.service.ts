import { orderedIngredientIds } from '@dinorpg/core/models/ingredients/ingredientCategories.js';
import { FastifyReply, FastifyRequest } from 'fastify';

import { getIngredientMaxQuantity, hasIngredientKeeper } from '../ingredientCapacity.js';
import { getUserIngredientDataRequest } from '../Controller/getUserIngredient.controller.js';

export async function getAllIngredientsData(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;

	if (!userId) {
		return reply.status(400).send({ error: 'User ID is required' });
	}

	try {
		const userIngredientData = await getUserIngredientDataRequest(userId);

		if (!userIngredientData) {
			return reply.status(404).send({ error: 'No ingredient data found for user' });
		}

		const keeper = hasIngredientKeeper(userIngredientData);
		const quantities = new Map(userIngredientData.ingredients.map(i => [i.ingredientId, i.quantity]));
		// Empty slots otherwise fall back to the unmodified catalogue limit in the client.
		if (keeper) {
			for (const id of orderedIngredientIds) {
				if (!quantities.has(id)) quantities.set(id, 0);
			}
		}
		const dto = Array.from(quantities, ([id, quantity]) => ({
			id,
			quantity,
			maxQuantity: getIngredientMaxQuantity(keeper, id)
		}));

		return reply.status(200).send(dto);
	} catch (error) {
		return reply.status(500).send({ error: 'Failed to retrieve ingredients data' });
	}
}
