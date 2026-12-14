import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Ingredient, ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { MARKET_EXPIRATION_JOB_KEY, MARKET_MIN_VALUE } from '@dinorpg/core/models/market/constants.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MoneyType, OfferStatus } from '../../../prisma/index.js';
import { ACCESS_TOKEN_COOKIE } from '../../src/config/cookie.js';
import { expireMarketOffer } from '../../src/Market/Service/expireMarketOffers.service.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { purchaseItemWithGold } from '../../src/Shop/Controller/purchaseItemWithGold.controller.js';
import { createAccountSessionTx } from '../../src/User/Service/accountSession.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const item = itemList[Item.PAMPLEBOUM];
const ingredient = ingredientList[Ingredient.ENERGIE_FEU];
let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(async () => {
	await cleanDatabase();
	await prisma.jobDefinition.create({
		data: { key: MARKET_EXPIRATION_JOB_KEY, name: 'Expire market offers', type: 'INTERVAL' }
	});
});
afterAll(async () => server.close());

async function marketPlayer() {
	const user = await createTestUser({ withTutorial: false });
	await createTestDinoz({ userId: user.id, placeId: PlaceEnum.PLACE_DU_MARCHE, canRename: false });
	const token = await prisma.$transaction(tx => createAccountSessionTx(tx, user.id));
	return { id: user.id, headers: { cookie: ACCESS_TOKEN_COOKIE + '=' + token } };
}

const itemWhere = (userId: string) => ({ itemId_userId: { itemId: item.itemId, userId } });
const ingredientWhere = (userId: string) => ({
	ingredientId_userId: { ingredientId: ingredient.ingredientId, userId }
});

async function setStock(userId: string, itemQuantity: number, ingredientQuantity: number) {
	await prisma.userItems.upsert({
		where: itemWhere(userId),
		create: { userId, itemId: item.itemId, quantity: itemQuantity },
		update: { quantity: itemQuantity }
	});
	await prisma.userIngredients.upsert({
		where: ingredientWhere(userId),
		create: { userId, ingredientId: ingredient.ingredientId, quantity: ingredientQuantity },
		update: { quantity: ingredientQuantity }
	});
}

async function readStock(userId: string) {
	const [stockItem, stockIngredient] = await Promise.all([
		prisma.userItems.findUniqueOrThrow({ where: itemWhere(userId) }),
		prisma.userIngredients.findUniqueOrThrow({ where: ingredientWhere(userId) })
	]);
	return { item: stockItem.quantity, ingredient: stockIngredient.quantity };
}

async function publish(seller: Awaited<ReturnType<typeof marketPlayer>>, itemCount: number, ingredientCount: number) {
	const result = await server.inject({
		method: 'PUT',
		url: '/api/market',
		headers: seller.headers,
		payload: {
			total: MARKET_MIN_VALUE,
			items: itemCount ? [{ itemId: item.itemId, quantity: itemCount }] : [],
			ingredients: ingredientCount ? [{ ingredientId: ingredient.ingredientId, quantity: ingredientCount }] : []
		}
	});
	expect(result.statusCode, result.body).toBe(200);
	return prisma.offer.findFirstOrThrow({ where: { sellerId: seller.id, status: OfferStatus.ONGOING } });
}

async function bid(bidder: Awaited<ReturnType<typeof marketPlayer>>, id: number) {
	const result = await server.inject({
		method: 'POST',
		url: '/api/market/' + id + '/bid',
		headers: bidder.headers,
		payload: { value: Math.ceil(MARKET_MIN_VALUE / 1000) }
	});
	expect(result.statusCode, result.body).toBe(200);
}

async function closeOffer(id: number) {
	await prisma.offer.update({
		where: { id },
		data: { endDate: new Date(Date.now() - 1000) }
	});
	expect(await expireMarketOffer(id)).toBe(true);
}

async function unbidOfferWithFullInventory() {
	const seller = await marketPlayer();
	await setStock(seller.id, item.maxQuantity, ingredient.maxQuantity);
	const offer = await publish(seller, 2, 3);
	expect(await readStock(seller.id)).toEqual({ item: item.maxQuantity - 2, ingredient: ingredient.maxQuantity - 3 });
	await setStock(seller.id, item.maxQuantity, ingredient.maxQuantity);
	return { seller, offer };
}

