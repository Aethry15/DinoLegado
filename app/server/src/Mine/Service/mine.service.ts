import { defaultConditionKeyMaps } from '@dinorpg/core/models/conditions/defaultConditionKeyMaps.js';
import {
	getMineZone,
	MINE_ACTIONS_PER_SHIFT,
	MINE_FEATURE,
	MINE_GOLD_PER_SHIFT,
	MINE_PLACE,
	MINE_SHIFT_HOURS,
	MINE_SHIFT_MS,
	mineGatherTypes,
	MineLock,
	MineStartBlock,
	MineView,
	MineZoneKey,
	mineZoneLocks,
	mineZones
} from '@dinorpg/core/models/mine/mine.js';
import { parseCondition } from '@dinorpg/core/models/utils/conditions/parseConditions.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState, Prisma } from '../../../../prisma/index.js';
import { assertFreeForWorld } from '../../Clan/Service/championshipOccupation.js';
import gameConfig from '../../config/game.config.js';
import { assertDinozNotConcentratingTx } from '../../Dinoz/Controller/concentrationDinoz.controller.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { prisma } from '../../prisma.js';
import { buildConditionContext } from '../../utils/conditions/buildConditionContext.js';
import { checkCondition } from '../../utils/conditions/checkCondition.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { isSameDay } from '../../utils/dateHelpers.js';
import type { MineStartInput } from '../Schema/mine.schema.js';
import { loadMinePlayer, MinePlayer, settleMine } from './mineSettlement.js';

type Tx = Prisma.TransactionClient;
type Params = { id: number };

function mineFeatureActive() {
	return gameConfig.world.activeFeatures.includes(MINE_FEATURE);
}

function questDone(player: MinePlayer, dinozId: number, condition?: string) {
	if (!condition) return true;
	return checkCondition(parseCondition(condition), buildConditionContext(player, dinozId, defaultConditionKeyMaps));
}

async function readMineDinoz(tx: Tx, userId: string, dinozId: number) {
	const player = await loadMinePlayer(tx, userId, dinozId);
	const dinoz = player?.dinoz[0];
	if (!player || !dinoz) throw new ExpectedError('dinozNotFound', { statusCode: 404, params: { dinozId } });
	return { player, dinoz };
}

function startBlocks(
	dinoz: MinePlayer['dinoz'][number],
	mine: { endedAt: Date | null } | null,
	now: Date
): MineStartBlock[] {
	const blocks: MineStartBlock[] = [];
	if (!mineFeatureActive()) blocks.push('feature');
	if (dinoz.placeId !== MINE_PLACE) blocks.push('place');
	if (dinoz.life <= 0) blocks.push('dead');
	if (dinoz.state !== null || dinoz.canRename) blocks.push('busy');
	if (dinoz.leaderId !== null || dinoz.followers.length > 0) blocks.push('group');
	if (dinoz.remaining < MINE_ACTIONS_PER_SHIFT) blocks.push('actions');
	// Después de salir, vuelve a entrar al cambio de día (24 horas después siempre lo es).
	if (mine?.endedAt && isSameDay(mine.endedAt, now)) blocks.push('cooldown');
	return blocks;
}

function zoneOptions(player: MinePlayer, dinoz: MinePlayer['dinoz'][number]) {
	const skillIds = dinoz.skills.map(skill => skill.skillId);
	return mineZones.map(zone => {
		const locks: MineLock[] = mineZoneLocks(
			zone,
			{ level: dinoz.level, skillIds },
			questDone(player, dinoz.id, zone.condition)
		);
		return { key: zone.key, minLevel: zone.minLevel, quest: Boolean(zone.condition), locks };
	});
}

/** La mina vista desde el Dino: la jornada en curso, o las zonas que puede elegir y lo que le falta. */
export async function readMine(tx: Tx, userId: string, dinozId: number, now = new Date()): Promise<MineView> {
	await settleMine(tx, dinozId, now);
	const { player, dinoz } = await readMineDinoz(tx, userId, dinozId);
	const mine = await tx.dinozMine.findUnique({
		where: { dinozId },
		select: {
			zone: true,
			startedAt: true,
			shiftEndsAt: true,
			shifts: true,
			pendingGold: true,
			pendingIngredients: true,
			lastReport: true,
			endedAt: true
		}
	});
	const mining = dinoz.state === DinozState.mining;
	return {
		dinozId,
		mining,
		mine,
		blocks: mining ? [] : startBlocks(dinoz, mine, now),
		zones: zoneOptions(player, dinoz),
		gatherTypes: mineGatherTypes(dinoz.skills.map(skill => skill.skillId)),
		rules: {
			shiftHours: MINE_SHIFT_HOURS,
			actionsPerShift: MINE_ACTIONS_PER_SHIFT,
			goldPerShift: MINE_GOLD_PER_SHIFT
		}
	};
}

