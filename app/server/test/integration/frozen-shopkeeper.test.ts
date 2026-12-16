import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { beforeEach, expect, it, vi } from 'vitest';

import { getDinozFromItinerantShop } from '../../src/Dinoz/Controller/getDinozFromItinerantShop.controller.js';
import { getDinozGatherData } from '../../src/Gather/Controller/getDinozGatherData.controller.js';
import { hasIngredientKeeper } from '../../src/Inventory/ingredientCapacity.js';
import { getAllIngredientsData } from '../../src/Inventory/Service/getAllIngredientsData.service.js';
import { assertUserCanReceiveOfferContent } from '../../src/Market/Helpers/marketInventory.helper.js';
import { prisma } from '../../src/prisma.js';
import { getUserShopItemsDataRequest } from '../../src/Shop/Controller/getUserShopItemsData.controller.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(async () => {
	await cleanDatabase();
});

it('lets another Dinoz gather and shop with the bonus without unfreezing the keeper or changing the item flag', async () => {
	const user = await createTestUser({ shopKeeper: false });
	const active = await createTestDinoz({ userId: user.id });
	const keeper = await frozenKeeper(user.id);
	const shop = await getUserShopItemsDataRequest(user.id);
	const gather = await getDinozGatherData(active.id, user.id);
	const merchant = await getDinozFromItinerantShop(active.id, user.id);
	for (const row of [shop, gather, merchant]) {
		expect(row?.shopKeeper).toBe(false);
		expect(hasIngredientKeeper(row!)).toBe(true);
		expect(row?.dinoz).toHaveLength(1);
	}
	expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: keeper.id } })).state).toBe('frozen');
});

const id = Object.values(ingredientList).find(i => i.maxQuantity === 5)!.ingredientId;
async function capacity(userId: string) {
	const reply = { status: vi.fn().mockReturnThis(), send: vi.fn() };
	await getAllIngredientsData({ user: { id: userId } } as FastifyRequest, reply as unknown as FastifyReply);
	expect(reply.status).toHaveBeenCalledWith(200);
	return reply.send.mock.calls[0][0].find((row: { id: number }) => row.id === id)?.maxQuantity;
}

async function frozenKeeper(userId: string) {
	const dino = await createTestDinoz({ userId });
	await prisma.dinoz.update({
		where: { id: dino.id },
		data: { state: 'frozen', skills: { create: { skillId: Skill.MAGASINIER, state: true } } }
	});
	return dino;
}

it('uses the frozen keeper for held ingredients and market receipts even if the account flag is stale', async () => {
	const user = await createTestUser();
	await prisma.user.update({ where: { id: user.id }, data: { shopKeeper: false } });
	const keeper = await frozenKeeper(user.id);
	await prisma.userIngredients.create({ data: { userId: user.id, ingredientId: id, quantity: 5 } });
	expect(await capacity(user.id)).toBe(8);
	const receive = (quantity: number) =>
		assertUserCanReceiveOfferContent(user.id, { items: [], ingredients: [{ ingredientId: id, quantity }] });
	await expect(receive(3)).resolves.toBeUndefined();
	await expect(receive(4)).rejects.toThrow('tooMuchIngredient');
	await prisma.dinoz.update({ where: { id: keeper.id }, data: { state: 'sacrificed' } });
	expect(await capacity(user.id)).toBe(5);
	await expect(receive(1)).rejects.toThrow('tooMuchIngredient');
});

it('also reports empty slots, isolates owners and never stacks multiple keepers', async () => {
	const user = await createTestUser(),
		other = await createTestUser();
	await prisma.user.update({ where: { id: user.id }, data: { shopKeeper: false } });
	await frozenKeeper(user.id);
	expect(await capacity(user.id)).toBe(8);
	await frozenKeeper(user.id);
	await prisma.user.update({ where: { id: user.id }, data: { shopKeeper: true } });
	expect(await capacity(user.id)).toBe(8);
	await prisma.userIngredients.create({ data: { userId: other.id, ingredientId: id, quantity: 1 } });
	expect(await capacity(other.id)).toBe(5);
});
