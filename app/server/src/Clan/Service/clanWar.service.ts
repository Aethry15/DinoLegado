import {
	CLAN_CASTLE_WORKS,
	clanCastleArmor,
	clanCastleSwampDelay,
	clanCastleWorkLevel,
	nextClanCastleWork
} from '@dinorpg/core/models/clan/clanCastleWorks.js';
import {
	CLAN_FAREWELL_MS,
	CLAN_HEROIC_REPAIRS,
	CLAN_MORALE_MAX,
	type ClanHeroicAction,
	clanMoraleAfter,
	clanMoraleGain,
	pickClanHeroicAction
} from '@dinorpg/core/models/clan/clanHeroics.js';
import {
	castClanSpellOn,
	CLAN_REINFORCEMENTS_MS,
	CLAN_SPELLS,
	clanCastleColor,
	clanSpellBlock,
	clanSpellDefenders,
	clanSpellGold,
	clanSpellsInAssault,
	clanSpellsLeft,
	isLastingClanSpell
} from '@dinorpg/core/models/clan/clanSpells.js';
import {
	BARE_CLAN_CASTLE,
	CLAN_CASTLE_LIFE,
	CLAN_CASTLE_REBUILD_MS,
	CLAN_WAR_ANNOUNCE_MS,
	CLAN_WAR_DURATION_MS,
	CLAN_WAR_HOLD_MANA,
	CLAN_WAR_HOLD_MIN_ASSAULTS,
	CLAN_WAR_RECIPE_MANA,
	CLAN_WAR_REST_MS,
	CLAN_WAR_START_MANA,
	CLAN_WAR_WALL_DAMAGE,
	clanCastleCost,
	type ClanWarContender,
	type ClanWarCost,
	clanWarDay,
	clanWarDeclarationBlock,
	clanWarDeclarationCost,
	clanWarLoot,
	type ClanWarPhase,
	clanWarPhase,
	clanWarRecipe,
	type ClanWarResult,
	clanWarSeasonDates,
	type ClanWarSide,
	clanWarTotalMana,
	currentOrNextClanWarSeason,
	isClanWarDinozOut,
	otherClanWarSide,
	pickClanCastlePlace,
	pickClanWarDefenders,
	repairedClanCastleLife,
	settleClanCastle
} from '@dinorpg/core/models/clan/clanWar.js';
import {
	CLAN_WAR_ALLY_REPAIR,
	CLAN_WAR_ALLY_REPAIR_MAX,
	CLAN_WAR_CAULDRON_MANA,
	CLAN_WAR_PRIZE_DAYS,
	CLAN_WAR_TURNOUT_MANA,
	CLAN_WAR_TURNOUT_MIN_MEMBERS,
	clanWarAllianceBlock,
	clanWarCauldronMana
} from '@dinorpg/core/models/clan/clanWarTurnout.js';
import type {
	ClanWarGuardBlock,
	ClanWarMemberView,
	ClanWarSideSummary,
	ClanWarSummary,
	ClanWarView
} from '@dinorpg/core/models/clan/clanWarView.js';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { ItemType } from '@dinorpg/core/models/enums/ItemType.js';
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState } from '../../../../prisma/client.js';
import type {
	ClanWar,
	ClanWarAlliance,
	ClanWarAssault,
	ClanWarCastle,
	ClanWarSeason,
	Prisma
} from '../../../../prisma/index.js';
import { calculateFightBetweenPlayers } from '../../Fight/Service/fight.service.js';
import { dischargeDinozScale } from '../../Inventory/Controller/dischargeDinozScale.controller.js';
import { removeItemFromDinoz } from '../../Inventory/Controller/removeItemFromDinoz.controller.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { prisma } from '../../prisma.js';
import { incrementUserStat } from '../../Stats/stats.service.js';
import { removeMoney } from '../../User/Controller/money.controller.js';
import { lockUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { CLAN_WAR_RULES } from '../../utils/fight/fight.mapper.js';
import { memberHasRight } from '../Controller/memberHasRight.controller.js';
import { clanIdParamSchema } from '../Schema/clan.schema.js';
import {
	clanCastleWorkSchema,
	clanSpellSchema,
	clanWarAttackSchema,
	clanWarDinozSchema,
	clanWarGuardOrderSchema,
	clanWarRivalSchema,
	createClanWarSeasonSchema
} from '../Schema/clanWar.schema.js';
import {
	alliancesOf,
	alliesAmong,
	awardClanWarPrizes,
	countActive,
	dropRequestsOfFullClans,
	fightingMember,
	recordGuardOwners,
	recordTurnout,
	repairedToday,
	turnoutManaDue,
	turnoutOf
} from './clanWarTurnout.service.js';

export const CLAN_WAR_JOB_KEY = 'clan-war';

type Tx = Prisma.TransactionClient;
type Castle = ClanWarCastle & { clan: { name: string } };
/** A season with its row locked: whoever holds it is the only one changing its castles and wars. */
interface LockedSeason {
	row: ClanWarSeason;
	phase: ClanWarPhase;
	now: Date;
}

const TRANSACTION = { maxWait: 5_000, timeout: 30_000 };
const RECENT_WARS = 10;
/** The monster each level of the cage keeps: it comes out to defend along with the guards. */
const CAGE_MONSTERS = [Monster.GOUPIGNON, Monster.FLAM, Monster.KORGON];
const UNAVAILABLE_STATES: DinozState[] = [
	DinozState.frozen,
	DinozState.sacrificed,
	DinozState.selling,
	DinozState.clinic,
	DinozState.unfreezing,
	DinozState.mining
];
const FIGHTER = {
	items: true,
	skills: { where: { state: { equals: true } } },
	status: true,
	catches: true,
	user: { select: { id: true, name: true, cooker: true, clanId: true } }
} as const;

const isAvailable = (dinoz: { life: number; state: DinozState | null }) =>
	dinoz.life > 0 && !(dinoz.state && UNAVAILABLE_STATES.includes(dinoz.state));

const sideOf = (war: Pick<ClanWar, 'attackerClanId'>, clanId: number): ClanWarSide =>
	war.attackerClanId === clanId ? 'attacker' : 'defender';
const rivalOf = (war: Pick<ClanWar, 'attackerClanId' | 'defenderClanId'>, clanId: number) =>
	war.attackerClanId === clanId ? war.defenderClanId : war.attackerClanId;
const involving = (clanId: number) => ({ OR: [{ attackerClanId: clanId }, { defenderClanId: clanId }] });

// --- Season ---------------------------------------------------------------------------------------

/** The edition being played or announced; the last one played stays until the next is announced. */
const latestSeason = (db: Pick<Tx, 'clanWarSeason'>) => db.clanWarSeason.findFirst({ orderBy: { startAt: 'desc' } });

/** The castle as it is at `now`. Nothing is written: see `saveCastle`. */
function currentCastle<T extends ClanWarCastle>(castle: T, season: ClanWarSeason, now: Date): T {
	return settleClanCastle(castle, clanWarSeasonDates(season.startAt), now, Math.random);
}

const saveCastle = (tx: Tx, castle: ClanWarCastle) =>
	tx.clanWarCastle.update({
		where: { id: castle.id },
		data: {
			placeId: castle.placeId,
			life: castle.life,
			maxLife: castle.maxLife,
			works: castle.works,
			work: castle.work,
			workReadyAt: castle.workReadyAt,
			morale: castle.morale,
			spells: castle.spells,
			spellDay: castle.spellDay,
			daySpells: castle.daySpells,
			reinforcedUntil: castle.reinforcedUntil,
			castleMana: castle.castleMana,
			savedMana: castle.savedMana,
			settledAt: castle.settledAt,
			rebuildAt: castle.rebuildAt,
			protectedUntil: castle.protectedUntil,
			recipeDay: castle.recipeDay,
			finalRank: castle.finalRank
		}
	});

const finishWar = (tx: Tx, warId: number, result: ClanWarResult, finishedAt: Date) =>
	tx.clanWar.update({ where: { id: warId }, data: { result, finishedAt } });

/** A war cut short by a third clan costs nothing: whoever declared it gets its ingredients back. */
async function cancelWar(tx: Tx, war: Pick<ClanWar, 'id' | 'attackerClanId' | 'cost'>, now: Date) {
	await finishWar(tx, war.id, 'cancelled', now);
	const clanId = war.attackerClanId;
	for (const { ingredientId, quantity } of war.cost as unknown as ClanWarCost) {
		await tx.clanIngredient.upsert({
			where: { ingredientId_clanId: { ingredientId, clanId } },
			create: { clanId, ingredientId, quantity },
			update: { quantity: { increment: quantity } }
		});
	}
}

/** Repairs the walls still standing of these clans, unless another war goes on around them. */
async function repairCastles(tx: Tx, season: ClanWarSeason, clanIds: number[], now: Date) {
	for (const clanId of new Set(clanIds)) {
		const busy = await tx.clanWar.count({ where: { seasonId: season.id, finishedAt: null, ...involving(clanId) } });
		if (busy > 0) continue;
		const castle = await tx.clanWarCastle.findUniqueOrThrow({
			where: { seasonId_clanId: { seasonId: season.id, clanId } }
		});
		const settled = currentCastle(castle, season, now);
		await saveCastle(tx, { ...settled, life: repairedClanCastleLife(settled) });
	}
}

/**
 * Locks the season and applies what fell due: castles rebuilt, the mana of the days that ended, wars
 * whose time ran out and, once it is over, the final ranking and its prizes. Every change of the event
 * starts here.
 */
async function lockSeason(tx: Tx, now: Date): Promise<LockedSeason> {
	const latest = await latestSeason(tx);
	if (!latest) throw new ExpectedError('clanWar.noSeason');
	await tx.$queryRaw`SELECT "id" FROM "ClanWarSeason" WHERE "id" = ${latest.id} FOR UPDATE`;
	let row = await tx.clanWarSeason.findUniqueOrThrow({ where: { id: latest.id } });
	const phase = clanWarPhase(clanWarSeasonDates(row.startAt), now);
	if (row.finishedAt) return { row, phase, now };

	const rebuilt = await tx.clanWarCastle.findMany({ where: { seasonId: row.id, rebuildAt: { lte: now } } });
	for (const castle of rebuilt) await saveCastle(tx, currentCastle(castle, row, now));

	const standing = await tx.clanWarCastle.findMany({ where: { seasonId: row.id } });
	const due = await turnoutManaDue(
		tx,
		row,
		standing.map(castle => castle.clanId),
		now
	);
	if (due) {
		for (const castle of standing) {
			const settled = currentCastle(castle, row, now);
			await saveCastle(tx, { ...settled, castleMana: settled.castleMana + (due.mana.get(castle.clanId) ?? 0) });
		}
		row = await tx.clanWarSeason.update({ where: { id: row.id }, data: { settledDay: due.settledDay } });
	}

	const over = await tx.clanWar.findMany({
		where: { seasonId: row.id, finishedAt: null, endAt: { lte: now } },
		include: { _count: { select: { assaults: { where: { side: 'attacker' } } } } }
	});
	for (const war of over) {
		if (war._count.assaults >= CLAN_WAR_HOLD_MIN_ASSAULTS) {
			const castle = await tx.clanWarCastle.findUniqueOrThrow({
				where: { seasonId_clanId: { seasonId: row.id, clanId: war.defenderClanId } }
			});
			const settled = currentCastle(castle, row, now);
			await saveCastle(tx, { ...settled, castleMana: settled.castleMana + CLAN_WAR_HOLD_MANA });
		}
		await finishWar(tx, war.id, 'held', war.endAt);
	}
	await repairCastles(
		tx,
		row,
		over.flatMap(war => [war.attackerClanId, war.defenderClanId]),
		now
	);

	if (phase === 'finished') {
		const castles = await tx.clanWarCastle.findMany({ where: { seasonId: row.id } });
		const ranked = castles.map(castle => currentCastle(castle, row, now)).sort(byMana);
		for (const [index, castle] of ranked.entries()) await saveCastle(tx, { ...castle, finalRank: index + 1 });
		await tx.clanWarGuard.deleteMany({ where: { castle: { seasonId: row.id } } });
		await awardClanWarPrizes(tx, row, new Map(ranked.map((castle, index) => [castle.clanId, index + 1])));
		row = await tx.clanWarSeason.update({
			where: { id: row.id },
			data: { finishedAt: clanWarSeasonDates(row.startAt).endAt }
		});
	}
	return { row, phase, now };
}

/** The most mana first; between equals, the clan that built its castle earlier. */
const byMana = (a: ClanWarCastle, b: ClanWarCastle) => clanWarTotalMana(b) - clanWarTotalMana(a) || a.id - b.id;

async function castleOf(tx: Tx, season: LockedSeason, clanId: number): Promise<Castle | null> {
	const castle = await tx.clanWarCastle.findUnique({
		where: { seasonId_clanId: { seasonId: season.row.id, clanId } },
		include: { clan: { select: { name: true } } }
	});
	return castle && currentCastle(castle, season.row, season.now);
}

async function requireCastle(tx: Tx, season: LockedSeason, clanId: number): Promise<Castle> {
	const castle = await castleOf(tx, season, clanId);
	if (!castle) throw new ExpectedError('clanWar.noCastle');
	return castle;
}

// --- Members --------------------------------------------------------------------------------------

async function requireFighter(tx: Tx, season: LockedSeason, userId: string): Promise<number> {
	const member = await tx.clanMember.findUnique({ where: { userId }, select: { clanId: true, dateJoin: true } });
	if (!member) throw new ExpectedError('notClanMember');
	if (member.dateJoin >= clanWarSeasonDates(season.row.startAt).truceEndAt) throw new ExpectedError('clanWar.lateJoin');
	return member.clanId;
}

async function requireManager(userId: string): Promise<number> {
	const member = await prisma.clanMember.findUnique({ where: { userId }, select: { clanId: true } });
	if (!member) throw new ExpectedError('notClanMember');
	if (!(await memberHasRight(userId, member.clanId, ClanMemberRight.CLAN_WAR))) {
		throw new ExpectedError('clanWar.noRight');
	}
	return member.clanId;
}

async function pay(tx: Tx, clanId: number, cost: ClanWarCost) {
	for (const { ingredientId, quantity } of cost) {
		const { count } = await tx.clanIngredient.updateMany({
			where: { clanId, ingredientId, quantity: { gte: quantity } },
			data: { quantity: { decrement: quantity } }
		});
		if (count === 0) throw new ExpectedError('clanWar.notEnoughIngredients');
	}
}

async function notifyClan(tx: Tx, clanId: number, type: NotificationType, clan: string) {
	const members = await tx.clanMember.findMany({ where: { clanId }, select: { userId: true } });
	for (const { userId } of members) await newNotif(userId, type, { clan }, tx);
}

// --- Castle and treasure --------------------------------------------------------------------------

export async function buildClanCastle(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		if (await castleOf(tx, season, clanId)) throw new ExpectedError('clanWar.alreadyBuilt');
		await pay(tx, clanId, clanCastleCost(await countActive(tx, season.row, clanId, now)));
		await tx.clanWarCastle.create({
			data: {
				seasonId: season.row.id,
				clanId,
				placeId: pickClanCastlePlace(Math.random),
				...BARE_CLAN_CASTLE,
				life: CLAN_CASTLE_LIFE,
				castleMana: CLAN_WAR_START_MANA,
				settledAt: now
			}
		});
		return buildView(tx, season.row, clanId, req.user.id, now);
	}, TRANSACTION);
	return reply.send(view);
}

