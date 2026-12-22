import { Action } from '@dinorpg/core/models/dinoz/dinozActions.js';
import { GatherType } from '@dinorpg/core/models/enums/GatherType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import {
	getMineZone,
	MINE_ACTIONS_PER_SHIFT,
	MINE_GOLD_PER_SHIFT,
	MINE_SHIFT_MS,
	minePendingIngredients,
	type MineShiftReport,
	mineSpots,
	type MineView
} from '@dinorpg/core/models/mine/mine.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DinozState } from '../../../prisma/index.js';
import { loadMinePlayer, rollMineAction, settleMine } from '../../src/Mine/Service/mineSettlement.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { getCompiledGather } from '../../src/utils/gather/gather.compiler.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
});

afterAll(async () => {
	await server.close();
});

async function createMiner(
	options: { level?: number; skills?: Skill[]; placeId?: PlaceEnum; remaining?: number } = {}
) {
	const user = await createTestUser({ withTutorial: false });
	const dinoz = await createTestDinoz({
		userId: user.id,
		canRename: false,
		level: options.level ?? 20,
		placeId: options.placeId ?? PlaceEnum.MINES_DE_CORAIL,
		remaining: options.remaining ?? 3
	});
	for (const skillId of options.skills ?? [Skill.ARCHEOLOGUE]) {
		await prisma.dinozSkills.create({ data: { dinozId: dinoz.id, skillId, state: true } });
	}
	const cookie = await createFixturePlayerSession(user.id);
	return { user, dinoz, cookie };
}

type Miner = Awaited<ReturnType<typeof createMiner>>;

function call(miner: Miner, method: 'GET' | 'POST', path = '', payload?: object) {
	return server.inject({
		method,
		url: `/api/mine/${miner.dinoz.id}${path}`,
		headers: { cookie: miner.cookie },
		...(payload ? { payload } : {})
	});
}

async function gold(userId: string) {
	const wallet = await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId, type: 'GOLD' } } });
	return wallet.amount;
}

async function endShiftAgo(dinozId: number, ms: number) {
	const shiftEndsAt = new Date(Date.now() - ms);
	await prisma.dinozMine.update({ where: { dinozId }, data: { shiftEndsAt } });
	await prisma.dinoz.update({ where: { id: dinozId }, data: { stateTimer: shiftEndsAt } });
	return shiftEndsAt;
}

describe('Mina — entrar', () => {
	it('muestra las zonas con lo que le falta a cada una', async () => {
		const miner = await createMiner({ level: 20 });
		const response = await call(miner, 'GET');
		expect(response.statusCode).toBe(200);
		const view = response.json() as MineView;
		expect(view.mining).toBe(false);
		expect(view.blocks).toEqual([]);
		const locks = Object.fromEntries(view.zones.map(zone => [zone.key, zone.locks]));
		expect(locks.dinoland).toEqual([]);
		expect(locks.steppe).toEqual([]);
		expect(locks.nimbao).toEqual(['level', 'quest']);
		expect(locks.caush).toEqual(['level', 'quest']);
		expect(view.gatherTypes).toEqual([GatherType.SEEK]);
	});

	it('manda al Dino a la zona elegida y le gasta las 3 acciones del día', async () => {
		const miner = await createMiner();
		const before = Date.now();
		const response = await call(miner, 'POST', '/start', { zone: 'iles' });
		expect(response.statusCode).toBe(200);
		expect((response.json() as MineView).mining).toBe(true);
		const dinoz = await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } });
		expect(dinoz.state).toBe(DinozState.mining);
		expect(dinoz.remaining).toBe(0);
		expect(dinoz.fight).toBe(false);
		expect(dinoz.gather).toBe(false);
		const mine = await prisma.dinozMine.findUniqueOrThrow({ where: { dinozId: miner.dinoz.id } });
		expect(mine.zone).toBe('iles');
		expect(mine.shiftEndsAt.getTime()).toBeGreaterThanOrEqual(before + MINE_SHIFT_MS - 1000);
		expect(mine.shiftEndsAt.getTime()).toBeLessThanOrEqual(Date.now() + MINE_SHIFT_MS);
		expect(dinoz.stateTimer?.getTime()).toBe(mine.shiftEndsAt.getTime());
	});

	it('no deja entrar fuera de las Minas de Coral, sin las acciones del día o con nivel o habilidad insuficiente', async () => {
		const away = await createMiner({ placeId: PlaceEnum.DINOVILLE });
		expect((await call(away, 'POST', '/start', { zone: 'dinoland' })).json()).toMatchObject({
			code: 'mine.blocked.place'
		});
		const tired = await createMiner({ remaining: 2 });
		expect((await call(tired, 'POST', '/start', { zone: 'dinoland' })).json()).toMatchObject({
			code: 'mine.blocked.actions'
		});
		const young = await createMiner({ level: 12 });
		expect((await call(young, 'POST', '/start', { zone: 'iles' })).json()).toMatchObject({
			code: 'mine.locked.level'
		});
		const unskilled = await createMiner({ skills: [Skill.FOUILLE] });
		expect((await call(unskilled, 'POST', '/start', { zone: 'dinoland' })).json()).toMatchObject({
			code: 'mine.locked.skill'
		});
		for (const miner of [away, tired, young, unskilled]) {
			expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } })).state).toBeNull();
		}
	});

	it('pide la búsqueda terminada en la cuenta, con cualquiera de sus Dinos', async () => {
		const miner = await createMiner({ level: 40 });
		expect((await call(miner, 'POST', '/start', { zone: 'caush' })).json()).toMatchObject({
			code: 'mine.locked.quest'
		});
		await prisma.userScenario.create({
			data: { userId: miner.user.id, scenarioKey: 'caush', progression: 44, tracking: 0 }
		});
		expect((await call(miner, 'POST', '/start', { zone: 'caush' })).statusCode).toBe(200);
	});

	it('no entra en grupo', async () => {
		const miner = await createMiner();
		await createTestDinoz({ userId: miner.user.id, canRename: false, placeId: PlaceEnum.MINES_DE_CORAIL }).then(
			follower => prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: miner.dinoz.id } })
		);
		expect((await call(miner, 'POST', '/start', { zone: 'iles' })).json()).toMatchObject({
			code: 'mine.blocked.group'
		});
	});
});

