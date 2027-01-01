import { defaultConditionKeyMaps } from '@dinorpg/core/models/conditions/defaultConditionKeyMaps.js';
import {
	getMineZone,
	MINE_ACTIONS_PER_SHIFT,
	MINE_GOLD_PER_SHIFT,
	MINE_MAX_SHIFTS_PER_SETTLEMENT,
	MINE_SHIFT_MS,
	mineGatherTypes,
	minePendingIngredients,
	mineShiftPart,
	MineShiftReport,
	MineSpot,
	mineSpots,
	MineZoneKey
} from '@dinorpg/core/models/mine/mine.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';

import { DinozState, Prisma } from '../../../../prisma/index.js';
import { addIngredientToInventory } from '../../Inventory/Controller/addIngredient.controller.js';
import {
	getIngredientMaxQuantity,
	hasIngredientKeeper,
	ingredientKeeperSelect
} from '../../Inventory/ingredientCapacity.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { addMoney } from '../../User/Controller/money.controller.js';
import { buildConditionContext } from '../../utils/conditions/buildConditionContext.js';
import { checkCondition } from '../../utils/conditions/checkCondition.js';
import { getNumberOfGatheringTries } from '../../utils/dinoz/getNumberOfGatheringTries.js';
import { getCompiledGather } from '../../utils/gather/gather.compiler.js';
import { discoverBox, initializeGatherGrid } from '../../utils/gather/gather.mapper.js';

type Tx = Prisma.TransactionClient;

/** Lo que hace falta para evaluar las condiciones de recolección y de las búsquedas, como en el juego. */
export async function loadMinePlayer(tx: Tx, userId: string, dinozId: number) {
	return tx.user.findUnique({
		where: { id: userId },
		select: {
			...ingredientKeeperSelect,
			id: true,
			items: { select: { itemId: true, quantity: true } },
			rewards: { select: { rewardId: true } },
			ingredients: { select: { ingredientId: true, quantity: true } },
			scenarios: { select: { scenarioKey: true, progression: true, tracking: true, updatedAt: true } },
			ranking: { select: { dinozCount: true, points: true } },
			dinoz: {
				where: { id: dinozId },
				select: {
					id: true,
					name: true,
					userId: true,
					placeId: true,
					level: true,
					life: true,
					raceId: true,
					state: true,
					leaderId: true,
					canRename: true,
					remaining: true,
					items: { select: { itemId: true } },
					skills: { select: { skillId: true } },
					status: { select: { statusId: true } },
					followers: { select: { id: true } }
				}
			}
		}
	});
}

export type MinePlayer = NonNullable<Awaited<ReturnType<typeof loadMinePlayer>>>;

export interface MineActionLoot {
	gold: number;
	ingredients: number[];
}

/**
 * Una acción de la jornada: una recolección en un punto al azar de la zona, como si el Dino estuviera allí.
 * Usa la cuadrícula del juego, las casillas que su habilidad le deja abrir y las mismas condiciones
 * (habilidades, búsquedas, lugar) que al recolectar a mano. Los objetos no se dan: solo oro e ingredientes.
 */
export function rollMineAction(
	player: MinePlayer,
	dinozId: number,
	spots: readonly MineSpot[],
	random: () => number = Math.random
): MineActionLoot {
	const dinoz = player.dinoz.find(entry => entry.id === dinozId);
	if (!dinoz || spots.length === 0) return { gold: 0, ingredients: [] };
	const spot = spots[Math.min(spots.length - 1, Math.floor(random() * spots.length))];
	const gather = getCompiledGather(spot.type);
	const atSpot = {
		...player,
		dinoz: player.dinoz.map(entry => (entry.id === dinozId ? { ...entry, placeId: spot.placeId } : entry))
	};
	const context = buildConditionContext(atSpot, dinozId, defaultConditionKeyMaps);
	if (!checkCondition(gather.condition, context)) return { gold: 0, ingredients: [] };
	const grid = initializeGatherGrid(player.id, spot.placeId, gather, context).grid as number[];
	// La cuadrícula ya viene barajada: abrir sus primeras casillas es abrir casillas al azar.
	const tries = Math.min(getNumberOfGatheringTries(dinoz, gather), grid.length);
	const boxes = Array.from({ length: tries }, (_, index): [number, number] => [
		Math.floor(index / gather.size),
		index % gather.size
	]);
	const result = discoverBox({ grid }, gather, context, ...boxes);
	return {
		gold: result.rewards.gold,
		ingredients: result.rewards.ingredients.flatMap(ingredient =>
			Array.from({ length: Math.max(1, ingredient.quantity ?? 1) }, () => ingredient.ingredientId)
		)
	};
}