/** The next level of a line of works, paid from the treasure. One at a time. */
export async function startClanCastleWork(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const { work } = clanCastleWorkSchema.parse(req.body);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		const castle = await requireCastle(tx, season, clanId);
		if (castle.rebuildAt) throw new ExpectedError('clanWar.inRuins');
		if (castle.work) throw new ExpectedError('clanWar.workUnderWay');
		const next = nextClanCastleWork(castle.works, work);
		if (!next) throw new ExpectedError('clanWar.workComplete');
		await pay(tx, clanId, next.cost);
		await saveCastle(tx, { ...castle, work, workReadyAt: new Date(now.getTime() + next.ms) });
		return buildView(tx, season.row, clanId, req.user.id, now);
	}, TRANSACTION);
	return reply.send(view);
}

/** A spell for the castle. Whoever casts it pays for it: a clan's treasure holds no gold. */
export async function castClanSpell(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const clanId = await requireManager(userId);
	const { spell } = clanSpellSchema.parse(req.body);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		await lockUserGameplayTransaction(tx, userId);
		const castle = await requireCastle(tx, season, clanId);
		if (castle.rebuildAt) throw new ExpectedError('clanWar.inRuins');
		const day = clanWarDay(now);
		const blocked = clanSpellBlock(castle, spell, day);
		if (blocked) throw new ExpectedError(`clanWar.spell.${blocked}`);
		await removeMoney(userId, clanSpellGold(spell), tx);
		await saveCastle(tx, {
			...castle,
			...castClanSpellOn(castle, spell, day),
			...(spell === 'reinforcements' ? { reinforcedUntil: new Date(now.getTime() + CLAN_REINFORCEMENTS_MS) } : {})
		});
		return buildView(tx, season.row, clanId, userId, now);
	}, TRANSACTION);
	return reply.send(view);
}