describe('Mina — mientras trabaja', () => {
	it('solo ofrece la acción de la mina y no deja moverse, beber Pociones de Irma ni recolectar', async () => {
		const miner = await createMiner();
		await call(miner, 'POST', '/start', { zone: 'iles' });
		const { cookie } = miner;

		const fiche = await server.inject({
			method: 'GET',
			url: `/api/dinoz/fiche/${miner.dinoz.id}`,
			headers: { cookie }
		});
		expect(fiche.statusCode).toBe(200);
		expect(fiche.json().actions.map((action: { name: string }) => action.name)).toEqual([Action.MINE]);

		const move = await server.inject({
			method: 'PUT',
			url: '/api/dinoz/move',
			headers: { cookie },
			payload: { dinozId: miner.dinoz.id, placeId: PlaceEnum.PORT_DE_PRECHE }
		});
		expect(move.json()).toMatchObject({ code: 'mine.dinozMining' });

		const irma = await server.inject({ method: 'POST', url: `/api/dinoz/${miner.dinoz.id}/irma`, headers: { cookie } });
		expect(irma.json()).toMatchObject({ code: 'mine.dinozMining' });

		const gather = await server.inject({
			method: 'PUT',
			url: `/api/gather/${miner.dinoz.id}`,
			headers: { cookie },
			payload: { type: 'seek', box: [[0, 0]] }
		});
		expect(gather.json()).toMatchObject({ code: 'mine.dinozMining' });

		const dinoz = await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } });
		expect(dinoz.placeId).toBe(PlaceEnum.MINES_DE_CORAIL);
		expect(dinoz.state).toBe(DinozState.mining);
	});

	it('se retira en el momento, con el oro del tiempo trabajado y una recolección cada 8 horas', async () => {
		const miner = await createMiner({
			skills: [Skill.APPRENTI_PECHEUR, Skill.PECHEUR_CONFIRME, Skill.MAITRE_PECHEUR]
		});
		await call(miner, 'POST', '/start', { zone: 'iles' });
		const goldBefore = await gold(miner.user.id);
		// Lleva una jornada completa y 18 de las 24 horas de la siguiente.
		await endShiftAgo(miner.dinoz.id, MINE_SHIFT_MS * 0.75);
		const response = await call(miner, 'POST', '/leave');
		expect(response.statusCode).toBe(200);
		const view = response.json() as MineView;
		expect(view.mining).toBe(false);
		expect(view.blocks).toContain('cooldown');
		const report = view.mine?.lastReport as MineShiftReport;
		expect(report).toMatchObject({ paid: true, shifts: 1 });
		expect(report.gold).toBeGreaterThanOrEqual(MINE_GOLD_PER_SHIFT * 1.75);
		expect((await gold(miner.user.id)) - goldBefore).toBe(report.gold);
		expect(await ingredientTotal(miner.user.id)).toBe(
			report.ingredients.reduce((sum, entry) => sum + entry.quantity, 0)
		);
		const dinoz = await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } });
		expect(dinoz.state).toBeNull();
		expect(dinoz.stateTimer).toBeNull();
	});

	it('al salir recién entrado no cobra nada ni recupera las acciones de hoy, y no se puede salir dos veces', async () => {
		const miner = await createMiner();
		await prisma.user.update({ where: { id: miner.user.id }, data: { lastLogin: new Date() } });
		await call(miner, 'POST', '/start', { zone: 'iles' });
		const goldBefore = await gold(miner.user.id);
		const [first, second] = await Promise.all([call(miner, 'POST', '/leave'), call(miner, 'POST', '/leave')]);
		expect([first.statusCode, second.statusCode].sort()).toEqual([200, 409]);
		expect(await gold(miner.user.id)).toBe(goldBefore);
		expect(await ingredientTotal(miner.user.id)).toBe(0);
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } })).remaining).toBe(0);
		expect((await call(miner, 'POST', '/leave')).json()).toMatchObject({ code: 'mine.notMining' });
	});

	it('al salir de una jornada empezada otro día recibe las acciones de hoy, pero no vuelve a la mina', async () => {
		const miner = await createMiner();
		await prisma.user.update({ where: { id: miner.user.id }, data: { lastLogin: new Date() } });
		await call(miner, 'POST', '/start', { zone: 'iles' });
		await endShiftAgo(miner.dinoz.id, -1000);
		await call(miner, 'POST', '/leave');
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } })).remaining).toBe(3);
		expect((await call(miner, 'POST', '/start', { zone: 'iles' })).json()).toMatchObject({
			code: 'mine.blocked.cooldown'
		});
		// Al cambiar el día, ya puede.
		await prisma.dinozMine.update({
			where: { dinozId: miner.dinoz.id },
			data: { endedAt: new Date(new Date().setHours(0, 0, 0, 0) - 1) }
		});
		expect((await call(miner, 'POST', '/start', { zone: 'iles' })).statusCode).toBe(200);
	});

	it('nadie saca al Dino de otro jugador', async () => {
		const miner = await createMiner();
		const other = await createMiner();
		await call(miner, 'POST', '/start', { zone: 'iles' });
		const response = await server.inject({
			method: 'POST',
			url: `/api/mine/${miner.dinoz.id}/leave`,
			headers: { cookie: other.cookie }
		});
		expect(response.statusCode).toBe(404);
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } })).state).toBe(DinozState.mining);
	});
});

