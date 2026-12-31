import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import {
	itinerantDinozIdParamsSchema,
	sellIngredientsBodySchema,
	shopDinozIdParamsSchema,
	shopIdParamsSchema
} from '../Schema/shop.schema.js';
import { buyDinoz } from '../Service/buyDinoz.service.js';
import { buyItemHandler } from '../Service/buyItems.service.js';
import {
	getDemonShop,
	getSacrificedDinoz,
	invokeDemon,
	recoverSacrificedDinoz,
	sacrificeDinoz
} from '../Service/demonShop.service.js';
import { getDinozFromDinozShop } from '../Service/getDinozFromDinozShop.service.js';
import { getIngredientsFromItinerantShop } from '../Service/getIngredientsFromItinerantShop.service.js';
import { getItemsFromShopHandler } from '../Service/getItemsFromShop.service.js';
import { sellIngredient } from '../Service/sellIngredients.service.js';

export async function shopRoutes(app: FastifyInstance) {
	const dinozId = z.coerce.number().int().positive().max(2_147_483_647);
	const demonShopParams = z.object({ dinozId });
	const directPurchaseParams = z.object({ offerId: dinozId });
	const demonPurchaseParams = directPurchaseParams.extend({ dinozId });
	const demonTradeBody = z.object({
		version: z.number().int().nonnegative().max(2_147_483_647),
		price: z.number().int().positive().max(8000)
	});
	app.get('/demon/offers', { preHandler: app.authenticate, schema: { tags: ['Shop'] } }, async (req, reply) => {
		reply.header('Cache-Control', 'private, no-store');
		return getDemonShop(req.user.id);
	});
	app.get('/demon/sacrificed', { preHandler: app.authenticate, schema: { tags: ['Shop'] } }, async (req, reply) => {
		reply.header('Cache-Control', 'private, no-store');
		return getSacrificedDinoz(req.user.id);
	});
	app.get<{ Params: z.infer<typeof demonShopParams> }>(
		'/demon/:dinozId',
		{ preHandler: app.authenticate, schema: { tags: ['Shop'], params: demonShopParams } },
		async (req, reply) => {
			reply.header('Cache-Control', 'private, no-store');
			return getDemonShop(req.user.id, req.params.dinozId);
		}
	);
	app.post<{ Params: z.infer<typeof directPurchaseParams> }>(
		'/demon/offers/buy/:offerId',
		{ preHandler: app.authenticate, schema: { tags: ['Shop'], params: directPurchaseParams } },
		async req => invokeDemon(req.user.id, req.params.offerId)
	);
	app.post<{ Params: z.infer<typeof demonPurchaseParams> }>(
		'/demon/:dinozId/buy/:offerId',
		{ preHandler: app.authenticate, schema: { tags: ['Shop'], params: demonPurchaseParams } },
		async req => invokeDemon(req.user.id, req.params.offerId, req.params.dinozId)
	);
	app.post<{ Params: z.infer<typeof demonShopParams>; Body: z.infer<typeof demonTradeBody> }>(
		'/demon/:dinozId/sacrifice',
		{ preHandler: app.authenticate, schema: { tags: ['Shop'], params: demonShopParams, body: demonTradeBody } },
		req => sacrificeDinoz(req.user.id, req.params.dinozId, req.body)
	);
	app.post<{ Params: z.infer<typeof demonShopParams>; Body: z.infer<typeof demonTradeBody> }>(
		'/demon/:dinozId/recover',
		{ preHandler: app.authenticate, schema: { tags: ['Shop'], params: demonShopParams, body: demonTradeBody } },
		req => recoverSacrificedDinoz(req.user.id, req.params.dinozId, req.body)
	);

	// Shop Dinoz
	app.get('/dinoz', { preHandler: app.authenticate, schema: { tags: ['Shop'] } }, getDinozFromDinozShop);
	app.post(
		'/dinoz/buydinoz/:id',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Shop'],
				params: shopDinozIdParamsSchema
			}
		},
		buyDinoz
	);
	// Shop Items or Ingredients
	app.get(
		'/getshop/:shopId',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Shop'],
				params: shopIdParamsSchema
			}
		},
		getItemsFromShopHandler
	);
	app.put(
		'/buyitem/:shopId',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Shop'],
				params: shopIdParamsSchema
			}
		},
		buyItemHandler
	);
	// Itinerant Merchant
	app.get(
		'/getitinerantshop/:dinozId',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Shop'],
				params: itinerantDinozIdParamsSchema
			}
		},
		getIngredientsFromItinerantShop
	);
	app.put(
		'/sellingredient/:dinozId',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Shop'],
				params: itinerantDinozIdParamsSchema,
				body: sellIngredientsBodySchema
			}
		},
		sellIngredient
	);
}