/** Once a day, the recipe's ingredients become mana. */
export async function convertClanWarRecipe(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		const castle = await requireCastle(tx, season, clanId);
		if (castle.rebuildAt) throw new ExpectedError('clanWar.inRuins');
		const day = clanWarDay(now);
		if (castle.recipeDay === day) throw new ExpectedError('clanWar.recipeDone');
		await pay(tx, clanId, clanWarRecipe(day, await countActive(tx, season.row, clanId, now)));
		await saveCastle(tx, { ...castle, recipeDay: day, castleMana: castle.castleMana + CLAN_WAR_RECIPE_MANA });
		return buildView(tx, season.row, clanId, req.user.id, now);
	}, TRANSACTION);
	return reply.send(view);
}

// --- Guards ---------------------------------------------------------------------------------------

/** Frees the guards who are no longer at the castle or in the clan, and returns the others in order. */
async function castleGuards(tx: Tx, castle: ClanWarCastle, season: Pick<ClanWarSeason, 'startAt'>) {
	const present = {
		placeId: castle.placeId,
		user: { ClanMember: { clanId: castle.clanId, ...fightingMember(season) } }
	};
	await tx.clanWarGuard.deleteMany({ where: { castleId: castle.id, dinoz: { NOT: present } } });
	return tx.clanWarGuard.findMany({
		where: { castleId: castle.id },
		orderBy: { position: 'asc' },
		include: { dinoz: { select: { id: true, life: true, state: true } } }
	});
}

export async function addCastleGuard(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const { dinozId } = clanWarDinozSchema.parse(req.body);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		await lockUserGameplayTransaction(tx, userId);
		const clanId = await requireFighter(tx, season, userId);
		const castle = await requireCastle(tx, season, clanId);
		if (castle.rebuildAt) throw new ExpectedError('clanWar.inRuins');
		const dinoz = await tx.dinoz.findFirst({
			where: { id: dinozId, userId },
			select: { life: true, state: true, placeId: true }
		});
		if (!dinoz) throw new ExpectedError('dinozNotFound', { params: { dinozId } });
		if (!isAvailable(dinoz)) throw new ExpectedError('clanWar.dinozBusy');
		if (dinoz.placeId !== castle.placeId) throw new ExpectedError('clanWar.elsewhere');

		const guards = await castleGuards(tx, castle, season.row);
		if (guards.some(guard => guard.dinozId === dinozId)) throw new ExpectedError('clanWar.alreadyGuard');
		await tx.clanWarGuard.create({
			data: { dinozId, castleId: castle.id, position: (guards.at(-1)?.position ?? 0) + 1 }
		});
		await recordTurnout(tx, season.row, clanId, userId, now);
		return buildView(tx, season.row, clanId, userId, now);
	}, TRANSACTION);
	return reply.send(view);
}

/** Any owner may withdraw a guard, even after leaving the clan or buying the Dinoz. */
export async function removeCastleGuard(req: FastifyRequest, reply: FastifyReply) {
	const { dinozId } = clanWarDinozSchema.parse(req.body);
	const { count } = await prisma.clanWarGuard.deleteMany({ where: { dinozId, dinoz: { userId: req.user.id } } });
	if (count === 0) throw new ExpectedError('clanWar.notGuard');
	return reply.send({ success: true });
}

export async function orderCastleGuards(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const { dinozIds } = clanWarGuardOrderSchema.parse(req.body);
	await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, new Date());
		const castle = await requireCastle(tx, season, clanId);
		const guards = await castleGuards(tx, castle, season.row);
		// Guards missing from the list (someone has just added one) keep their order, after the others.
		const rank = (dinozId: number) => (dinozIds.includes(dinozId) ? dinozIds.indexOf(dinozId) : dinozIds.length);
		const ordered = [...guards].sort((a, b) => rank(a.dinozId) - rank(b.dinozId) || a.position - b.position);
		for (const [index, guard] of ordered.entries()) {
			await tx.clanWarGuard.update({ where: { dinozId: guard.dinozId }, data: { position: index + 1 } });
		}
	}, TRANSACTION);
	return reply.send({ success: true });
}

/** A Dinoz defending its clan's castle stays there until it is withdrawn. */
export async function assertNotGuardingCastle(dinozIds: number[], db: Pick<Tx, 'clanWarGuard'> = prisma) {
	const guard = await db.clanWarGuard.findFirst({ where: { dinozId: { in: dinozIds } }, select: { dinozId: true } });
	if (guard) throw new ExpectedError('clanWar.guardCannotTravel');
}

// --- Declaring ------------------------------------------------------------------------------------

const contender = (castle: ClanWarCastle, running: Pick<ClanWar, 'attackerClanId' | 'defenderClanId'>[]) =>
	({
		clanId: castle.clanId,
		castleMana: castle.castleMana,
		savedMana: castle.savedMana,
		standing: castle.rebuildAt === null,
		protectedUntil: castle.protectedUntil,
		declared: running.some(war => war.attackerClanId === castle.clanId),
		received: running.some(war => war.defenderClanId === castle.clanId)
	}) satisfies ClanWarContender;

const atWarTogether = (running: Pick<ClanWar, 'attackerClanId' | 'defenderClanId'>[], a: number, b: number) =>
	running.some(war => [war.attackerClanId, war.defenderClanId].every(clanId => clanId === a || clanId === b));