function mineNotice(content: unknown) {
	return typeof content === 'string' ? JSON.parse(content) : content;
}

async function ingredientTotal(userId: string) {
	const held = await prisma.userIngredients.findMany({ where: { userId } });
	return held.reduce((sum, entry) => sum + entry.quantity, 0);
}

describe('Mina — jornadas y cobro al salir', () => {
	it('al acabar la jornada guarda el oro y lo recolectado en la mina, sin pagar ni dar experiencia, y empieza otra', async () => {
		const miner = await createMiner();
		await call(miner, 'POST', '/start', { zone: 'iles' });
		const goldBefore = await gold(miner.user.id);
		const ended = await endShiftAgo(miner.dinoz.id, 60_000);

		const view = (await call(miner, 'GET')).json() as MineView;
		expect(view.mining).toBe(true);
		expect(view.mine?.shifts).toBe(1);
		expect(new Date(view.mine!.shiftEndsAt).getTime()).toBe(ended.getTime() + MINE_SHIFT_MS);
		expect(view.mine?.pendingGold).toBeGreaterThanOrEqual(MINE_GOLD_PER_SHIFT);
		expect(view.mine?.lastReport).toBeNull();
		// Nada llega al jugador hasta que lo retire.
		expect(await gold(miner.user.id)).toBe(goldBefore);
		expect(await ingredientTotal(miner.user.id)).toBe(0);
		const dinoz = await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } });
		expect(dinoz.experience).toBe(0);
		expect(dinoz.stateTimer?.getTime()).toBe(ended.getTime() + MINE_SHIFT_MS);
		const notification = await prisma.notification.findFirstOrThrow({ where: { userId: miner.user.id } });
		expect(notification.type).toBe(NotificationType.MINE_SHIFT);
		expect(mineNotice(notification.content)).toMatchObject({ ended: false, paid: false, shifts: 1 });
	});

	it('guarda todas las jornadas que pasaron mientras el jugador no estaba', async () => {
		const miner = await createMiner();
		await call(miner, 'POST', '/start', { zone: 'iles' });
		await endShiftAgo(miner.dinoz.id, 2 * MINE_SHIFT_MS + 3_600_000);
		const view = (await call(miner, 'GET')).json() as MineView;
		expect(view.mine?.shifts).toBe(3);
		expect(view.mine?.pendingGold).toBeGreaterThanOrEqual(3 * MINE_GOLD_PER_SHIFT);
		const next = new Date(view.mine!.shiftEndsAt).getTime();
		expect(next).toBeGreaterThan(Date.now());
		expect(next).toBeLessThanOrEqual(Date.now() + MINE_SHIFT_MS);
	});

	it('al retirarlo cobra todo lo guardado de la estancia y lo de la jornada en curso', async () => {
		const miner = await createMiner({
			skills: [Skill.APPRENTI_PECHEUR, Skill.PECHEUR_CONFIRME, Skill.MAITRE_PECHEUR]
		});
		await call(miner, 'POST', '/start', { zone: 'iles' });
		const goldBefore = await gold(miner.user.id);
		await endShiftAgo(miner.dinoz.id, 2 * MINE_SHIFT_MS + 60_000);
		const saved = ((await call(miner, 'GET')).json() as MineView).mine!;
		expect(saved.shifts).toBe(3);

		await endShiftAgo(miner.dinoz.id, 60_000);
		const view = (await call(miner, 'POST', '/leave')).json() as MineView;
		expect(view.mining).toBe(false);
		const report = view.mine?.lastReport as MineShiftReport;
		expect(report).toMatchObject({ paid: true, shifts: 4, lost: 0 });
		expect(report.gold).toBeGreaterThanOrEqual(saved.pendingGold + MINE_GOLD_PER_SHIFT);
		expect(view.mine?.pendingGold).toBe(0);
		expect(view.mine?.pendingIngredients).toEqual({});
		// Llega todo junto: el oro y los ingredientes de las cuatro jornadas.
		expect((await gold(miner.user.id)) - goldBefore).toBe(report.gold);
		for (const ingredient of report.ingredients) {
			const held = await prisma.userIngredients.findUniqueOrThrow({
				where: { ingredientId_userId: { ingredientId: ingredient.ingredientId, userId: miner.user.id } }
			});
			expect(held.quantity).toBe(ingredient.quantity);
		}
		for (const ingredient of minePendingIngredients(saved.pendingIngredients)) {
			expect(
				report.ingredients.find(entry => entry.ingredientId === ingredient.ingredientId)?.quantity
			).toBeGreaterThanOrEqual(ingredient.quantity);
		}
		const notifications = await prisma.notification.findMany({ where: { userId: miner.user.id } });
		expect(notifications.map(notification => mineNotice(notification.content))).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ ended: false, paid: false, shifts: 3 }),
				expect.objectContaining({ ended: true, paid: true, shifts: 4 })
			])
		);
	});

	it('un Dino retirado con las reglas de antes sale al acabar la jornada y no vuelve a entrar ese día', async () => {
		const miner = await createMiner();
		await call(miner, 'POST', '/start', { zone: 'iles' });
		await prisma.dinozMine.update({ where: { dinozId: miner.dinoz.id }, data: { leaving: true } });
		await endShiftAgo(miner.dinoz.id, 60_000);

		const view = (await call(miner, 'GET')).json() as MineView;
		expect(view.mining).toBe(false);
		expect(view.mine?.endedAt).not.toBeNull();
		const dinoz = await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } });
		expect(dinoz.state).toBeNull();
		expect(dinoz.stateTimer).toBeNull();
		expect(dinoz.fight).toBe(false);

		// Aunque recupere las acciones (por ejemplo con Pociones de Irma), hoy no vuelve a entrar.
		await prisma.dinoz.update({ where: { id: miner.dinoz.id }, data: { remaining: 3 } });
		expect((await call(miner, 'POST', '/start', { zone: 'iles' })).json()).toMatchObject({
			code: 'mine.blocked.cooldown'
		});
	});

	it('al cobrar nunca pasa del máximo de cada ingrediente y cuenta lo que se pierde', async () => {
		const miner = await createMiner({
			skills: [Skill.APPRENTI_PECHEUR, Skill.PECHEUR_CONFIRME, Skill.MAITRE_PECHEUR]
		});
		await prisma.userIngredients.createMany({
			data: Object.values(ingredientList).map(ingredient => ({
				userId: miner.user.id,
				ingredientId: ingredient.ingredientId,
				quantity: ingredient.maxQuantity
			}))
		});
		await call(miner, 'POST', '/start', { zone: 'iles' });
		await endShiftAgo(miner.dinoz.id, 3 * MINE_SHIFT_MS + 60_000);
		const saved = ((await call(miner, 'GET')).json() as MineView).mine!;
		const savedCount = minePendingIngredients(saved.pendingIngredients).reduce((sum, entry) => sum + entry.quantity, 0);
		await endShiftAgo(miner.dinoz.id, 60_000);
		const report = ((await call(miner, 'POST', '/leave')).json() as MineView).mine?.lastReport as MineShiftReport;
		expect(report.ingredients).toEqual([]);
		expect(report.lost).toBeGreaterThanOrEqual(savedCount);
		const held = await prisma.userIngredients.findMany({ where: { userId: miner.user.id } });
		for (const entry of held) {
			const max = Object.values(ingredientList).find(item => item.ingredientId === entry.ingredientId)!.maxQuantity;
			expect(entry.quantity).toBeLessThanOrEqual(max);
		}
	});

	it('dos lecturas a la vez cuentan la jornada una sola vez', async () => {
		const miner = await createMiner();
		await call(miner, 'POST', '/start', { zone: 'iles' });
		await prisma.dinozMine.update({ where: { dinozId: miner.dinoz.id }, data: { leaving: true } });
		const goldBefore = await gold(miner.user.id);
		await endShiftAgo(miner.dinoz.id, 60_000);
		const reports = await Promise.all([
			prisma.$transaction(tx => settleMine(tx, miner.dinoz.id)),
			prisma.$transaction(tx => settleMine(tx, miner.dinoz.id))
		]);
		const paid = reports.filter(report => report !== null);
		expect(paid).toHaveLength(1);
		expect((await gold(miner.user.id)) - goldBefore).toBe(paid[0]!.gold);
		expect((await prisma.dinozMine.findUniqueOrThrow({ where: { dinozId: miner.dinoz.id } })).shifts).toBe(1);
	});
});

