import Fastify from 'fastify';
import { centenaryRoutes } from '../../src/User/Routes/centenary.routes.js';
import { beforeEach, it, expect } from 'vitest';
import { prisma } from '../../src/prisma.js';
import { centenaryAvailable, claimCentenary } from '../../src/User/Service/centenary.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';

beforeEach(async () => {
	await cleanDatabase();
	// The centenary campaign table is installed independently of Prisma migrations.
	await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "HundredAccountsGift" (
		"userId" uuid PRIMARY KEY REFERENCES "User"(id) ON DELETE CASCADE, "claimedAt" timestamptz
	)`;
});
const itemId = Item.BOX_LEGENDARY;
async function eligible() {
	const { id } = await createTestUser();
	await prisma.$executeRaw`INSERT INTO "HundredAccountsGift" ("userId") VALUES (${id}::uuid)`;
	return id;
}
async function stock(userId: string, itemId: Item = Item.BOX_LEGENDARY) {
	return (await prisma.userItems.findUnique({ where: { itemId_userId: { userId, itemId } } }))?.quantity ?? 0;
}
it('grants only once across tabs and retries', async () => {
	const id = await eligible();
	expect(await centenaryAvailable(id)).toBe(true);
	const results = await Promise.all(Array.from({ length: 8 }, () => claimCentenary(id)));
	expect(results.filter(r => r.status === 'claimed')).toHaveLength(1);
	expect(await centenaryAvailable(id)).toBe(false);
	expect((await claimCentenary(id)).status).toBe('unavailable');
	expect(await stock(id)).toBe(1);
	expect(await stock(id, Item.POTION_IRMA)).toBe(100);
});
it('preserves eligibility at inventory limit and increments existing stock', async () => {
	const userId = await eligible();
	await prisma.userItems.create({ data: { userId, itemId, quantity: 100 } });
	expect((await claimCentenary(userId)).status).toBe('full');
	expect(await stock(userId)).toBe(100);
	expect(await centenaryAvailable(userId)).toBe(true);
	await prisma.userItems.updateMany({ where: { userId, itemId }, data: { quantity: 99 } });
	expect((await claimCentenary(userId)).status).toBe('claimed');
	expect(await stock(userId)).toBe(100);
});
it('excludes later accounts and keeps grants independent', async () => {
	const a = await eligible(),
		b = await eligible(),
		late = await createTestUser();
	expect(await centenaryAvailable(late.id)).toBe(false);
	expect((await claimCentenary(late.id)).status).toBe('unavailable');
	expect(await stock(late.id)).toBe(0);
	await claimCentenary(a);
	expect(await centenaryAvailable(b)).toBe(true);
	await claimCentenary(b);
	expect(await stock(a)).toBe(1);
	expect(await stock(b)).toBe(1);
});
it.each([
	[false, 2000],
	[true, 3000]
] as const)('rolls back both items and retries at the potion limit with shopkeeper %s', async (shopKeeper, limit) => {
	const userId = await eligible();
	await prisma.user.update({ where: { id: userId }, data: { shopKeeper } });
	const potion = Item.POTION_IRMA;
	await prisma.userItems.create({ data: { userId, itemId: potion, quantity: limit - 99 } });
	expect((await claimCentenary(userId)).status).toBe('full');
	expect(await stock(userId)).toBe(0);
	expect(await stock(userId, potion)).toBe(limit - 99);
	expect(await centenaryAvailable(userId)).toBe(true);
	await prisma.userItems.updateMany({ where: { userId, itemId: potion }, data: { quantity: limit - 100 } });
	expect((await claimCentenary(userId)).status).toBe('claimed');
	expect(await stock(userId)).toBe(1);
	expect(await stock(userId, potion)).toBe(limit);
});

it('restricts both endpoints to the authenticated account, without caching', async () => {
	const app = Fastify();
	const id = await eligible(),
		other = await eligible();
	app.decorate('authenticate', async (req, reply) => {
		if (req.headers.authorization !== 'testsession') return reply.code(401).send();
		req.user = { id } as typeof req.user;
	});
	await app.register(centenaryRoutes, { prefix: '/api/users' });
	try {
		const url = '/api/users/me/hundred-accounts',
			headers = { authorization: 'testsession' };
		for (const method of ['GET', 'POST'] as const) expect((await app.inject({ method, url })).statusCode).toBe(401);
		const first = await app.inject({ method: 'GET', url, headers });
		expect(first.headers['cache-control']).toContain('no-store');
		expect(first.json()).toEqual({ available: true });
		expect((await app.inject({ method: 'POST', url, headers, payload: { userId: other } })).json()).toEqual({
			status: 'claimed'
		});
		expect((await app.inject({ method: 'GET', url, headers })).json()).toEqual({ available: false });
		expect(await stock(id)).toBe(1);
		expect(await stock(other)).toBe(0);
	} finally {
		await app.close();
	}
});