export async function declareClanWar(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const { clanId: rivalId } = clanWarRivalSchema.parse(req.body);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		const castle = await requireCastle(tx, season, clanId);
		const rival = await requireCastle(tx, season, rivalId);
		const running = await tx.clanWar.findMany({ where: { seasonId: season.row.id, finishedAt: null } });
		const blocked = clanWarDeclarationBlock(contender(castle, running), contender(rival, running), {
			phase: season.phase,
			now,
			atWarTogether: atWarTogether(running, clanId, rivalId)
		});
		if (blocked) throw new ExpectedError(`clanWar.declaration.${blocked}`);

		const cost = clanWarDeclarationCost(rival.castleMana, await countActive(tx, season.row, clanId, now));
		await pay(tx, clanId, cost);
		const end = Math.min(now.getTime() + CLAN_WAR_DURATION_MS, clanWarSeasonDates(season.row.startAt).endAt.getTime());
		await tx.clanWar.create({
			data: {
				seasonId: season.row.id,
				attackerClanId: clanId,
				defenderClanId: rivalId,
				cost: cost as unknown as Prisma.InputJsonValue,
				startAt: now,
				endAt: new Date(end)
			}
		});
		await notifyClan(tx, rivalId, NotificationType.CLAN_WAR_DECLARED, castle.clan.name);
		return buildView(tx, season.row, clanId, req.user.id, now);
	}, TRANSACTION);
	return reply.send(view);
}

// --- Allies ---------------------------------------------------------------------------------------

/** Asks another clan to become an ally or, when it had already asked, says yes: from then on, for good. */
export async function askClanAlliance(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const { clanId: otherId } = clanWarRivalSchema.parse(req.body);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		const castle = await requireCastle(tx, season, clanId);
		const other = await requireCastle(tx, season, otherId);
		const alliances = await alliancesOf(tx, season.row.id);
		const blocked = clanWarAllianceBlock(
			{ clanId, allies: alliesAmong(alliances, clanId) },
			{ clanId: otherId, allies: alliesAmong(alliances, otherId) },
			season.phase === 'truce'
		);
		if (blocked) throw new ExpectedError(`clanWar.alliance.${blocked}`);
		const request = alliances.find(row => row.askingClanId === otherId && row.askedClanId === clanId);
		if (request) {
			await tx.clanWarAlliance.update({ where: { id: request.id }, data: { acceptedAt: now } });
			await dropRequestsOfFullClans(tx, season.row.id, [clanId, otherId]);
			await notifyClan(tx, otherId, NotificationType.CLAN_ALLIANCE_MADE, castle.clan.name);
			await notifyClan(tx, clanId, NotificationType.CLAN_ALLIANCE_MADE, other.clan.name);
		} else if (!alliances.some(row => row.askingClanId === clanId && row.askedClanId === otherId)) {
			await tx.clanWarAlliance.create({
				data: { seasonId: season.row.id, askingClanId: clanId, askedClanId: otherId }
			});
			await notifyClan(tx, otherId, NotificationType.CLAN_ALLIANCE_ASKED, castle.clan.name);
		}
		return buildView(tx, season.row, clanId, req.user.id, now);
	}, TRANSACTION);
	return reply.send(view);
}

/** Takes back a request, or turns down one received. An alliance already made stands until the end. */
export async function dropClanAllianceRequest(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const { clanId: otherId } = clanWarRivalSchema.parse(req.body);
	const now = new Date();
	const view = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		await tx.clanWarAlliance.deleteMany({
			where: {
				seasonId: season.row.id,
				acceptedAt: null,
				OR: [
					{ askingClanId: clanId, askedClanId: otherId },
					{ askingClanId: otherId, askedClanId: clanId }
				]
			}
		});
		return buildView(tx, season.row, clanId, req.user.id, now);
	}, TRANSACTION);
	return reply.send(view);
}

/** Once a day, a player with a Dinoz at an ally's castle gives some life back to its wall. */
export async function repairAllyCastle(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const { dinozId, clanId: allyId } = clanWarAttackSchema.parse(req.body);
	const now = new Date();
	const life = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase !== 'war' && season.phase !== 'final') throw new ExpectedError('clanWar.closed');
		await lockUserGameplayTransaction(tx, userId);
		const clanId = await requireFighter(tx, season, userId);
		if (!alliesAmong(await alliancesOf(tx, season.row.id), clanId).includes(allyId)) {
			throw new ExpectedError('clanWar.notAllied');
		}
		const castle = await requireCastle(tx, season, allyId);
		if (castle.rebuildAt) throw new ExpectedError('clanWar.inRuins');
		const dinoz = await tx.dinoz.findFirst({
			where: { id: dinozId, userId },
			select: { life: true, state: true, placeId: true }
		});
		if (!dinoz) throw new ExpectedError('dinozNotFound', { params: { dinozId } });
		if (!isAvailable(dinoz)) throw new ExpectedError('clanWar.dinozBusy');
		if (dinoz.placeId !== castle.placeId) throw new ExpectedError('clanWar.elsewhere');
		if (castle.life >= castle.maxLife) throw new ExpectedError('clanWar.wallWhole');
		const today = await tx.clanWarTurnout.findUnique({
			where: { seasonId_day_userId: { seasonId: season.row.id, day: clanWarDay(now), userId } }
		});
		if (today?.repairedClanId) throw new ExpectedError('clanWar.repairDone');
		if ((await repairedToday(tx, season.row.id, clanId, allyId, now)) >= CLAN_WAR_ALLY_REPAIR_MAX) {
			throw new ExpectedError('clanWar.repairsFull');
		}
		const mended = Math.min(castle.maxLife, castle.life + CLAN_WAR_ALLY_REPAIR);
		await saveCastle(tx, { ...castle, life: mended });
		await recordTurnout(tx, season.row, clanId, userId, now, allyId);
		return mended - castle.life;
	}, TRANSACTION);
	return reply.send({ life });
}

// --- Assaults -------------------------------------------------------------------------------------

/** Attackers still on the field once the fight is over: neither fallen nor gone. */
function standingAttackers(steps: FightStep[], survivors: number[]): number[] {
	const gone = new Set<number>();
	for (const step of steps) {
		if (step.action === 'leave') gone.add(step.fighter.id);
		if (step.action === 'arrive') gone.delete(step.fid);
	}
	return survivors.filter(id => !gone.has(id));
}

/** What a Dinoz uses in an assault is spent, as in any other fight; its amulets are not. */
async function spendItems(tx: Tx, dinozId: number, itemsUsed: Item[]) {
	for (const item of itemsUsed) {
		const lasting = item === Item.GOLDEN_NAPODINO || item === Item.BAMBOO_FRIEND;
		if (itemList[item].itemType === ItemType.CLASSIC && !lasting) await removeItemFromDinoz(dinozId, item, tx);
		if (item === Item.SCALE) await dischargeDinozScale(dinozId, tx);
	}
}