const returnedStock = { item: item.maxQuantity + 2, ingredient: ingredient.maxQuantity + 3 };

describe('market escrow returns above the purchase limit', () => {
	it('returns all items and ingredients exactly once on concurrent cancellations', async () => {
		const { seller, offer } = await unbidOfferWithFullInventory();
		const cancel = () =>
			server.inject({
				method: 'DELETE',
				url: '/api/market/' + offer.id,
				headers: seller.headers
			});
		const attempts = await Promise.all([cancel(), cancel()]);
		expect(attempts.map(response => response.statusCode).sort()).toEqual([200, 400]);
		expect(await prisma.offer.count({ where: { id: offer.id } })).toBe(0);
		expect(await readStock(seller.id)).toEqual(returnedStock);
	});

	it('returns the same stock after an unbid offer expires', async () => {
		const { seller, offer } = await unbidOfferWithFullInventory();
		await closeOffer(offer.id);
		const result = await server.inject({
			method: 'POST',
			url: '/api/market/' + offer.id + '/claim',
			headers: seller.headers
		});
		expect(result.statusCode, result.body).toBe(200);
		expect(await readStock(seller.id)).toEqual(returnedStock);
		expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe(OfferStatus.CLAIMED);
	});

	it('keeps an offer with a bid open even when its seller has full inventory', async () => {
		const { seller, offer } = await unbidOfferWithFullInventory();
		await bid(await marketPlayer(), offer.id);
		const result = await server.inject({
			method: 'DELETE',
			url: '/api/market/' + offer.id,
			headers: seller.headers
		});
		expect(result.statusCode, result.body).toBe(400);
		expect(result.json()).toMatchObject({ code: 'offerInProgress' });
		expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe(OfferStatus.ONGOING);
		expect(await readStock(seller.id)).toEqual({ item: item.maxQuantity, ingredient: ingredient.maxQuantity });
	});

	it.each([
		[1, 0, 'tooMuchItem'],
		[0, 1, 'tooMuchIngredient']
	])('refuses market delivery with over-cap stock (%i items, %i ingredients)', async (items, ingredients, code) => {
		const buyer = await marketPlayer();
		const seller = await marketPlayer();
		await setStock(seller.id, 1, 1);
		const offer = await publish(seller, items, ingredients);
		await bid(buyer, offer.id);
		await closeOffer(offer.id);
		await setStock(buyer.id, returnedStock.item, returnedStock.ingredient);
		const getPurchase = () =>
			server.inject({
				method: 'POST',
				url: '/api/market/' + offer.id + '/claim',
				headers: buyer.headers
			});
		const result = await getPurchase();
		expect(result.statusCode, result.body).toBe(400);
		expect(result.json()).toMatchObject({ code });
		expect(await readStock(buyer.id)).toEqual(returnedStock);
		expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe(OfferStatus.ENDED);
		await setStock(buyer.id, item.maxQuantity - items, ingredient.maxQuantity - ingredients);
		const accepted = await getPurchase();
		expect(accepted.statusCode, accepted.body).toBe(200);
		expect(await readStock(buyer.id)).toEqual({ item: item.maxQuantity, ingredient: ingredient.maxQuantity });
	});

	it('refuses a shop purchase above the item limit without debiting gold', async () => {
		const buyer = await marketPlayer();
		await setStock(buyer.id, returnedStock.item, returnedStock.ingredient);
		const readGold = () =>
			prisma.userWallet.findUniqueOrThrow({
				where: { userId_type: { userId: buyer.id, type: MoneyType.GOLD } },
				select: { amount: true }
			});
		const before = await readGold();
		await expect(
			purchaseItemWithGold({
				userId: buyer.id,
				itemId: item.itemId,
				quantity: 1,
				unitPrice: 1,
				maxQuantity: item.maxQuantity
			})
		).rejects.toThrow('maxQuantityInventory');
		expect(await readGold()).toEqual(before);
		expect(await readStock(buyer.id)).toEqual(returnedStock);
	});
});