/** Ingresa lo ganado: el oro entero, y cada ingrediente hasta el máximo del inventario. */
async function grantMineLoot(tx: Tx, player: MinePlayer, gold: number, gained: Map<number, number>) {
	if (gold > 0) await addMoney(player.id, gold, tx);
	const keeper = hasIngredientKeeper(player);
	const ingredients: MineShiftReport['ingredients'] = [];
	let lost = 0;
	for (const [ingredientId, quantity] of gained) {
		const held = player.ingredients.find(entry => entry.ingredientId === ingredientId)?.quantity ?? 0;
		const fits = Math.max(0, Math.min(quantity, getIngredientMaxQuantity(keeper, ingredientId) - held));
		if (fits > 0) {
			await addIngredientToInventory(player.id, ingredientId, fits, tx);
			ingredients.push({ ingredientId, quantity: fits });
		}
		lost += quantity - fits;
	}
	return { ingredients, lost };
}

/**
 * Cierra las jornadas de la mina ya terminadas. Cada jornada da su botín de oro y una recolección por cada
 * acción del día, que se guardan en la mina, y la siguiente empieza sola al acabar la anterior. Con `leave`,
 * el Dino sale ahora: suma lo que lleve de la jornada en curso y cobra todo lo guardado. La fila se bloquea
 * para que dos lecturas a la vez no cuenten dos veces la misma jornada.
 */