export async function startMine(tx: Tx, userId: string, dinozId: number, zoneKey: MineZoneKey, now = new Date()) {
	const { player, dinoz } = await readMineDinoz(tx, userId, dinozId);
	const mine = await tx.dinozMine.findUnique({ where: { dinozId }, select: { endedAt: true } });
	const blocks = startBlocks(dinoz, mine, now);
	if (blocks.length > 0) throw new ExpectedError(`mine.blocked.${blocks[0]}`, { statusCode: 409 });
	await assertFreeForWorld({ id: dinozId }, tx);
	await assertNoActiveMtDungeon(userId, [dinozId], tx);
	await assertDinozNotConcentratingTx(tx, dinozId);

	const zone = getMineZone(zoneKey);
	if (!zone) throw new ExpectedError('mine.unknownZone', { statusCode: 400 });
	const locks = mineZoneLocks(
		zone,
		{ level: dinoz.level, skillIds: dinoz.skills.map(skill => skill.skillId) },
		questDone(player, dinozId, zone.condition)
	);
	if (locks.length > 0) throw new ExpectedError(`mine.locked.${locks[0]}`, { statusCode: 409 });

	const shiftEndsAt = new Date(now.getTime() + MINE_SHIFT_MS);
	// La primera jornada gasta las acciones del día; las siguientes, las de cada día que pasa en la mina
	// (el reinicio diario no se las devuelve mientras está dentro).
	const taken = await tx.dinoz.updateMany({
		where: { id: dinozId, userId, state: null, remaining: { gte: MINE_ACTIONS_PER_SHIFT } },
		data: {
			state: DinozState.mining,
			stateTimer: shiftEndsAt,
			remaining: { decrement: MINE_ACTIONS_PER_SHIFT },
			fight: false,
			gather: false
		}
	});
	if (taken.count !== 1) throw new ExpectedError('mine.blocked.busy', { statusCode: 409 });
	const shift = {
		zone: zone.key,
		startedAt: now,
		shiftEndsAt,
		leaving: false,
		shifts: 0,
		pendingGold: 0,
		pendingIngredients: {},
		endedAt: null
	};
	await tx.dinozMine.upsert({
		where: { dinozId },
		create: { dinozId, ...shift },
		update: { ...shift, lastReport: Prisma.DbNull }
	});
	return readMine(tx, userId, dinozId, now);
}

/** Saca al Dino en el momento, con lo recolectado hasta ahora. No vuelve a entrar hasta el cambio de día. */
export async function leaveMine(tx: Tx, userId: string, dinozId: number, now = new Date()) {
	const { dinoz } = await readMineDinoz(tx, userId, dinozId);
	const report = dinoz.state === DinozState.mining ? await settleMine(tx, dinozId, now, true) : null;
	if (!report) throw new ExpectedError('mine.notMining', { statusCode: 409 });
	const [mine, user] = await Promise.all([
		tx.dinozMine.findUniqueOrThrow({ where: { dinozId }, select: { shiftEndsAt: true } }),
		tx.user.findUniqueOrThrow({ where: { id: userId }, select: { lastLogin: true, matelasseur: true } })
	]);
	// La jornada gasta las acciones del día en que empieza. Si empezó otro día, el reinicio de hoy se las
	// saltó por estar en la mina: al salir las recibe.
	const shiftStart = new Date(mine.shiftEndsAt.getTime() - MINE_SHIFT_MS);
	if (!isSameDay(shiftStart, now) && isSameDay(user.lastLogin, now)) {
		await tx.dinoz.update({
			where: { id: dinozId },
			data: { remaining: Math.max(dinoz.remaining, user.matelasseur ? 4 : 3) }
		});
	}
	return readMine(tx, userId, dinozId, now);
}

export async function getMineHandler(req: FastifyRequest<{ Params: Params }>, _reply: FastifyReply) {
	const userId = req.user.id;
	return prisma.$transaction(tx => readMine(tx, userId, Number(req.params.id)));
}

export async function startMineHandler(
	req: FastifyRequest<{ Params: Params; Body: MineStartInput }>,
	_reply: FastifyReply
) {
	const userId = req.user.id;
	return withUserGameplayTransaction(userId, tx => startMine(tx, userId, Number(req.params.id), req.body.zone));
}

export async function leaveMineHandler(req: FastifyRequest<{ Params: Params }>, _reply: FastifyReply) {
	const userId = req.user.id;
	return withUserGameplayTransaction(userId, tx => leaveMine(tx, userId, Number(req.params.id)));
}
