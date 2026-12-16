import { FastifyReply, FastifyRequest } from 'fastify';

import { getIngredientMaxQuantity } from '../ingredientCapacity.js';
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

		const dto = userIngredientData.ingredients.map(i => ({
			id: i.ingredientId,
			quantity: i.quantity,
			maxQuantity: getIngredientMaxQuantity(userIngredientData.shopKeeper, i.ingredientId)
		}));

		return reply.status(200).send(dto);
	} catch (error) {
		return reply.status(500).send({ error: 'Failed to retrieve ingredients data' });
	}
}