export async function settleMine(
	tx: Tx,
	dinozId: number,
	now = new Date(),
	leave = false
): Promise<MineShiftReport | null> {
	const locked = await tx.$queryRaw<{ dinozId: number }[]>`
		SELECT "dinozId" FROM "dinoz_mine" WHERE "dinozId" = ${dinozId} FOR UPDATE`;
	if (locked.length === 0) return null;
	const mine = await tx.dinozMine.findUnique({
		where: { dinozId },
		select: {
			zone: true,
			shiftEndsAt: true,
			leaving: true,
			shifts: true,
			pendingGold: true,
			pendingIngredients: true,
			dinoz: { select: { userId: true, state: true } }
		}
	});
	const userId = mine?.dinoz.userId;
	if (!mine || !userId || mine.dinoz.state !== DinozState.mining) return null;
	if (mine.shiftEndsAt > now && !leave) return null;
	const player = await loadMinePlayer(tx, userId, dinozId);
	const dinoz = player?.dinoz[0];
	if (!player || !dinoz) return null;

	const zone = getMineZone(mine.zone);
	const spots = zone ? mineSpots(zone, mineGatherTypes(dinoz.skills.map(skill => skill.skillId))) : [];
	let shiftEndsAt = mine.shiftEndsAt;
	let shifts = 0;
	// Se parte de lo que ya estaba guardado de jornadas anteriores.
	let gold = mine.pendingGold;
	const gained = new Map<number, number>(
		minePendingIngredients(mine.pendingIngredients).map(entry => [entry.ingredientId, entry.quantity])
	);
	const work = (actions: number) => {
		for (let action = 0; action < actions; action += 1) {
			const loot = rollMineAction(player, dinozId, spots);
			gold += loot.gold;
			for (const ingredientId of loot.ingredients) {
				gained.set(ingredientId, (gained.get(ingredientId) ?? 0) + 1);
			}
		}
	};
	// Si la zona ya no existe, el Dino sale y cobra lo que tenía guardado.
	let ended = !zone;
	while (zone && shiftEndsAt <= now && shifts < MINE_MAX_SHIFTS_PER_SETTLEMENT) {
		shifts += 1;
		gold += MINE_GOLD_PER_SHIFT;
		work(MINE_ACTIONS_PER_SHIFT);
		// Retirados antes de poder salir en cualquier momento: salen al acabar esta jornada.
		if (mine.leaving) {
			ended = true;
			break;
		}
		shiftEndsAt = new Date(shiftEndsAt.getTime() + MINE_SHIFT_MS);
	}
	// Por encima del tope, las jornadas pasan sin botín hasta la que está en curso.
	if (!ended && shiftEndsAt <= now) {
		const skipped = Math.floor((now.getTime() - shiftEndsAt.getTime()) / MINE_SHIFT_MS) + 1;
		shiftEndsAt = new Date(shiftEndsAt.getTime() + skipped * MINE_SHIFT_MS);
	}
	if (leave && !ended) {
		const part = mineShiftPart(shiftEndsAt, now);
		gold += part.gold;
		work(part.actions);
		ended = true;
	}

	const zoneKey = (zone?.key ?? mine.zone) as MineZoneKey;
	let report: MineShiftReport;
	if (ended) {
		// Al salir se cobra todo lo guardado; el tope de cada ingrediente se mira ahora.
		const { ingredients, lost } = await grantMineLoot(tx, player, gold, gained);
		report = { zone: zoneKey, shifts: mine.shifts + shifts, paid: true, gold, ingredients, lost };
	} else {
		const ingredients = [...gained]
			.map(([ingredientId, quantity]) => ({ ingredientId, quantity }))
			.sort((a, b) => a.ingredientId - b.ingredientId);
		report = { zone: zoneKey, shifts, paid: false, gold, ingredients, lost: 0 };
	}
	await tx.dinozMine.update({
		where: { dinozId },
		data: {
			shiftEndsAt,
			shifts: { increment: shifts },
			pendingGold: ended ? 0 : gold,
			pendingIngredients: ended
				? {}
				: Object.fromEntries(report.ingredients.map(entry => [String(entry.ingredientId), entry.quantity])),
			...(ended ? { lastReport: report as unknown as Prisma.InputJsonValue } : {}),
			endedAt: ended ? (shiftEndsAt < now ? shiftEndsAt : now) : null
		}
	});
	await tx.dinoz.update({
		where: { id: dinozId },
		data: ended ? { state: null, stateTimer: null, fight: false, gather: false } : { stateTimer: shiftEndsAt }
	});
	if (shifts > 0 || ended) {
		await newNotif(
			userId,
			NotificationType.MINE_SHIFT,
			JSON.stringify({ dinozName: dinoz.name, ended, ...report }),
			tx
		);
	}
	return report;
}

/** Los Dinos de la lista con una jornada terminada: settleMine no hace nada con los demás. */
export async function findDueMines(tx: Tx, dinozIds: readonly number[], now = new Date()): Promise<Set<number>> {
	if (dinozIds.length === 0) return new Set();
	const due = await tx.dinozMine.findMany({
		where: { dinozId: { in: [...dinozIds] }, shiftEndsAt: { lte: now } },
		select: { dinozId: true }
	});
	return new Set(due.map(mine => mine.dinozId));
}

/** Cierra las jornadas terminadas de todos los Dinos del jugador que están en la mina. */
export async function settleUserMines(tx: Tx, userId: string, now = new Date()) {
	const mining = await tx.dinoz.findMany({
		where: { userId, state: DinozState.mining },
		select: { id: true }
	});
	for (const dinoz of mining) {
		await settleMine(tx, dinoz.id, now);
	}
}
