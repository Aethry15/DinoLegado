import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { GatherType } from '@dinorpg/core/models/enums/GatherType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { gatherListV2 } from '@dinorpg/core/models/gather/gatherListV2.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DinozState, OfferStatus } from '../../../prisma/index.js';
import { DEVOURER_PLACES } from '../../src/Devourer/devourerSettlement.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser, TEST_USER_PASSWORD } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const SOLD = itemList[Item.POTION_IRMA];
const PLANTS = gatherListV2[GatherType.CUEILLE1].action;
const BUSY = [DinozState.selling, DinozState.frozen, DinozState.mining, DinozState.resting, DinozState.unfreezing];
let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(() => cleanDatabase());
afterAll(() => server.close());

type User = Awaited<ReturnType<typeof createTestUser>>;
const cookies = new Map<string, string>();
async function call(user: User, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) {
	const cookie = cookies.get(user.id) ?? (await createFixturePlayerSession(user.id));
	cookies.set(user.id, cookie);
	return server.inject({ method, url: `/api/${url}`, headers: { cookie }, ...(payload ? { payload } : {}) });
}
const gold = async (user: User) =>
	(await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId: user.id, type: 'GOLD' } } })).amount;
const tickets = async (user: User) =>
	(await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId: user.id, type: 'TREASURE_TICKET' } } }))
		.amount;
const owned = async (user: User) =>
	(await prisma.userItems.findFirst({ where: { userId: user.id, itemId: SOLD.itemId } }))?.quantity ?? 0;
const setOwned = (user: User, quantity: number) =>
	prisma.userItems.upsert({
		where: { itemId_userId: { userId: user.id, itemId: SOLD.itemId } },
		create: { userId: user.id, itemId: SOLD.itemId, quantity },
		update: { quantity }
	});

/** Una subasta terminada: el vendedor puso 2 objetos (y quizá un Dino) y ganó una puja de 7 bonos. */
async function endedSale(withDinoz = false) {
	const [seller, winner] = [await createTestUser({ name: 'Vendedor' }), await createTestUser({ name: 'Ganador' })];
	for (const user of [seller, winner]) {
		await createTestDinoz({ userId: user.id, placeId: PlaceEnum.PLACE_DU_MARCHE });
		await prisma.ranking.update({ where: { userId: user.id }, data: { dinozCount: 2, points: 20, average: 10 } });
	}
	const sold = withDinoz ? await createTestDinoz({ userId: seller.id, placeId: PlaceEnum.PLACE_DU_MARCHE }) : null;
	if (sold) await prisma.dinoz.update({ where: { id: sold.id }, data: { state: DinozState.selling } });
	const offer = await prisma.offer.create({
		data: {
			sellerId: seller.id,
			sellerName: seller.name,
			dinozId: sold?.id,
			total: 5000,
			endDate: new Date(Date.now() - 1000),
			status: OfferStatus.ENDED,
			items: { create: [{ itemId: SOLD.itemId, quantity: 2, isIngredient: false }] },
			bids: { create: [{ userId: winner.id, userName: winner.name, value: 7 }] }
		}
	});
	await setOwned(winner, SOLD.maxQuantity);
	return { seller, winner, sold, offer, claim: (user: User) => call(user, 'POST', `market/${offer.id}/claim`) };
}

describe('mercado: el ganador no tiene sitio', () => {
	it('paga al vendedor una sola vez y guarda la compra hasta que el ganador la recoge', async () => {
		const { seller, winner, sold, offer, claim } = await endedSale(true);
		const before = await gold(seller);

		expect((await claim(winner)).json()).toMatchObject({ code: 'tooMuchItem' });
		expect((await claim(seller)).statusCode).toBe(200);
		expect(await gold(seller)).toBe(before + 7000);
		expect((await claim(seller)).statusCode).toBe(400);
		const pending = await call(seller, 'GET', `market/list/all?expired=true&onlyMines=true&sellerId=${seller.id}`);
		expect(pending.json()).toMatchObject({ total: 0 });
		const won = await call(winner, 'GET', `market/list/all?expired=true&onlyMines=true&wonBy=${winner.id}`);
		expect(won.json()).toMatchObject({ total: 1 });

		await setOwned(winner, 0);
		expect((await claim(winner)).statusCode).toBe(200);
		expect((await claim(winner)).statusCode).toBe(400);
		expect(await owned(winner)).toBe(2);
		expect(await gold(seller)).toBe(before + 7000);
		expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: sold!.id } })).toMatchObject({
			userId: winner.id,
			state: null
		});
		expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe(OfferStatus.CLAIMED);
	});

	it('no paga dos veces cuando el vendedor pulsa a la vez', async () => {
		const { seller, claim } = await endedSale();
		const before = await gold(seller);
		const codes = (await Promise.all([1, 2, 3].map(() => claim(seller)))).map(response => response.statusCode);
		expect(codes.filter(code => code === 200)).toHaveLength(1);
		expect(await gold(seller)).toBe(before + 7000);
	});

	it.each(['reset', 'delete'] as const)('entrega la compra si el vendedor ya cobró y hace %s', async mode => {
		const { seller, winner, sold, claim } = await endedSale(true);
		const before = await tickets(winner);
		expect((await claim(seller)).statusCode).toBe(200);
		const response =
			mode === 'reset'
				? await call(seller, 'POST', 'users/me/reset', { password: TEST_USER_PASSWORD })
				: await call(seller, 'DELETE', 'users/me/delete', { password: TEST_USER_PASSWORD });
		expect(response.statusCode, response.body).toBe(200);
		expect(await tickets(winner)).toBe(before);
		expect(await owned(winner)).toBe(SOLD.maxQuantity + 2);
		expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: sold!.id } })).toMatchObject({
			userId: winner.id,
			state: null
		});
	});
});

