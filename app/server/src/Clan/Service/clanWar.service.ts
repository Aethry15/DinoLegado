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
	CLAN_CASTLE_HASTE_MS,
	CLAN_CASTLE_LIFE,
	CLAN_CASTLE_REBUILD_MS,
	CLAN_WAR_ANNOUNCE_MS,
	CLAN_WAR_DURATION_MS,
	CLAN_WAR_GRUDGE_MS,
	CLAN_WAR_NOTICE_MS,
	CLAN_WAR_OFFERING_HONOR,
	CLAN_WAR_REST_MS,
	CLAN_WAR_START_MANA,
	CLAN_WAR_WALL_DAMAGE,
	clanCastleCost,
	clanCastleHasteCost,
	clanWarBricksMana,
	type ClanWarContender,
	type ClanWarCost,
	clanWarDay,
	clanWarDeclarationBlock,
	clanWarDeclarationCost,
	clanWarHonor,
	clanWarHonorAfter,
	clanWarLoot,
	clanWarOffering,
	type ClanWarPhase,
	clanWarPhase,
	type ClanWarResult,
	clanWarSeasonDates,
	type ClanWarSide,
	clanWarTollTonight,
	currentOrNextClanWarSeason,
	isClanWarDinozOut,
	otherClanWarSide,
	pickClanCastlePlace,
	pickClanWarDefenders,
	repairedClanCastleLife,
	settleClanCastle
} from '@dinorpg/core/models/clan/clanWar.js';
import { CLAN_WAR_PRIZE_DAYS } from '@dinorpg/core/models/clan/clanWarPrize.js';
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
import type { ClanWar, ClanWarAssault, ClanWarCastle, ClanWarSeason, Prisma } from '../../../../prisma/index.js';
import { calculateFightBetweenPlayers } from '../../Fight/Service/fight.service.js';
import { dischargeDinozScale } from '../../Inventory/Controller/dischargeDinozScale.controller.js';
import { removeItemFromDinoz } from '../../Inventory/Controller/removeItemFromDinoz.controller.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { prisma } from '../../prisma.js';
import { incrementUserStat } from '../../Stats/stats.service.js';
import { removeMoney } from '../../User/Controller/money.controller.js';
import { createSlots } from '../../utils/database/connectionSlots.js';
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
	clanWarStartNewsIsOut,
	publishClanWarEndNews,
	publishClanWarStartNews,
	publishClanWarTeaserNews
} from './clanWarNews.service.js';
import {
	awardClanWarPrizes,
	countActive,
	daysTakenPart,
	fightingMember,
	recordEndedDays,
	recordGuardOwners,
	recordTurnout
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

const warTurn = createSlots(1);

/**
 * Every change of the event, one at a time. They all start by locking the season, so many at once would only wait
 * there for each other, taking up the transactions the rest of the game needs.
 */
const changeWar = <T>(change: (tx: Tx) => Promise<T>): Promise<T> =>
	warTurn(() => prisma.$transaction(change, { maxWait: 5_000, timeout: 30_000 }));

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
			settledAt: castle.settledAt,
			honor: castle.honor,
			ruinedAt: castle.ruinedAt,
			rebuildAt: castle.rebuildAt,
			protectedUntil: castle.protectedUntil,
			offeringDay: castle.offeringDay,
			missedOfferings: castle.missedOfferings,
			finalRank: castle.finalRank
		}
	});

const finishWar = (tx: Tx, warId: number, result: ClanWarResult, finishedAt: Date) =>
	tx.clanWar.update({ where: { id: warId }, data: { result, finishedAt } });

