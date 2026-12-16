import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';

import type { Prisma } from '../../../prisma/index.js';
import { getIngredientMaxQuantity } from '../../src/Inventory/ingredientCapacity.js';
import { getAllIngredientsData } from '../../src/Inventory/Service/getAllIngredientsData.service.js';
import { assertUserCanReceiveOfferContent } from '../../src/Market/Helpers/marketInventory.helper.js';

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('../../src/prisma.js', () => ({ prisma: { user: { findUnique } } }));

describe('ingredient capacity', () => {
	it.each([
		[5, 8],
		[20, 30],
		[50, 75],
		[100, 150]
	])('applies the bonus once for base %i', (base, limit) => {
		const { ingredientId } = Object.values(ingredientList).find(i => i.maxQuantity === base)!;
		expect(getIngredientMaxQuantity(true, ingredientId)).toBe(limit);
		expect(getIngredientMaxQuantity(true, ingredientId)).toBe(limit);
		expect(getIngredientMaxQuantity(false, ingredientId)).toBe(base);
	});

	it.each([true, false])('reports the account cap and preserves excess stock (shopKeeper=%s)', async shopKeeper => {
		const { ingredientId } = Object.values(ingredientList).find(i => i.maxQuantity === 5)!;
		findUnique.mockResolvedValueOnce({
			shopKeeper,
			_count: { dinoz: 0 },
			ingredients: [{ ingredientId, quantity: 10 }]
		});
		const reply = { status: vi.fn().mockReturnThis(), send: vi.fn() };
		await getAllIngredientsData({ user: { id: 'player' } } as FastifyRequest, reply as unknown as FastifyReply);
		expect(findUnique).toHaveBeenCalledWith(
			expect.objectContaining({ select: expect.objectContaining({ shopKeeper: true }) })
		);
		expect(reply.send.mock.calls[0][0]).toContainEqual({
			id: ingredientId,
			quantity: 10,
			maxQuantity: shopKeeper ? 8 : 5
		});
		expect(reply.send.mock.calls[0][0].filter((i: { quantity: number }) => i.quantity !== 0)).toHaveLength(1);
	});

	it.each([true, false])('allows exactly the available space in market receipts (shopKeeper=%s)', async shopKeeper => {
		const { ingredientId } = Object.values(ingredientList).find(i => i.maxQuantity === 5)!;
		const user = { shopKeeper, dinoz: [], ingredients: [{ ingredientId, quantity: 4 }] };
		const tx = { user: { findUniqueOrThrow: async () => user } } as unknown as Prisma.TransactionClient;
		const receive = (quantity: number) =>
			assertUserCanReceiveOfferContent('player', { items: [], ingredients: [{ ingredientId, quantity }] }, tx);
		const space = shopKeeper ? 4 : 1;
		await expect(receive(space)).resolves.toBeUndefined();
		await expect(receive(space + 1)).rejects.toThrow('tooMuchIngredient');
	});

	it('rejects unknown ingredients', () => {
		expect(() => getIngredientMaxQuantity(true, -1)).toThrow();
	});
});