/** The leader's group assaults the castle of a clan it is at war with. */
export async function attackClanCastle(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const { dinozId, clanId: rivalId } = clanWarAttackSchema.parse(req.body);
	const now = new Date();

	const archiveId = await prisma.$transaction(async tx => {
		const season = await lockSeason(tx, now);
		const clanId = await requireFighter(tx, season, userId);
		// The fight spends the equipment of the guards too: take every account, in one order.
		const owners = await tx.clanWarGuard.findMany({
			where: { castle: { seasonId: season.row.id, clanId: rivalId } },
			select: { dinoz: { select: { userId: true } } }
		});
		const accounts = new Set([userId, ...owners.flatMap(({ dinoz }) => dinoz.userId ?? [])]);
		for (const account of [...accounts].sort()) await lockUserGameplayTransaction(tx, account);
		const war = await tx.clanWar.findFirst({
			where: {
				seasonId: season.row.id,
				finishedAt: null,
				OR: [
					{ attackerClanId: clanId, defenderClanId: rivalId },
					{ attackerClanId: rivalId, defenderClanId: clanId }
				]
			}
		});
		if (!war) throw new ExpectedError('clanWar.notAtWar');
		// Read apart, and not with the war: dates nested in another row lose their time zone when the
		// database does not run in UTC.
		const fighters = await tx.clanWarDinoz.findMany({ where: { warId: war.id } });
		const side = sideOf(war, clanId);
		const castle = await requireCastle(tx, season, clanId);
		const rival = await requireCastle(tx, season, rivalId);

		const leader = await tx.dinoz.findFirst({
			where: { id: dinozId, userId },
			include: { ...FIGHTER, followers: { orderBy: { id: 'asc' }, include: FIGHTER } }
		});
		if (!leader) throw new ExpectedError('dinozNotFound', { params: { dinozId } });
		if (leader.leaderId) throw new ExpectedError('notLeader', { params: { dinozId } });
		if (leader.placeId !== rival.placeId) throw new ExpectedError('clanWar.castleNotHere');
		const group = [leader, ...leader.followers];
		if (!group.every(isAvailable)) throw new ExpectedError('clanWar.dinozBusy');
		const guarding = await tx.clanWarGuard.count({ where: { dinozId: { in: group.map(dinoz => dinoz.id) } } });
		if (guarding > 0) throw new ExpectedError('clanWar.guardCannotAttack');

		const enlisted = new Map(fighters.map(row => [row.dinozId, row]));
		/** Why a Dinoz cannot fight for a side of this war now, or null when it can. */
		const unfit = (id: number, army: ClanWarSide): 'fallen' | 'otherSide' | null => {
			const row = enlisted.get(id);
			if (!row) return null;
			if (row.side !== army) return 'otherSide';
			return isClanWarDinozOut(row, now) ? 'fallen' : null;
		};
		// It rests after an assault of any war: its clan may be fighting two at once.
		const resting = await tx.clanWarDinoz.findMany({
			where: { dinozId: { in: group.map(dinoz => dinoz.id) }, restsUntil: { gt: now } },
			select: { dinozId: true, restsUntil: true }
		});
		for (const { id, name } of group) {
			const reason = unfit(id, side);
			if (reason) throw new ExpectedError(`clanWar.${reason}`, { params: { name } });
			const rest = resting.find(row => row.dinozId === id)?.restsUntil;
			if (rest) {
				const minutes = Math.ceil((rest.getTime() - now.getTime()) / 60_000);
				throw new ExpectedError('clanWar.resting', { params: { name, minutes } });
			}
		}

		const guards = await castleGuards(tx, rival, season.row);
		const ready = guards.filter(({ dinoz }) => isAvailable(dinoz) && !unfit(dinoz.id, otherClanWarSide(side)));
		const spells = clanSpellsInAssault(rival.spells, {
			attackers: group.length,
			spare: ready.length - pickClanWarDefenders(ready, group.length).length
		});
		const chosen = pickClanWarDefenders(ready, group.length, clanSpellDefenders(spells)).map(guard => guard.dinozId);
		const garrison = await tx.dinoz.findMany({ where: { id: { in: chosen } }, include: FIGHTER });
		const defenders = chosen.flatMap(id => garrison.filter(dinoz => dinoz.id === id));
		const [armor, swamp, builder, cage] = (['armor', 'swamp', 'builder', 'cage'] as const).map(work =>
			clanCastleWorkLevel(rival.works, work)
		);

		// Nobody to be a hero, or the Venerable is already there to help: the morale waits.
		const heroic =
			rival.morale >= CLAN_MORALE_MAX && !spells.includes('abomination') && (defenders.length > 0 || cage > 0)
				? pickClanHeroicAction(Math.random)
				: null;
		const mended = heroic === 'repairs' ? Math.min(CLAN_HEROIC_REPAIRS, rival.maxLife - rival.life) : 0;

		const fight = calculateFightBetweenPlayers(
			CLAN_WAR_RULES,
			group,
			leader.user.cooker,
			defenders,
			defenders[0]?.user.cooker ?? false,
			rival.placeId,
			undefined,
			undefined,
			{
				heroic,
				spells,
				monsters: CAGE_MONSTERS.slice(0, cage)
					.slice(-1)
					.map(monster => monsterList[monster])
			}
		);
		const won = fight.outcome === FightOutcome.AttackerWin;
		const spent = [...(fight.spentSpells ?? []), ...spells.filter(spell => spell === 'mercenaries')];
		const survived = (id: number) => {
			const fighter = [...fight.attackers, ...fight.defenders].find(result => result.dinozId === id);
			const dinoz = [...group, ...defenders].find(candidate => candidate.id === id);
			return Boolean(fighter && dinoz && dinoz.life > fighter.hpLost);
		};

		// The survivors strike the wall one after the other until it falls.
		const strikers = won ? standingAttackers(fight.steps, group.map(dinoz => dinoz.id).filter(survived)) : [];
		const strikes = strikers.flatMap(id => {
			const items = group.find(dinoz => dinoz.id === id)!.items;
			const ram = items.some(item => item.itemId === itemList[Item.BATTERING_RAM].itemId);
			return ram ? [id, id] : [id];
		});
		const standing = rival.life + mended;
		let life = standing;
		const wall: FightStep[] = [];
		for (const fid of strikes) {
			if (life <= 0) break;
			const damage = Math.min(CLAN_WAR_WALL_DAMAGE - clanCastleArmor(armor), life);
			life -= damage;
			wall.push({ action: 'attackCastle', fid, damage });
		}
		const damage = standing - life;
		const fell = life <= 0;
		const opening = fight.steps.findIndex(step => step.action === 'prepare');
		const steps: FightStep[] = [
			...fight.steps.slice(0, opening),
			{
				action: 'castle',
				life: standing,
				maxLife: rival.maxLife,
				armor,
				ground: swamp,
				repair: heroic === 'repairs' ? 3 : builder,
				cage: cage > 0,
				color: clanCastleColor(rival.spells)
			},
			...fight.steps.slice(opening),
			...wall
		];

		// Survivors keep the life they came with. Those that fall are out until this war ends.
		for (const [dinozList, fighting] of [
			[group, side],
			[defenders, otherClanWarSide(side)]
		] as const) {
			for (const dinoz of dinozList) {
				const attacking = fighting === side;
				const sentAway = attacking && heroic === 'farewell';
				const fallen = sentAway || !survived(dinoz.id);
				const data = {
					...(attacking
						? { restsUntil: new Date(now.getTime() + CLAN_WAR_REST_MS + clanCastleSwampDelay(swamp)) }
						: {}),
					fallen,
					recoversAt: sentAway ? new Date(now.getTime() + CLAN_FAREWELL_MS) : null
				};
				const count = attacking ? { attacks: 1 } : { defences: 1 };
				await tx.clanWarDinoz.upsert({
					where: { warId_dinozId: { warId: war.id, dinozId: dinoz.id } },
					create: { warId: war.id, dinozId: dinoz.id, userId: dinoz.userId, side: fighting, ...data, ...count },
					update: { ...data, ...(attacking ? { attacks: { increment: 1 } } : { defences: { increment: 1 } }) }
				});
			}
		}
		for (const { dinozId, itemsUsed } of [...fight.attackers, ...fight.defenders]) {
			await spendItems(tx, dinozId, itemsUsed);
		}
		await recordTurnout(tx, season.row, clanId, userId, now);
		await incrementUserStat(StatTracking.GDC_ATK, userId, 1, tx);
		for (const defender of new Set(defenders.map(dinoz => dinoz.userId))) {
			await incrementUserStat(StatTracking.GDC_DEF, defender, 1, tx);
		}

		const earlierVictories = await tx.clanWar.count({
			where: {
				seasonId: season.row.id,
				OR: [
					{ attackerClanId: clanId, defenderClanId: rivalId, result: 'attacker' },
					{ attackerClanId: rivalId, defenderClanId: clanId, result: 'defender' }
				]
			}
		});
		const loot = clanWarLoot({
			castleMana: rival.castleMana,
			damage,
			maxLife: rival.maxLife,
			fell,
			ownMana: clanWarTotalMana(castle),
			rivalMana: clanWarTotalMana(rival),
			earlierVictories
		});
		await saveCastle(tx, { ...castle, castleMana: castle.castleMana + loot.won });
		await saveCastle(tx, {
			...rival,
			life,
			morale: clanMoraleAfter(rival.morale, { damage, heroic: heroic !== null }, clanMoraleGain(rival.spells)),
			spells: clanSpellsLeft(rival.spells, spent),
			castleMana: rival.castleMana - loot.lost,
			...(fell
				? { ...BARE_CLAN_CASTLE, rebuildAt: new Date(now.getTime() + CLAN_CASTLE_REBUILD_MS), protectedUntil: null }
				: {})
		});

		const archive = await tx.fightArchive.create({
			data: {
				fighters: JSON.stringify(
					fight.fighters.map(f => ({
						id: f.id,
						type: f.type,
						name: f.name,
						display: f.display,
						attacker: f.attacker,
						maxHp: f.maxHp,
						startingHp: f.startingHp,
						energy: f.energy,
						maxEnergy: f.maxEnergy,
						energyRecovery: f.energyRecovery,
						dark: f.dark,
						size: f.size,
						entrance: f.entrance
					}))
				),
				steps: JSON.stringify(steps),
				seed: fight.seed,
				result: won,
				user: { connect: { id: userId } },
				leftUser: { connect: { id: userId } },
				...(defenders[0] ? { rightUser: { connect: { id: defenders[0].userId } } } : {}),
				metadata: JSON.stringify({ placeId: rival.placeId, clanWarId: war.id })
			}
		});
		await tx.clanWarAssault.create({
			data: {
				warId: war.id,
				side,
				archiveId: archive.id,
				won,
				leader: leader.name,
				attackers: group.length,
				defenders: defenders.length,
				damage,
				mana: loot.won,
				heroic
			}
		});

		if (fell) {
			await recordGuardOwners(tx, season.row, [rivalId], clanWarDay(now));
			await tx.clanWarGuard.deleteMany({ where: { castleId: rival.id } });
			await finishWar(tx, war.id, side, now);
			const others = await tx.clanWar.findMany({
				where: { seasonId: season.row.id, finishedAt: null, ...involving(rivalId) },
				select: { id: true, attackerClanId: true, defenderClanId: true, cost: true }
			});
			for (const other of others) await cancelWar(tx, other, now);
			// Every clan these wars involved, but the one whose castle has just fallen.
			const standing = [war, ...others].map(ended => rivalOf(ended, rivalId));
			await repairCastles(tx, season.row, standing, now);
			await notifyClan(tx, rivalId, NotificationType.CLAN_CASTLE_FALLEN, castle.clan.name);
		}
		return archive.id;
	}, TRANSACTION);
	return reply.send({ fightArchiveId: archiveId });
}