/** A war cut short because others brought a castle down costs nothing: whoever declared it gets all back. */
async function cancelWar(tx: Tx, season: LockedSeason, war: ClanWar) {
	await finishWar(tx, war.id, 'cancelled', season.now);
	const clanId = war.attackerClanId;
	const castle = await requireCastle(tx, season, clanId);
	await saveCastle(tx, { ...castle, honor: clanWarHonorAfter(castle.honor, war.honorCost) });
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
 * Locks the season and applies what fell due: castles rebuilt, who took part in the days that ended and wars whose
 * time ran out. Every change of the event starts here.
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

	const settledDay = await recordEndedDays(tx, row, now);
	if (settledDay !== null) row = await tx.clanWarSeason.update({ where: { id: row.id }, data: { settledDay } });

	const over = await tx.clanWar.findMany({ where: { seasonId: row.id, finishedAt: null, endAt: { lte: now } } });
	for (const war of over) await finishWar(tx, war.id, 'held', war.endAt);
	await repairCastles(
		tx,
		row,
		over.flatMap(war => [war.attackerClanId, war.defenderClanId]),
		now
	);
	return { row, phase, now };
}

/** The war is over: the final ranking, its prizes and its news. */
async function closeSeason(tx: Tx, { row, now }: LockedSeason) {
	const ranked = await rankedCastles(tx, row, now);
	for (const [index, castle] of ranked.entries()) await saveCastle(tx, { ...castle, finalRank: index + 1 });
	await tx.clanWarGuard.deleteMany({ where: { castle: { seasonId: row.id } } });
	await awardClanWarPrizes(tx, row, new Map(ranked.map((castle, index) => [castle.clanId, index + 1])));
	const { endAt } = clanWarSeasonDates(row.startAt);
	const totals = ranked.map(({ clanId, castleMana }) => ({ clanId, mana: Math.floor(castleMana) }));
	await publishClanWarEndNews(tx, row.id, totals, endAt);
	await tx.clanWarSeason.update({ where: { id: row.id }, data: { finishedAt: endAt } });
}

/** Every castle of a season as it is at `now`, by their mana; between equals, the one built earlier goes first. */
async function rankedCastles(db: Pick<Tx, 'clanWarCastle'>, season: ClanWarSeason, now: Date): Promise<Castle[]> {
	const castles = await db.clanWarCastle.findMany({
		where: { seasonId: season.id },
		include: { clan: { select: { name: true } } }
	});
	return castles
		.map(castle => currentCastle(castle, season, now))
		.sort((a, b) => b.castleMana - a.castleMana || a.id - b.id);
}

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

/** Pays for the clan's castle: the first one stands at once, and one in ruins starts to be rebuilt. */
export async function buildClanCastle(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const now = new Date();
	const view = await changeWar(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		const castle = await castleOf(tx, season, clanId);
		if (castle?.rebuildAt) throw new ExpectedError('clanWar.rebuilding');
		if (castle && !castle.ruinedAt) throw new ExpectedError('clanWar.alreadyBuilt');
		await pay(tx, clanId, clanCastleCost(await countActive(tx, season.row, clanId, now)));
		if (castle) {
			await saveCastle(tx, { ...castle, rebuildAt: new Date(now.getTime() + CLAN_CASTLE_REBUILD_MS) });
		} else {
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
		}
		return buildView(tx, season.row, clanId, req.user.id, now);
	});
	return reply.send(view);
}

/** Ingredients for the goblins who rebuild a fallen castle: each time, an hour less to wait. */
export async function hastenClanCastle(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const now = new Date();
	const view = await changeWar(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		const castle = await requireCastle(tx, season, clanId);
		if (!castle.rebuildAt) throw new ExpectedError('clanWar.notRebuilding');
		await pay(tx, clanId, clanCastleHasteCost(await countActive(tx, season.row, clanId, now)));
		const rebuildAt = new Date(castle.rebuildAt.getTime() - CLAN_CASTLE_HASTE_MS);
		await saveCastle(tx, currentCastle({ ...castle, rebuildAt }, season.row, now));
		return buildView(tx, season.row, clanId, req.user.id, now);
	});
	return reply.send(view);
}