describe('Mina — recolección simulada', () => {
	it('cada acción recolecta en un punto de la zona con la cuadrícula y las condiciones del juego', async () => {
		// Como en el árbol de habilidades: Maestro Pescador llega después de Aprendiz y Pescador confirmado.
		const miner = await createMiner({
			skills: [Skill.APPRENTI_PECHEUR, Skill.PECHEUR_CONFIRME, Skill.MAITRE_PECHEUR]
		});
		const player = (await prisma.$transaction(tx => loadMinePlayer(tx, miner.user.id, miner.dinoz.id)))!;
		const spots = mineSpots(getMineZone('iles')!, [GatherType.FISH]);
		const fishIds = new Set(
			getCompiledGather(GatherType.FISH).found.flatMap(entry =>
				entry.reward.kind === 'ingredient' ? entry.reward.ids : []
			)
		);
		let found = 0;
		for (let roll = 0; roll < 40 * MINE_ACTIONS_PER_SHIFT; roll += 1) {
			const loot = rollMineAction(player, miner.dinoz.id, spots);
			for (const ingredientId of loot.ingredients) {
				expect(fishIds.has(ingredientId)).toBe(true);
				found += 1;
			}
		}
		expect(found).toBeGreaterThan(0);
	});
});

describe('Mina — reinicio diario', () => {
	it('no devuelve las acciones del día a un Dino que sigue en la mina', async () => {
		const miner = await createMiner();
		const other = await createTestDinoz({ userId: miner.user.id, canRename: false, remaining: 0 });
		await call(miner, 'POST', '/start', { zone: 'iles' });
		await prisma.user.update({
			where: { id: miner.user.id },
			data: { lastLogin: new Date(Date.now() - 2 * MINE_SHIFT_MS) }
		});
		const me = await server.inject({
			method: 'GET',
			url: '/api/users/me',
			headers: { cookie: miner.cookie }
		});
		expect(me.statusCode).toBe(200);
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: miner.dinoz.id } })).remaining).toBe(0);
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: other.id } })).remaining).toBe(3);
	});
});