// --- Dinoz actions --------------------------------------------------------------------------------

export interface ClanWarDinozActions {
	guarding: boolean;
	canGuard: boolean;
	/** Clans whose castle stands here and may be assaulted. */
	targets: { clanId: number; name: string }[];
	/** Allies whose wall stands here and may be mended. */
	repairs: { clanId: number; name: string }[];
}

type CastleVisitor = { id: number; placeId: number; leaderId: number | null; life: number; state: DinozState | null };

/** What the clan of a player knows of the war now; null when the player has no part in it. */
async function readWarOfPlayer(userId: string, now: Date) {
	const season = await latestSeason(prisma);
	const member = await prisma.clanMember.findUnique({ where: { userId }, select: { clanId: true, dateJoin: true } });
	if (!season || !member) return null;
	const dates = clanWarSeasonDates(season.startAt);
	if (now < season.startAt || now >= dates.endAt || member.dateJoin >= dates.truceEndAt) return null;
	const castles = await prisma.clanWarCastle.findMany({
		where: { seasonId: season.id, rebuildAt: null },
		include: { clan: { select: { name: true } } }
	});
	const wars = await prisma.clanWar.findMany({
		where: { seasonId: season.id, finishedAt: null, endAt: { gt: now }, ...involving(member.clanId) }
	});
	return { season, clanId: member.clanId, castles, wars };
}

/** The castles of the allies this player may still mend today. */
async function repairableCastles(
	{ season, clanId, castles }: NonNullable<Awaited<ReturnType<typeof readWarOfPlayer>>>,
	userId: string,
	now: Date
): Promise<number[]> {
	const allies = alliesAmong(await alliancesOf(prisma, season.id), clanId);
	const damaged = castles
		.filter(castle => allies.includes(castle.clanId))
		.map(castle => currentCastle(castle, season, now))
		.filter(castle => castle.life < castle.maxLife);
	if (damaged.length === 0) return [];
	const today = await prisma.clanWarTurnout.findUnique({
		where: { seasonId_day_userId: { seasonId: season.id, day: clanWarDay(now), userId } }
	});
	if (today?.repairedClanId) return [];
	const repairable: number[] = [];
	for (const { clanId: allyId } of damaged) {
		if ((await repairedToday(prisma, season.id, clanId, allyId, now)) < CLAN_WAR_ALLY_REPAIR_MAX)
			repairable.push(allyId);
	}
	return repairable;
}

/**
 * Tells what each Dinoz of a player can do about the castles where it stands. What is the same for all of
 * them is read once, for the first that asks. Seeing a rival castle also tells the clan where it is.
 */
export function clanWarDinozActions(
	userId: string,
	isGuard: (dinozId: number) => Promise<boolean>
): (dinoz: CastleVisitor) => Promise<ClanWarDinozActions> {
	const now = new Date();
	let reading: ReturnType<typeof readWarOfPlayer> | undefined;
	let mending: Promise<number[]> | undefined;
	return async dinoz => {
		const nothing = { guarding: false, canGuard: false, targets: [], repairs: [] };
		if (await isGuard(dinoz.id)) return { ...nothing, guarding: true };
		if (!isAvailable(dinoz)) return nothing;
		const known = await (reading ??= readWarOfPlayer(userId, now));
		const here = known?.castles.filter(castle => castle.placeId === dinoz.placeId) ?? [];
		if (!known || here.length === 0) return nothing;

		const { clanId } = known;
		const names = new Map(here.map(castle => [castle.clanId, castle.clan.name]));
		const wars = known.wars.filter(war => names.has(rivalOf(war, clanId)));
		for (const war of wars) {
			const found = sideOf(war, clanId) === 'attacker' ? 'attackerFound' : 'defenderFound';
			if (war[found]) continue;
			await prisma.clanWar.update({ where: { id: war.id }, data: { [found]: true } });
			war[found] = true;
		}
		const repairable = await (mending ??= repairableCastles(known, userId, now));
		const named = (id: number) => ({ clanId: id, name: names.get(id)! });
		return {
			guarding: false,
			canGuard: names.has(clanId),
			targets: dinoz.leaderId ? [] : wars.map(war => named(rivalOf(war, clanId))),
			repairs: repairable.filter(id => names.has(id)).map(named)
		};
	};
}

// --- View -----------------------------------------------------------------------------------------

type Reader = Pick<
	Tx,
	| 'clanWarCastle'
	| 'clanWar'
	| 'clanWarAssault'
	| 'clanWarDinoz'
	| 'clanWarGuard'
	| 'clanWarAlliance'
	| 'clanWarTurnout'
	| 'clanMember'
	| 'clanIngredient'
	| 'dinoz'
>;

