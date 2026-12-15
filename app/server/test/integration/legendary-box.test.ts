import { ItemEffect } from '@dinorpg/core/models/enums/ItemEffect.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addItemToInventory } from '../../src/Inventory/Controller/addItem.controller.js';
import { useItemUnlocked } from '../../src/Inventory/Service/useItem.service.js';
import { boxOpening } from '../../src/utils/gather/boxOpening.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

type UserRequest = Parameters<typeof useItemUnlocked>[0];
type UserReply = Parameters<typeof useItemUnlocked>[1];

beforeEach(async () => {
	await cleanDatabase();
});

afterEach(() => {
	vi.restoreAllMocks();
});

function useBox(userId: string, dinozId: number) {
	return useItemUnlocked(
		{
			user: {
				id: userId
			},
			params: {
				dinozId: String(dinozId),
				itemId: String(Item.BOX_LEGENDARY)
			}
		} as unknown as UserRequest,
		{} as UserReply
	);
}

async function getTreasureTickets(userId: string) {
	const wallet = await prisma.userWallet.findUnique({
		where: {
			userId_type: {
				userId,
				type: 'TREASURE_TICKET'
			}
		}
	});
	return wallet?.amount ?? 0;
}

async function getItemQuantity(userId: string, itemId: number) {
	const item = await prisma.userItems.findUnique({
		where: {
			itemId_userId: {
				userId,
				itemId
			}
		}
	});
	return item?.quantity ?? 0;
}

describe('Legendary box rewards', () => {
	it('draws exactly the approved rewards across all 100 percentile midpoints', () => {
		const random = vi.spyOn(Math, 'random');
		const counts: Record<number, number> = {};
		for (let i = 0; i < 100; i++) {
			random.mockReturnValue((i + 0.5) / 100);
			const reward = boxOpening(itemList[Item.BOX_LEGENDARY]);
			if (!('item' in reward)) throw new Error('Unexpected wallet reward');
			const id = reward.item.itemId;
			expect(reward.quantity).toBe(id >= 56 && id <= 60 ? 3 : 1);
			counts[id] = (counts[id] ?? 0) + 1;
		}
		expect(counts).toEqual({ 56: 3, 57: 3, 58: 3, 59: 3, 60: 3, 111: 5, 90: 20, 95: 20, 106: 20, 96: 20 });
	});
	it('keeps a Trice pending until it fits without rerolling or consuming another box', async () => {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({ userId: user.id });
		await addItemToInventory(user.id, Item.BOX_LEGENDARY, 1);
		await addItemToInventory(user.id, Item.TRICERAGNON_BABY, 10);
		const random = vi.spyOn(Math, 'random').mockReturnValue(0.7);
		await expect(useBox(user.id, dinoz.id)).rejects.toThrow('maxQuantityInventory');
		expect(await getItemQuantity(user.id, Item.BOX_LEGENDARY)).toBe(1);
		expect(await getItemQuantity(user.id, Item.TRICERAGNON_BABY)).toBe(10);
		await prisma.userItems.updateMany({
			where: { userId: user.id, itemId: Item.TRICERAGNON_BABY },
			data: { quantity: 9 }
		});
		random.mockReturnValue(0.99);
		await useBox(user.id, dinoz.id);
		expect(await getItemQuantity(user.id, Item.TRICERAGNON_BABY)).toBe(10);
		expect(await getItemQuantity(user.id, Item.BOX_LEGENDARY)).toBe(0);
		expect(await prisma.pendingBoxOpening.count({ where: { userId: user.id } })).toBe(0);
	});
	it.each([Item.SMOG_EGG, Item.SANTAZ_EGG_RARE])('honors previously drawn item %i', async itemId => {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({ userId: user.id });
		await addItemToInventory(user.id, Item.BOX_LEGENDARY, 1);
		await prisma.pendingBoxOpening.create({
			data: { userId: user.id, boxId: Item.BOX_LEGENDARY, itemId, quantity: 1 }
		});
		await useBox(user.id, dinoz.id);
		expect(await getItemQuantity(user.id, itemId)).toBe(1);
		expect(await getItemQuantity(user.id, Item.BOX_LEGENDARY)).toBe(0);
	});

	it('credits previously drawn treasure tickets directly to the wallet', async () => {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({
			userId: user.id
		});
		await addItemToInventory(user.id, Item.BOX_LEGENDARY, 1);
		const before = await getTreasureTickets(user.id);
		await prisma.pendingBoxOpening.create({
			data: { userId: user.id, boxId: Item.BOX_LEGENDARY, itemId: null, quantity: 100 }
		});
		vi.spyOn(Math, 'random').mockReturnValue(0.99);
		const result = await useBox(user.id, dinoz.id);
		expect(await getTreasureTickets(user.id)).toBe(before + 100);
		expect(await getItemQuantity(user.id, 991)).toBe(0);
		expect(await getItemQuantity(user.id, Item.BOX_LEGENDARY)).toBe(0);
		expect(result.effects).toContainEqual({
			category: ItemEffect.SPECIAL,
			value: 'box_legendary',
			effect: 'treasure_ticket',
			quantity: 100
		});
	});

	it('still grants standard item rewards', async () => {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({
			userId: user.id
		});
		await addItemToInventory(user.id, Item.BOX_LEGENDARY, 2);
		const before = await getTreasureTickets(user.id);
		// Select the first legendary reward.
		vi.spyOn(Math, 'random').mockReturnValue(0);
		await useBox(user.id, dinoz.id);
		expect(await getItemQuantity(user.id, Item.FIRE_SPHERE)).toBe(3);
		expect(await getItemQuantity(user.id, Item.BOX_LEGENDARY)).toBe(1);
		expect(await getTreasureTickets(user.id)).toBe(before);
	});

	it('honors pending tickets and creates the treasure wallet if it does not exist', async () => {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({
			userId: user.id
		});
		await prisma.pendingBoxOpening.create({
			data: { userId: user.id, boxId: Item.BOX_LEGENDARY, itemId: null, quantity: 100 }
		});
		await prisma.userWallet.deleteMany({
			where: {
				userId: user.id,
				type: 'TREASURE_TICKET'
			}
		});
		await addItemToInventory(user.id, Item.BOX_LEGENDARY, 1);
		vi.spyOn(Math, 'random').mockReturnValue(0.99);
		await useBox(user.id, dinoz.id);
		expect(await getTreasureTickets(user.id)).toBe(100);
	});

	it('prevents opening the same box twice', async () => {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({
			userId: user.id
		});
		await addItemToInventory(user.id, Item.BOX_LEGENDARY, 1);
		const before = await getTreasureTickets(user.id);
		vi.spyOn(Math, 'random').mockReturnValue(0.99);
		const results = await Promise.allSettled([useBox(user.id, dinoz.id), useBox(user.id, dinoz.id)]);
		expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
		expect(results.filter(result => result.status === 'rejected')).toHaveLength(1);
		expect(await getTreasureTickets(user.id)).toBe(before);
		expect(await getItemQuantity(user.id, Item.SOUFFLET_EGG)).toBe(1);
	});
});