describe('reencarnar y recolectar', () => {
	async function veteran(state: DinozState | null, status?: number) {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({ userId: user.id, level: 45, placeId: PlaceEnum.DINOVILLE });
		await prisma.dinozSkills.create({ data: { dinozId: dinoz.id, skillId: Skill.REINCARNATION, state: true } });
		await prisma.dinoz.update({ where: { id: dinoz.id }, data: { state } });
		if (status) await prisma.dinozStatus.create({ data: { dinozId: dinoz.id, statusId: status } });
		await prisma.ranking.update({ where: { userId: user.id }, data: { dinozCount: 1, points: 45, average: 45 } });
		return { user, dinoz };
	}

	it.each(BUSY)('no reencarna a un Dino en estado %s', async state => {
		const { user, dinoz } = await veteran(state);
		expect((await call(user, 'PUT', `dinoz/reincarnate/${dinoz.id}`, {})).statusCode).toBe(409);
		expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: dinoz.id } })).toMatchObject({ level: 45, state });
	});

	it('conserva la Poción Anti-Sedh y quita los demás efectos', async () => {
		const { user, dinoz } = await veteran(null, DinozStatusId.ANTI_SEDH_POTION);
		await prisma.dinozStatus.create({ data: { dinozId: dinoz.id, statusId: DinozStatusId.FLIPPERS } });
		expect((await call(user, 'PUT', `dinoz/reincarnate/${dinoz.id}`, {})).statusCode).toBe(200);
		const status = (await prisma.dinozStatus.findMany({ where: { dinozId: dinoz.id } })).map(s => s.statusId);
		expect(status).toContain(DinozStatusId.ANTI_SEDH_POTION);
		expect(status).not.toContain(DinozStatusId.FLIPPERS);
	});

	it.each(BUSY)('no recolecta con un Dino en estado %s', async state => {
		const user = await createTestUser();
		const dinoz = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.UNIVERSITE });
		await prisma.dinozSkills.create({ data: { dinozId: dinoz.id, skillId: Skill.CUEILLETTE, state: true } });
		const grid = () => call(user, 'GET', `gather/grid/${PLANTS}/${dinoz.id}`);
		expect((await grid()).statusCode).toBe(200);
		await prisma.dinoz.update({ where: { id: dinoz.id }, data: { state, gather: true } });
		expect((await grid()).statusCode).toBe(409);
		const open = await call(user, 'PUT', `gather/${dinoz.id}`, { type: PLANTS, box: [[0, 0]] });
		expect(open.statusCode).toBe(409);
	});
});

it.each([
	['guarda las acciones de más', 9, 9],
	['repone las que faltan', 1, 3]
])('el ingreso diario %s', async (_name, remaining, expected) => {
	const user = await createTestUser();
	const dinoz = await createTestDinoz({ userId: user.id });
	await prisma.dinoz.update({ where: { id: dinoz.id }, data: { remaining } });
	await prisma.user.update({ where: { id: user.id }, data: { lastLogin: new Date(Date.now() - 30 * 3600_000) } });
	expect((await call(user, 'GET', 'users/me')).statusCode).toBe(200);
	expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: dinoz.id } })).remaining).toBe(expected);
});

it('la Torre descuenta un solo ataque cuando los defensores están muertos', async () => {
	const [owner, attacker] = [await createTestUser({ name: 'Torre' }), await createTestUser({ name: 'Atacante' })];
	const placeId = DEVOURER_PLACES[0]!;
	const dead = await createTestDinoz({ userId: owner.id, placeId });
	await prisma.dinoz.update({ where: { id: dead.id }, data: { life: 0 } });
	const dinoz = await createTestDinoz({ userId: attacker.id, placeId });
	await prisma.user.update({ where: { id: attacker.id }, data: { devourerAttacksLeft: 5 } });
	await prisma.devourerControl.create({ data: { placeId, userId: owner.id, dinozs: { connect: { id: dead.id } } } });
	const response = await call(attacker, 'POST', `dinoz/${dinoz.id}/devourer/attack`, {});
	expect(response.json()).toMatchObject({ victory: true });
	expect((await prisma.user.findUniqueOrThrow({ where: { id: attacker.id } })).devourerAttacksLeft).toBe(4);
});

it('expulsar dos veces a la vez al mismo miembro no da error', async () => {
	const [leader, member] = [await createTestUser({ name: 'Jefe' }), await createTestUser({ name: 'Miembro' })];
	const clan = await prisma.clan.create({ data: { name: 'Pruebas', leaderId: leader.id } });
	const [, seat] = await Promise.all(
		[leader, member].map(user => prisma.clanMember.create({ data: { clanId: clan.id, userId: user.id } }))
	);
	await prisma.user.updateMany({ where: { id: { in: [leader.id, member.id] } }, data: { clanId: clan.id } });
	const responses = await Promise.all([1, 2].map(() => call(leader, 'DELETE', `clan/${clan.id}/member/${seat!.id}`)));
	expect(responses.map(response => response.statusCode)).not.toContain(500);
	expect(await prisma.clanHistory.count({ where: { clanId: clan.id } })).toBe(1);
	expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).clanId).toBeNull();
});