async function buildView(
	db: Reader,
	season: ClanWarSeason,
	clanId: number,
	viewerId: string,
	now: Date
): Promise<ClanWarView> {
	const dates = clanWarSeasonDates(season.startAt);
	const phase = clanWarPhase(dates, now);
	const viewer = await db.clanMember.findUnique({
		where: { userId: viewerId },
		select: { clanId: true, dateJoin: true, officer: true, rights: true, clan: { select: { leaderId: true } } }
	});
	const isMember = viewer?.clanId === clanId;
	const canManage =
		isMember &&
		(viewer.clan.leaderId === viewerId || viewer.officer || viewer.rights.includes(ClanMemberRight.CLAN_WAR));

	const rows = await db.clanWarCastle.findMany({
		where: { seasonId: season.id },
		include: { clan: { select: { name: true } } }
	});
	const castles = rows.map(castle => currentCastle(castle, season, now)).sort(byMana);
	const castle = castles.find(row => row.clanId === clanId) ?? null;
	const running = await db.clanWar.findMany({ where: { seasonId: season.id, finishedAt: null, endAt: { gt: now } } });
	const active = isMember ? await countActive(db, season, clanId, now) : 0;
	const alliances = await alliancesOf(db, season.id);
	const allies = alliesAmong(alliances, clanId);

	const wars = await db.clanWar.findMany({
		where: { seasonId: season.id, ...involving(clanId) },
		orderBy: [{ finishedAt: { sort: 'desc', nulls: 'first' } }, { id: 'desc' }],
		take: RECENT_WARS,
		include: {
			attackerClan: { select: { name: true } },
			defenderClan: { select: { name: true } },
			dinoz: { select: { side: true, attacks: true } }
		}
	});
	const allAssaults = await db.clanWarAssault.findMany({
		where: { warId: { in: wars.map(war => war.id) } },
		orderBy: { id: 'desc' }
	});

	return {
		serverTime: now.toISOString(),
		season: {
			startAt: dates.startAt.toISOString(),
			truceEndAt: dates.truceEndAt.toISOString(),
			finalAt: dates.finalAt.toISOString(),
			endAt: dates.endAt.toISOString(),
			phase
		},
		ranking: castles.map((row, index) => ({
			rank: row.finalRank ?? index + 1,
			clanId: row.clanId,
			name: row.clan.name,
			mana: Math.floor(clanWarTotalMana(row)),
			standing: row.rebuildAt === null,
			...(canManage && castle && row.clanId !== clanId
				? {
						declaration: {
							cost: clanWarDeclarationCost(row.castleMana, active),
							blocked: clanWarDeclarationBlock(contender(castle, running), contender(row, running), {
								phase,
								now,
								atWarTogether: atWarTogether(running, clanId, row.clanId)
							})
						},
						...(phase === 'truce' ? { alliance: allianceState(alliances, clanId, row.clanId) } : {})
					}
				: {})
		})),
		castle: castle && {
			life: castle.life,
			maxLife: castle.maxLife,
			color: clanCastleColor(castle.spells),
			// What is left of the total, so that both amounts add up to the ranking's.
			castleMana: Math.floor(clanWarTotalMana(castle)) - Math.floor(castle.savedMana),
			savedMana: Math.floor(castle.savedMana),
			rebuildAt: castle.rebuildAt?.toISOString() ?? null,
			protectedUntil: castle.protectedUntil && castle.protectedUntil > now ? castle.protectedUntil.toISOString() : null,
			placeId: isMember && !castle.rebuildAt ? castle.placeId : null
		},
		allies: castles
			.filter(row => allies.includes(row.clanId))
			.map(row => ({ clanId: row.clanId, name: row.clan.name })),
		wars: wars.map((war): ClanWarSummary => {
			const side = sideOf(war, clanId);
			const warAssaults = allAssaults.filter(assault => assault.warId === war.id);
			const rivalCastle = castles.find(row => row.clanId === rivalOf(war, clanId));
			const summary = (of: ClanWarSide): ClanWarSideSummary => {
				const assaults = warAssaults.filter(assault => assault.side === of);
				const total = (value: (assault: ClanWarAssault) => number) =>
					assaults.reduce((sum, assault) => sum + value(assault), 0);
				return {
					damage: total(assault => assault.damage),
					mana: Math.floor(total(assault => assault.mana)),
					dinoz: war.dinoz.filter(dinoz => dinoz.side === of && dinoz.attacks > 0).length
				};
			};
			const isRunning = running.some(other => other.id === war.id);
			const result = war.result as ClanWarResult | null;
			const found = side === 'attacker' ? war.attackerFound : war.defenderFound;
			return {
				id: war.id,
				rivalId: rivalOf(war, clanId),
				rivalName: side === 'attacker' ? war.defenderClan.name : war.attackerClan.name,
				declared: side === 'attacker',
				endAt: (war.finishedAt ?? war.endAt).toISOString(),
				outcome: isRunning
					? 'running'
					: result === 'attacker' || result === 'defender'
						? result === side
							? 'won'
							: 'lost'
						: (result ?? 'held'),
				own: summary(side),
				rival: summary(otherClanWarSide(side)),
				...(isMember && isRunning && rivalCastle
					? {
							siege: {
								castleLife: rivalCastle.life,
								castleMaxLife: rivalCastle.maxLife,
								placeId: found ? rivalCastle.placeId : null,
								assaults: warAssaults.map(assault => ({
									id: assault.id,
									archiveId: assault.archiveId,
									at: assault.createdAt.toISOString(),
									own: assault.side === side,
									won: assault.won,
									leader: assault.leader,
									attackers: assault.attackers,
									defenders: assault.defenders,
									damage: assault.damage,
									mana: Math.floor(assault.mana),
									heroic: assault.heroic as ClanHeroicAction | null
								}))
							}
						}
					: {})
			};
		}),
		member: isMember
			? await memberView(db, {
					season,
					castle,
					castles,
					alliances: phase === 'truce' ? alliances : alliances.filter(alliance => alliance.acceptedAt),
					clanId,
					viewerId,
					canManage,
					takesPart: viewer.dateJoin < dates.truceEndAt,
					active,
					runningIds: running.map(war => war.id),
					now
				})
			: null
	};
}

/** What a clan may do about becoming an ally of another. */
function allianceState(alliances: ClanWarAlliance[], clanId: number, otherId: number) {
	const blocked = clanWarAllianceBlock(
		{ clanId, allies: alliesAmong(alliances, clanId) },
		{ clanId: otherId, allies: alliesAmong(alliances, otherId) },
		true
	);
	if (blocked) return blocked;
	return alliances.some(row => row.askingClanId === clanId && row.askedClanId === otherId) ? 'asked' : 'open';
}

