import {
	BIOSHA_DURATION_MS,
	BIOSHA_MAX_HP,
	BIOSHA_RANKING_SIZE,
	type BioshaAttackCost,
	type BioshaClock,
	bioshaFinalPhase,
	bioshaLife,
	bioshaNextAttack,
	type BioshaRankingEntry,
	type BioshaResponse,
	bioshaStatus
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';

import { Prisma } from '../../../../prisma/client.js';
import { prisma } from '../../prisma.js';
import { publishBioshaEndNews, publishBioshaHackNews } from './bioshaNews.service.js';

type Tx = Prisma.TransactionClient;
type Db = Pick<Tx, 'bioshaEvent' | 'bioshaFighter' | 'dinoz' | 'userItems' | '$queryRaw'>;

export const BIOSHA_EVENT_JOB_KEY = 'biosha-event';
export const LOLA_POTION = itemList[Item.POTION_IRMA].itemId;

/** A Dinoz with no action left, today's or stored, drinks a potion of the Bruja Lola to attack. */
export const needsPotion = (dinoz: { fight: boolean; remaining: number }) => !dinoz.fight && dinoz.remaining <= 0;

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Start of the event, from BIOSHA_START_AT. The time zone is required: without it the server would start
 * the event at another hour. Anything else leaves the event off.
 */
export function readBioshaStart(value: string | undefined): Date | null {
	const text = value?.trim() ?? '';
	if (!ISO_WITH_ZONE.test(text)) return null;
	const date = new Date(text);
	return Number.isNaN(date.getTime()) ? null : date;
}

/** The last event that has started, whether it is still going on or not. */
export function currentBioshaEvent(db: Pick<Tx, 'bioshaEvent'>, now: Date) {
	return db.bioshaEvent.findFirst({
		where: { startAt: { lte: now } },
		orderBy: { startAt: 'desc' },
		include: { finisher: { select: { id: true, name: true } } }
	});
}

export async function isBioshaActive(now = new Date()): Promise<boolean> {
	const event = await currentBioshaEvent(prisma, now);
	return !!event && bioshaStatus(event, now) === 'active';
}

/** For the banner every page has: light, because every player asks for it once a minute. */
export async function getBioshaClock(now = new Date()): Promise<BioshaClock> {
	const event = await currentBioshaEvent(prisma, now);
	if (!event || bioshaStatus(event, now) !== 'active') return { endAt: null, finalPhase: false };
	return { endAt: event.endAt.toISOString(), finalPhase: bioshaFinalPhase(event) };
}

/** Most damage first. With the same damage, whoever reached it first goes ahead. */
const rankedFighters = (eventId: number) => Prisma.sql`
	SELECT f."userId", u.name, f.damage, f.attacks, f."bestAttack",
		(ROW_NUMBER() OVER (ORDER BY f.damage DESC, f."damageAt" ASC, f."userId" ASC))::int AS position
	FROM biosha_fighter f JOIN "User" u ON u.id = f."userId"
	WHERE f."eventId" = ${eventId} AND f.damage > 0`;

export function bioshaRanking(db: Pick<Tx, '$queryRaw'>, eventId: number, limit = BIOSHA_RANKING_SIZE) {
	return db.$queryRaw<BioshaRankingEntry[]>`
		SELECT ranked.* FROM (${rankedFighters(eventId)}) ranked ORDER BY ranked.position LIMIT ${limit}`;
}

export async function bioshaPosition(db: Pick<Tx, '$queryRaw'>, eventId: number, userId: string) {
	const [row] = await db.$queryRaw<{ position: number }[]>`
		SELECT ranked.position FROM (${rankedFighters(eventId)}) ranked WHERE ranked."userId" = ${userId}::uuid`;
	return row?.position ?? null;
}

/** What the next attack of this group takes. Null if the Dinoz does not lead one that can attack him. */
async function bioshaAttackCost(db: Db, userId: string, dinozId: number): Promise<BioshaAttackCost | null> {
	const group = await db.dinoz.findMany({
		where: {
			userId,
			OR: [{ id: dinozId, leaderId: null }, { leaderId: dinozId }],
			placeId: PlaceEnum.FORCEBRUT,
			life: { gt: 0 },
			state: null,
			canRename: false,
			concentration: { is: null }
		},
		select: { id: true, fight: true, remaining: true }
	});
	if (!group.some(dinoz => dinoz.id === dinozId)) return null;
	const potions = await db.userItems.findUnique({
		where: { itemId_userId: { itemId: LOLA_POTION, userId } },
		select: { quantity: true }
	});
	return { dinoz: group.length, potions: group.filter(needsPotion).length, stock: potions?.quantity ?? 0 };
}

export async function getBiosha(
	userId: string,
	now = new Date(),
	db: Db = prisma,
	dinozId?: number
): Promise<BioshaResponse> {
	const event = await currentBioshaEvent(db, now);
	if (!event) return { event: null, player: null, ranking: [], cost: null };
	const [record, position, ranking, fighters, cost] = await Promise.all([
		db.bioshaFighter.findUnique({ where: { eventId_userId: { eventId: event.id, userId } } }),
		bioshaPosition(db, event.id, userId),
		bioshaRanking(db, event.id),
		db.bioshaFighter.count({ where: { eventId: event.id, attacks: { gt: 0 } } }),
		dinozId ? bioshaAttackCost(db, userId, dinozId) : null
	]);
	const status = bioshaStatus(event, now);
	return {
		event: {
			id: event.id,
			status,
			life: bioshaLife(event),
			finalPhase: bioshaFinalPhase(event),
			startAt: event.startAt.toISOString(),
			endAt: event.endAt.toISOString(),
			defeatedAt: event.defeatedAt?.toISOString() ?? null,
			finisher: event.finisher ? { userId: event.finisher.id, name: event.finisher.name } : null,
			fighters
		},
		player: {
			nextAttackAt: bioshaNextAttack(record?.attackedAt, now)?.toISOString() ?? null,
			damage: record?.damage ?? 0,
			attacks: record?.attacks ?? 0,
			bestAttack: record?.bestAttack ?? 0,
			eggs: record?.eggs ?? 0,
			position
		},
		ranking,
		cost
	};
}

/** Publishes how the event ended, once. The event row must be locked by this transaction. */
export async function closeBioshaEvent(tx: Tx, eventId: number, now: Date) {
	const event = await tx.bioshaEvent.findUniqueOrThrow({
		where: { id: eventId },
		include: { finisher: { select: { name: true } } }
	});
	const status = bioshaStatus(event, now);
	if (event.closedAt || status === 'active') return false;
	await publishBioshaEndNews(
		tx,
		event.id,
		{
			defeated: status === 'defeated',
			finisher: event.finisher?.name ?? null,
			fighters: await tx.bioshaFighter.count({ where: { eventId, attacks: { gt: 0 } } }),
			top: await bioshaRanking(tx, eventId, 10)
		},
		status === 'defeated' ? (event.defeatedAt ?? now) : event.endAt
	);
	await tx.bioshaEvent.update({ where: { id: eventId }, data: { closedAt: now } });
	return true;
}

/**
 * Starts the event at the configured time, with Biosha's news, and closes the ones that are over. It never
 * starts one whose days have already gone by, nor a second one on top of another.
 */
export async function advanceBioshaEvent(startAt: Date | null, now = new Date()) {
	let started = false;
	if (startAt && startAt <= now && now.getTime() < startAt.getTime() + BIOSHA_DURATION_MS) {
		const endAt = new Date(startAt.getTime() + BIOSHA_DURATION_MS);
		started = await prisma.$transaction(async tx => {
			const other = await tx.bioshaEvent.count({ where: { startAt: { lt: endAt }, endAt: { gt: startAt } } });
			if (other) return false;
			const event = await tx.bioshaEvent.create({
				data: { startAt, endAt, maxHp: BIOSHA_MAX_HP, hp: BIOSHA_MAX_HP }
			});
			await publishBioshaHackNews(tx, event.id, startAt, endAt);
			return true;
		});
	}
	const due = await prisma.bioshaEvent.findMany({
		where: { closedAt: null, OR: [{ hp: 0 }, { endAt: { lte: now } }] },
		select: { id: true }
	});
	let closed = 0;
	for (const { id } of due) {
		await prisma.$transaction(async tx => {
			await tx.$queryRaw`SELECT id FROM biosha_event WHERE id = ${id} FOR UPDATE`;
			if (await closeBioshaEvent(tx, id, now)) closed++;
		});
	}
	return { started, closed };
}