/** The next level of a line of works, paid from the treasure. One at a time. */
export async function startClanCastleWork(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const { work } = clanCastleWorkSchema.parse(req.body);
	const now = new Date();
	const view = await changeWar(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		const castle = await requireCastle(tx, season, clanId);
		if (castle.ruinedAt) throw new ExpectedError('clanWar.inRuins');
		if (castle.work) throw new ExpectedError('clanWar.workUnderWay');
		const next = nextClanCastleWork(castle.works, work);
		if (!next) throw new ExpectedError('clanWar.workComplete');
		await pay(tx, clanId, next.cost);
		await saveCastle(tx, { ...castle, work, workReadyAt: new Date(now.getTime() + next.ms) });
		return buildView(tx, season.row, clanId, req.user.id, now);
	});
	return reply.send(view);
}

/** A spell for the castle. Whoever casts it pays for it: a clan's treasure holds no gold. */
export async function castClanSpell(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const clanId = await requireManager(userId);
	const { spell } = clanSpellSchema.parse(req.body);
	const now = new Date();
	const view = await changeWar(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		await lockUserGameplayTransaction(tx, userId);
		const castle = await requireCastle(tx, season, clanId);
		if (castle.ruinedAt) throw new ExpectedError('clanWar.inRuins');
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
	});
	return reply.send(view);
}

/** Once a day, a clan may bring the King what he asks for. */
export async function bringClanWarOffering(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const now = new Date();
	const view = await changeWar(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'scheduled' || season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		const castle = await requireCastle(tx, season, clanId);
		if (castle.ruinedAt) throw new ExpectedError('clanWar.inRuins');
		const day = clanWarDay(now);
		if (castle.offeringDay === day) throw new ExpectedError('clanWar.offeringDone');
		await pay(tx, clanId, clanWarOffering(day, await countActive(tx, season.row, clanId, now)));
		const honor = clanWarHonorAfter(castle.honor, CLAN_WAR_OFFERING_HONOR);
		await saveCastle(tx, { ...castle, offeringDay: day, honor });
		return buildView(tx, season.row, clanId, req.user.id, now);
	});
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
	const view = await changeWar(async tx => {
		const season = await lockSeason(tx, now);
		if (season.phase === 'finished') throw new ExpectedError('clanWar.closed');
		await lockUserGameplayTransaction(tx, userId);
		const clanId = await requireFighter(tx, season, userId);
		const castle = await requireCastle(tx, season, clanId);
		if (castle.ruinedAt) throw new ExpectedError('clanWar.inRuins');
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
	});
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
	await changeWar(async tx => {
		const season = await lockSeason(tx, new Date());
		const castle = await requireCastle(tx, season, clanId);
		const guards = await castleGuards(tx, castle, season.row);
		// Guards missing from the list (someone has just added one) keep their order, after the others.
		const rank = (dinozId: number) => (dinozIds.includes(dinozId) ? dinozIds.indexOf(dinozId) : dinozIds.length);
		const ordered = [...guards].sort((a, b) => rank(a.dinozId) - rank(b.dinozId) || a.position - b.position);
		for (const [index, guard] of ordered.entries()) {
			await tx.clanWarGuard.update({ where: { dinozId: guard.dinozId }, data: { position: index + 1 } });
		}
	});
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
		honor: castle.honor,
		standing: castle.ruinedAt === null,
		protectedUntil: castle.protectedUntil,
		declared: running.some(war => war.attackerClanId === castle.clanId),
		besiegers: running.filter(war => war.defenderClanId === castle.clanId).length
	}) satisfies ClanWarContender;

const atWarTogether = (running: Pick<ClanWar, 'attackerClanId' | 'defenderClanId'>[], a: number, b: number) =>
	running.some(war => [war.attackerClanId, war.defenderClanId].every(clanId => clanId === a || clanId === b));

/**
 * The wars a clan has declared of late: how many today, and on which clans it would be going again. Those a third
 * clan cut short do not count.
 */