async function memberView(
	db: Reader,
	context: {
		season: ClanWarSeason;
		castle: ClanWarCastle | null;
		castles: Castle[];
		alliances: ClanWarAlliance[];
		clanId: number;
		viewerId: string;
		canManage: boolean;
		takesPart: boolean;
		active: number;
		runningIds: number[];
		now: Date;
	}
): Promise<ClanWarMemberView> {
	const { season, castle, castles, alliances, clanId, viewerId, canManage, takesPart, active, runningIds, now } =
		context;
	const day = clanWarDay(now);
	const allies = castles.filter(row => alliesAmong(alliances, clanId).includes(row.clanId));
	const turnouts = await turnoutOf(db, season, [clanId, ...allies.map(ally => ally.clanId)], day, now);
	const turnout = turnouts.get(clanId)!;
	const played = turnout.players.has(viewerId);
	const earlierDays = await db.clanWarTurnout.count({
		where: { seasonId: season.id, userId: viewerId, day: { lt: day } }
	});
	const nameOf = (id: number) => castles.find(row => row.clanId === id)?.clan.name ?? '';
	const treasure = await db.clanIngredient.findMany({
		where: { clanId },
		select: { ingredientId: true, quantity: true }
	});
	const guards = castle
		? await db.clanWarGuard.findMany({
				where: {
					castleId: castle.id,
					dinoz: { placeId: castle.placeId, user: { ClanMember: { clanId } } }
				},
				orderBy: { position: 'asc' },
				include: {
					dinoz: {
						select: {
							id: true,
							name: true,
							display: true,
							level: true,
							life: true,
							maxLife: true,
							userId: true,
							user: { select: { name: true } }
						}
					}
				}
			})
		: [];
	const own = await db.dinoz.findMany({
		where: { userId: viewerId },
		orderBy: { id: 'asc' },
		select: { id: true, name: true, display: true, level: true, life: true, state: true, placeId: true }
	});
	const fighters = await db.clanWarDinoz.findMany({
		where: { warId: { in: runningIds }, dinoz: { userId: viewerId } },
		orderBy: [{ warId: 'asc' }, { dinozId: 'asc' }],
		include: { dinoz: { select: { name: true } } }
	});

	const fallenGuards = await db.clanWarDinoz.findMany({
		where: { warId: { in: runningIds }, dinozId: { in: guards.map(({ dinoz }) => dinoz.id) }, fallen: true },
		include: { war: { select: { attackerClanId: true, defenderClanId: true } } }
	});

	const guardBlock = (dinoz: (typeof own)[number]): ClanWarGuardBlock | undefined => {
		if (dinoz.life <= 0) return 'dead';
		if (!isAvailable(dinoz)) return 'busy';
		return dinoz.placeId === castle?.placeId ? undefined : 'elsewhere';
	};
	return {
		takesPart,
		canManage,
		castleCost: clanCastleCost(active),
		turnout: {
			players: turnout.players.size,
			members: Math.max(CLAN_WAR_TURNOUT_MIN_MEMBERS, turnout.active),
			mana: Math.floor(CLAN_WAR_TURNOUT_MANA * turnout.share),
			maxMana: CLAN_WAR_TURNOUT_MANA,
			played,
			days: earlierDays + (played ? 1 : 0),
			prizeDays: CLAN_WAR_PRIZE_DAYS
		},
		allies: await Promise.all(
			allies.map(async ally => ({
				clanId: ally.clanId,
				name: ally.clan.name,
				life: ally.life,
				maxLife: ally.maxLife,
				placeId: ally.rebuildAt ? null : ally.placeId,
				cauldron: Math.floor(clanWarCauldronMana(turnout.share, turnouts.get(ally.clanId)!.share)),
				maxCauldron: CLAN_WAR_CAULDRON_MANA,
				repaired: await repairedToday(db, season.id, clanId, ally.clanId, now),
				maxRepaired: CLAN_WAR_ALLY_REPAIR_MAX
			}))
		),
		allianceRequests: canManage
			? alliances
					.filter(alliance => !alliance.acceptedAt && alliance.askedClanId === clanId)
					.map(alliance => ({ clanId: alliance.askingClanId, name: nameOf(alliance.askingClanId) }))
			: [],
		recipe: { cost: clanWarRecipe(day, active), mana: CLAN_WAR_RECIPE_MANA, done: castle?.recipeDay === day },
		morale: castle?.morale ?? 0,
		moraleGain: clanMoraleGain(castle?.spells ?? []),
		works: castle
			? CLAN_CASTLE_WORKS.map(work => ({
					work,
					level: clanCastleWorkLevel(castle.works, work),
					next: nextClanCastleWork(castle.works, work),
					readyAt: castle.work === work ? (castle.workReadyAt?.toISOString() ?? null) : null
				}))
			: [],
		spells: castle
			? CLAN_SPELLS.map(spell => ({
					spell,
					gold: clanSpellGold(spell),
					lasting: isLastingClanSpell(spell),
					until: spell === 'reinforcements' ? (castle.reinforcedUntil?.toISOString() ?? null) : null,
					held: castle.spells.filter(held => held === spell).length,
					blocked: clanSpellBlock(castle, spell, day)
				}))
			: [],
		treasure: Object.fromEntries(treasure.map(row => [row.ingredientId, row.quantity])),
		guards: guards.map(({ dinoz }) => ({
			dinozId: dinoz.id,
			name: dinoz.name,
			display: dinoz.display,
			level: dinoz.level,
			life: dinoz.life,
			maxLife: dinoz.maxLife,
			userName: dinoz.user.name,
			mine: dinoz.userId === viewerId,
			fallenAgainst: fallenGuards
				.filter(row => row.dinozId === dinoz.id && isClanWarDinozOut(row, now))
				.map(({ war }) => nameOf(rivalOf(war, clanId)))
		})),
		candidates:
			castle && !castle.rebuildAt && takesPart
				? own
						.filter(dinoz => !guards.some(guard => guard.dinozId === dinoz.id))
						.map(dinoz => {
							const blocked = guardBlock(dinoz);
							return {
								dinozId: dinoz.id,
								name: dinoz.name,
								display: dinoz.display,
								level: dinoz.level,
								...(blocked ? { blocked } : {})
							};
						})
				: [],
		fighters: fighters.map(row => {
			const fallen = isClanWarDinozOut(row, now);
			return {
				warId: row.warId,
				dinozId: row.dinozId,
				name: row.dinoz.name,
				fallen,
				recoversAt: fallen ? (row.recoversAt?.toISOString() ?? null) : null,
				restsUntil: !fallen && row.restsUntil && row.restsUntil > now ? row.restsUntil.toISOString() : null
			};
		})
	};
}

/** The war tab of a clan. Null until an edition is announced. */
export async function getClanWar(req: FastifyRequest, reply: FastifyReply) {
	const { clanId } = clanIdParamSchema.parse(req.params);
	const now = new Date();
	reply.header('Cache-Control', 'private, no-store');
	const season = await latestSeason(prisma);
	if (!season) return reply.send({ war: null });
	// A castle due to rise again gets its new place now, the same for everyone who looks.
	const due = await prisma.clanWarCastle.count({ where: { seasonId: season.id, rebuildAt: { lte: now } } });
	if (due > 0) await prisma.$transaction(tx => lockSeason(tx, now), TRANSACTION);
	return reply.send({ war: await buildView(prisma, season, clanId, req.user.id, now) });
}

// --- Scheduled ------------------------------------------------------------------------------------

/** Every minute: applies what fell due and, when its time comes, announces the next edition of the calendar. */
export async function advanceClanWar(now = new Date()) {
	const latest = await latestSeason(prisma);
	if (latest && !latest.finishedAt) {
		await prisma.$transaction(tx => lockSeason(tx, now), TRANSACTION);
		return;
	}
	const { startAt } = currentOrNextClanWarSeason(now);
	const wait = startAt.getTime() - now.getTime();
	// A season already begun is not opened halfway through: it waits for the next one.
	if (wait > 0 && wait <= CLAN_WAR_ANNOUNCE_MS)
		await prisma.clanWarSeason.createMany({ data: { startAt }, skipDuplicates: true });
}

/** Admin: announces an edition outside the calendar, such as the first one. */
export async function createClanWarSeason(req: FastifyRequest, reply: FastifyReply) {
	const { startAt } = createClanWarSeasonSchema.parse(req.body);
	const now = new Date();
	const season = await prisma.$transaction(async tx => {
		const latest = await latestSeason(tx);
		if (latest && !latest.finishedAt) {
			if (latest.startAt <= now) throw new ExpectedError('clanWar.seasonRunning');
			return tx.clanWarSeason.update({ where: { id: latest.id }, data: { startAt } });
		}
		return tx.clanWarSeason.create({ data: { startAt } });
	}, TRANSACTION);
	return reply.send({ id: season.id, startAt: season.startAt });
}