async function declaredLately(db: Pick<Tx, 'clanWar'>, season: ClanWarSeason, clanId: number, now: Date) {
	const since = new Date(now.getTime() - CLAN_WAR_GRUDGE_MS);
	const wars = await db.clanWar.findMany({
		where: {
			seasonId: season.id,
			attackerClanId: clanId,
			OR: [{ finishedAt: null }, { finishedAt: { gt: since }, result: { not: 'cancelled' } }]
		},
		select: { defenderClanId: true, startAt: true }
	});
	return {
		today: wars.filter(war => clanWarDay(war.startAt) === clanWarDay(now)).length,
		rivals: new Set(wars.map(war => war.defenderClanId))
	};
}

export async function declareClanWar(req: FastifyRequest, reply: FastifyReply) {
	const clanId = await requireManager(req.user.id);
	const { clanId: rivalId } = clanWarRivalSchema.parse(req.body);
	const now = new Date();
	const view = await changeWar(async tx => {
		const season = await lockSeason(tx, now);
		const castles = await rankedCastles(tx, season.row, now);
		const [place, rivalPlace] = [clanId, rivalId].map(id => castles.findIndex(castle => castle.clanId === id));
		const [castle, rival] = [castles[place], castles[rivalPlace]];
		if (!castle || !rival) throw new ExpectedError('clanWar.noCastle');
		const running = await tx.clanWar.findMany({ where: { seasonId: season.row.id, finishedAt: null } });
		const lately = await declaredLately(tx, season.row, clanId, now);
		const target = contender(rival, running);
		const blocked = clanWarDeclarationBlock(contender(castle, running), target, {
			phase: season.phase,
			now,
			atWarTogether: atWarTogether(running, clanId, rivalId),
			declaredToday: lately.today
		});
		if (blocked) throw new ExpectedError(`clanWar.declaration.${blocked}`);

		const cost = clanWarDeclarationCost(castle.castleMana, await countActive(tx, season.row, clanId, now));
		await pay(tx, clanId, cost);
		const honor = clanWarHonor(place, rivalPlace, {
			again: lately.rivals.has(rivalId),
			besieged: target.besiegers > 0
		});
		await saveCastle(tx, { ...castle, honor: clanWarHonorAfter(castle.honor, -honor.cost) });
		const end = Math.min(now.getTime() + CLAN_WAR_DURATION_MS, clanWarSeasonDates(season.row.startAt).endAt.getTime());
		await tx.clanWar.create({
			data: {
				seasonId: season.row.id,
				attackerClanId: clanId,
				defenderClanId: rivalId,
				cost: cost as unknown as Prisma.InputJsonValue,
				honorCost: honor.cost,
				honorPrize: honor.prize,
				startAt: now,
				endAt: new Date(end)
			}
		});
		await notifyClan(tx, rivalId, NotificationType.CLAN_WAR_DECLARED, castle.clan.name);
		return buildView(tx, season.row, clanId, req.user.id, now);
	});
	return reply.send(view);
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

const minutesUntil = (date: Date, now: Date) => Math.ceil((date.getTime() - now.getTime()) / 60_000);

/** When the first assault of a war may be made. */
const openingOf = (war: Pick<ClanWar, 'startAt'>) => new Date(war.startAt.getTime() + CLAN_WAR_NOTICE_MS);

/** The leader's group assaults the castle of a clan it is at war with. */
export async function attackClanCastle(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const { dinozId, clanId: rivalId } = clanWarAttackSchema.parse(req.body);
	const now = new Date();

	const archiveId = await changeWar(async tx => {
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
		if (openingOf(war) > now) {
			throw new ExpectedError('clanWar.tooSoon', { params: { minutes: minutesUntil(openingOf(war), now) } });
		}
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
		// It rests after an assault of any war: its clan may be fighting several at once.
		const resting = await tx.clanWarDinoz.findMany({
			where: { dinozId: { in: group.map(dinoz => dinoz.id) }, restsUntil: { gt: now } },
			select: { dinozId: true, restsUntil: true }
		});
		for (const { id, name } of group) {
			const reason = unfit(id, side);
			if (reason) throw new ExpectedError(`clanWar.${reason}`, { params: { name } });
			const rest = resting.find(row => row.dinozId === id)?.restsUntil;
			if (rest) throw new ExpectedError('clanWar.resting', { params: { name, minutes: minutesUntil(rest, now) } });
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

		await saveCastle(tx, {
			...rival,
			life,
			morale: clanMoraleAfter(rival.morale, { damage, heroic: heroic !== null }, clanMoraleGain(rival.spells)),
			spells: clanSpellsLeft(rival.spells, spent)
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
				userId,
				attackers: group.length,
				defenders: defenders.length,
				damage,
				mana: clanWarBricksMana(rival, damage),
				heroic
			}
		});

		if (fell) await bringDownCastle(tx, season, { war, rivalId });
		return archive.id;
	});
	return reply.send({ fightArchiveId: archiveId });
}

/**
 * A castle falls: every clan that had damaged it wins its war with it and gets its share of what is taken. The wars
 * with those that had not are cut short.
 */
async function bringDownCastle(tx: Tx, season: LockedSeason, { war, rivalId }: { war: ClanWar; rivalId: number }) {
	const { row, now } = season;
	const fallen = await requireCastle(tx, season, rivalId);
	const others = await tx.clanWar.findMany({
		where: { seasonId: row.id, finishedAt: null, id: { not: war.id }, ...involving(rivalId) }
	});
	const wars = [war, ...others];
	const raids = await tx.clanWarAssault.groupBy({
		by: ['warId', 'side'],
		where: { warId: { in: wars.map(({ id }) => id) } },
		_sum: { damage: true, mana: true }
	});
	const sieges = wars.map(siege => {
		const side = otherClanWarSide(sideOf(siege, rivalId));
		const raid = raids.find(({ warId, side: raider }) => warId === siege.id && raider === side)?._sum;
		return { siege, side, clanId: rivalOf(siege, rivalId), damage: raid?.damage ?? 0, mana: raid?.mana ?? 0 };
	});
	const loot = clanWarLoot(fallen.castleMana, sieges);
	for (const [index, { siege, side, clanId, damage }] of sieges.entries()) {
		const won = loot.won[index];
		await tx.clanWar.update({
			where: { id: siege.id },
			data: side === 'attacker' ? { attackerLoot: won } : { defenderLoot: won }
		});
		const castle = await requireCastle(tx, season, clanId);
		const prize = damage > 0 && side === 'attacker' ? siege.honorPrize : 0;
		await saveCastle(tx, {
			...castle,
			castleMana: castle.castleMana + won,
			honor: clanWarHonorAfter(castle.honor, prize)
		});
	}

	await recordGuardOwners(tx, row, clanWarDay(now), rivalId);
	await tx.clanWarGuard.deleteMany({ where: { castleId: fallen.id } });
	await saveCastle(tx, {
		...fallen,
		...BARE_CLAN_CASTLE,
		life: 0,
		castleMana: fallen.castleMana - loot.lost,
		ruinedAt: now,
		protectedUntil: null
	});
	for (const { siege, side, damage } of sieges) {
		if (damage > 0) await finishWar(tx, siege.id, side, now);
		else await cancelWar(tx, season, siege);
	}
	await repairCastles(
		tx,
		row,
		sieges.map(({ clanId }) => clanId),
		now
	);
	const { name } = (await requireCastle(tx, season, rivalOf(war, rivalId))).clan;
	await notifyClan(tx, rivalId, NotificationType.CLAN_CASTLE_FALLEN, name);
}

// --- Dinoz actions --------------------------------------------------------------------------------

export interface ClanWarDinozActions {
	guarding: boolean;
	canGuard: boolean;
	/** Clans whose castle stands here and may be assaulted. */
	targets: { clanId: number; name: string }[];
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
		where: { seasonId: season.id, ruinedAt: null },
		include: { clan: { select: { name: true } } }
	});
	const wars = await prisma.clanWar.findMany({
		where: { seasonId: season.id, finishedAt: null, endAt: { gt: now }, ...involving(member.clanId) }
	});
	return { season, clanId: member.clanId, castles, wars };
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
	return async dinoz => {
		const nothing = { guarding: false, canGuard: false, targets: [] };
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
		const open = dinoz.leaderId ? [] : wars.filter(war => openingOf(war) <= now);
		return {
			guarding: false,
			canGuard: names.has(clanId),
			targets: open.map(war => ({ clanId: rivalOf(war, clanId), name: names.get(rivalOf(war, clanId))! }))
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

	const castles = await rankedCastles(db, season, now);
	const place = castles.findIndex(row => row.clanId === clanId);
	const castle = castles[place] ?? null;
	const running = await db.clanWar.findMany({ where: { seasonId: season.id, finishedAt: null, endAt: { gt: now } } });
	const active = isMember ? await countActive(db, season, clanId, now) : 0;
	const lately = await declaredLately(db, season, clanId, now);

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
			endAt: dates.endAt.toISOString(),
			phase
		},
		ranking: castles.map((row, index) => {
			const target = contender(row, running);
			return {
				rank: row.finalRank ?? index + 1,
				clanId: row.clanId,
				name: row.clan.name,
				mana: Math.floor(row.castleMana),
				honor: row.honor,
				standing: target.standing,
				...(canManage && castle && row.clanId !== clanId
					? {
							declaration: {
								honor: clanWarHonor(place, index, {
									again: lately.rivals.has(row.clanId),
									besieged: target.besiegers > 0
								}),
								blocked: clanWarDeclarationBlock(contender(castle, running), target, {
									phase,
									now,
									atWarTogether: atWarTogether(running, clanId, row.clanId),
									declaredToday: lately.today
								})
							}
						}
					: {})
			};
		}),
		castle: castle && {
			life: castle.life,
			maxLife: castle.maxLife,
			color: clanCastleColor(castle.spells),
			mana: Math.floor(castle.castleMana),
			honor: castle.honor,
			inRuins: castle.ruinedAt !== null,
			rebuildAt: castle.rebuildAt?.toISOString() ?? null,
			protectedUntil: castle.protectedUntil && castle.protectedUntil > now ? castle.protectedUntil.toISOString() : null,
			placeId: isMember && !castle.ruinedAt ? castle.placeId : null
		},
		wars: wars.map((war): ClanWarSummary => {
			const side = sideOf(war, clanId);
			const warAssaults = allAssaults.filter(assault => assault.warId === war.id);
			const rivalCastle = castles.find(row => row.clanId === rivalOf(war, clanId));
			const isRunning = running.some(other => other.id === war.id);
			const summary = (of: ClanWarSide): ClanWarSideSummary => {
				const assaults = warAssaults.filter(assault => assault.side === of);
				const total = (value: (assault: ClanWarAssault) => number) =>
					assaults.reduce((sum, assault) => sum + value(assault), 0);
				const loot = of === 'attacker' ? war.attackerLoot : war.defenderLoot;
				return {
					damage: total(assault => assault.damage),
					mana: Math.floor(isRunning ? total(assault => assault.mana) : loot),
					dinoz: war.dinoz.filter(dinoz => dinoz.side === of && dinoz.attacks > 0).length
				};
			};
			const result = war.result as ClanWarResult | null;
			const found = side === 'attacker' ? war.attackerFound : war.defenderFound;
			return {
				id: war.id,
				rivalId: rivalOf(war, clanId),
				rivalName: side === 'attacker' ? war.defenderClan.name : war.attackerClan.name,
				declared: side === 'attacker',
				opensAt: isRunning && openingOf(war) > now ? openingOf(war).toISOString() : null,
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

async function memberView(
	db: Reader,
	context: {
		season: ClanWarSeason;
		castle: ClanWarCastle | null;
		castles: Castle[];
		clanId: number;
		viewerId: string;
		canManage: boolean;
		takesPart: boolean;
		active: number;
		runningIds: number[];
		now: Date;
	}
): Promise<ClanWarMemberView> {
	const { season, castle, castles, clanId, viewerId, canManage, takesPart, active, runningIds, now } = context;
	const day = clanWarDay(now);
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
		hasteCost: clanCastleHasteCost(active),
		declarationCost: clanWarDeclarationCost(castle?.castleMana ?? 0, active),
		offering: {
			cost: clanWarOffering(day, active),
			honor: castle ? clanWarHonorAfter(castle.honor, CLAN_WAR_OFFERING_HONOR) - castle.honor : CLAN_WAR_OFFERING_HONOR,
			done: castle?.offeringDay === day,
			toll: castle ? clanWarTollTonight(castle, clanWarSeasonDates(season.startAt), now) : 0
		},
		days: await daysTakenPart(db, season, clanId, viewerId, now),
		prizeDays: CLAN_WAR_PRIZE_DAYS,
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
			castle && !castle.ruinedAt && takesPart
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
	const due = { seasonId: season.id, rebuildAt: { lte: now }, season: { finishedAt: null } };
	if ((await prisma.clanWarCastle.count({ where: due })) > 0) await changeWar(tx => lockSeason(tx, now));
	return reply.send({ war: await buildView(prisma, season, clanId, req.user.id, now) });
}

// --- Scheduled ------------------------------------------------------------------------------------

/** When the edition already announced starts, until the news that opens it is out; null while there is none. */
export async function nextClanWarStart(now = new Date()): Promise<string | null> {
	const season = await latestSeason(prisma);
	if (!season || season.finishedAt) return null;
	const phase = clanWarPhase(clanWarSeasonDates(season.startAt), now);
	const waiting = phase === 'scheduled' || (phase === 'truce' && !(await clanWarStartNewsIsOut(prisma, season.id)));
	return waiting ? season.startAt.toISOString() : null;
}

/**
 * Every minute: applies what fell due, opens the war with its news, closes it once it is over and, when its time
 * comes, announces the next edition of the calendar.
 */
export async function advanceClanWar(now = new Date()) {
	const latest = await latestSeason(prisma);
	if (latest && !latest.finishedAt) {
		await changeWar(async tx => {
			const season = await lockSeason(tx, now);
			if (season.phase === 'truce') await publishClanWarStartNews(tx, season.row.id, season.row.startAt);
			if (season.phase === 'finished' && !season.row.finishedAt) await closeSeason(tx, season);
		});
		return;
	}
	const { startAt } = currentOrNextClanWarSeason(now);
	const wait = startAt.getTime() - now.getTime();
	// A season already begun is not opened halfway through: it waits for the next one.
	if (wait <= 0 || wait > CLAN_WAR_ANNOUNCE_MS) return;
	await changeWar(async tx => {
		await tx.clanWarSeason.createMany({ data: { startAt }, skipDuplicates: true });
		const season = await tx.clanWarSeason.findUniqueOrThrow({ where: { startAt } });
		await publishClanWarTeaserNews(tx, season.id, now);
	});
}

/** Admin: announces an edition outside the calendar, such as the first one. */
export async function createClanWarSeason(req: FastifyRequest, reply: FastifyReply) {
	const { startAt } = createClanWarSeasonSchema.parse(req.body);
	const now = new Date();
	const season = await changeWar(async tx => {
		const latest = await latestSeason(tx);
		if (latest && !latest.finishedAt) {
			if (latest.startAt <= now) throw new ExpectedError('clanWar.seasonRunning');
			return tx.clanWarSeason.update({ where: { id: latest.id }, data: { startAt } });
		}
		const created = await tx.clanWarSeason.create({ data: { startAt } });
		if (startAt > now) await publishClanWarTeaserNews(tx, created.id, now);
		return created;
	});
	return reply.send({ id: season.id, startAt: season.startAt });
}
