import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import {
	standingParts,
	type Wand,
	WAND_DUEL_DURATION_MS,
	WAND_DUEL_RANKING_SIZE,
	WAND_DUEL_START_AT,
	WAND_DUEL_TEASER_MS,
	type WandDuelClock,
	wandDuelLife,
	type WandDuelPart,
	wandDuelPartHp,
	type WandDuelRankingEntry,
	type WandDuelResponse,
	wandDuelStatus,
	WANDS
} from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { GameLogType, Prisma } from '../../../../prisma/index.js';
import { readBioshaStart } from '../../Biosha/Service/bioshaEvent.service.js';
import { prisma } from '../../prisma.js';
import { publishWandDuelEndNews, publishWandDuelStartNews, publishWandDuelTeaserNews } from './wandDuelNews.service.js';

type Tx = Prisma.TransactionClient;

export const WAND_DUEL_JOB_KEY = 'wand-duel';

/** When the duel starts: at its own time, unless the server says another in WAND_DUEL_START_AT. Null if that is no date. */
export const wandDuelStart = () => readBioshaStart(process.env.WAND_DUEL_START_AT?.trim() || WAND_DUEL_START_AT);

const endOf = (startAt: Date) => new Date(startAt.getTime() + WAND_DUEL_DURATION_MS);

/** Its teaser counts down from days before, and until it opens. */
const isComing = (startAt: Date, now: Date) =>
	now.getTime() >= startAt.getTime() - WAND_DUEL_TEASER_MS && now < endOf(startAt);

/** Whether the days of that duel are already taken, by itself or by another one. */
const isHeld = async (db: Pick<Tx, 'wandDuelEvent'>, startAt: Date) =>
	(await db.wandDuelEvent.count({ where: { startAt: { lt: endOf(startAt) }, endAt: { gt: startAt } } })) > 0;

/** Life of each part of the shield if WAND_DUEL_SHIELD fixes it. Anything but a whole number leaves it to the activity. */
export function readWandDuelShield(value: string | undefined): number | null {
	const life = Number(value?.trim() || Number.NaN);
	return Number.isSafeInteger(life) && life > 0 && life <= 2_000_000_000 ? life : null;
}

/** Ordinary fights of the whole server during the week before, which tell how much it can do in two days. */
const weeklyFights = (db: Pick<Tx, 'gameLog'>, before: Date) =>
	db.gameLog.count({
		where: {
			type: { in: [GameLogType.Fight, GameLogType.FightWon, GameLogType.FightLost] },
			createdAt: { gte: new Date(before.getTime() - 7 * 24 * 60 * 60 * 1000), lt: before }
		}
	});

/** The duel that is on, with what all the fights together have taken off each part of the shield. */
export interface KnownWandDuel {
	id: number;
	startAt: Date;
	endAt: Date;
	partHp: number;
	brokenAt: Date | null;
	taken: Record<Wand, number>;
}

const LAST_DUEL = { orderBy: { startAt: 'desc' } } as const;

async function takenFrom(db: Pick<Tx, 'wandDuelHit'>, eventId: number): Promise<Record<Wand, number>> {
	const sums = await db.wandDuelHit.groupBy({ by: ['mask'], where: { eventId }, _sum: { damage: true } });
	const taken = Object.fromEntries(WANDS.map(wand => [wand, 0])) as Record<Wand, number>;
	for (const { mask, _sum } of sums) taken[mask] = _sum.damage ?? 0;
	return taken;
}

/*
 * Every fight needs to know how the shared shield is. Adding it up inside each one would make the fights of the whole
 * server clash, so they all use what was read a moment ago.
 */
const MEMORY_MS = 3_000;
let known: { readAt: number; duel: KnownWandDuel | null } | undefined;
let reading: Promise<KnownWandDuel | null> | undefined;

async function readWandDuel(): Promise<KnownWandDuel | null> {
	const now = new Date();
	const event = await prisma.wandDuelEvent.findFirst({
		where: { startAt: { lte: now }, endAt: { gt: now } },
		...LAST_DUEL
	});
	const duel = event && { ...event, taken: await takenFrom(prisma, event.id) };
	known = { readAt: Date.now(), duel };
	return duel;
}

/** Reads the duel again if what is known of it is old. Call it before opening the transaction of a fight. */
export async function refreshWandDuel(): Promise<KnownWandDuel | null> {
	if (!known || Date.now() - known.readAt > MEMORY_MS) {
		reading ??= readWandDuel().finally(() => {
			reading = undefined;
		});
		await reading;
	}
	return knownWandDuel();
}

/** The duel that is on, as it was last read. */
export function knownWandDuel(now = new Date()): KnownWandDuel | null {
	const duel = known?.duel;
	return duel && duel.startAt <= now && now < duel.endAt ? duel : null;
}

/** So that what has just been written is seen at once. */
export function forgetWandDuel() {
	known = undefined;
}

/** Masks of the bands that still go around: none once the shield is broken. */
export const wandDuelMasks = (duel: Pick<KnownWandDuel, 'brokenAt' | 'taken' | 'partHp'>) =>
	duel.brokenAt ? [] : standingParts(duel.taken, duel.partHp);

export const wandDuelShield = (duel: Pick<KnownWandDuel, 'brokenAt' | 'taken' | 'partHp'>): WandDuelPart[] =>
	WANDS.map(wand => ({ wand, life: duel.brokenAt ? 0 : wandDuelLife(duel.taken[wand], duel.partHp) }));

/** Wand of an account in the duel that is on. */
export async function wandOf(db: Pick<Tx, 'wandDuelPlayer'>, eventId: number, userId: string): Promise<Wand | null> {
	const player = await db.wandDuelPlayer.findUnique({
		where: { eventId_userId: { eventId, userId } },
		select: { wand: true }
	});
	return player?.wand ?? null;
}

/** For the Elemental Master: the duel that is on, and the wand he already gave the account. Null if there is no duel. */
export async function readWand(tx: Tx, userId: string, now: Date) {
	const event = await tx.wandDuelEvent.findFirst({
		where: { startAt: { lte: now }, endAt: { gt: now } },
		...LAST_DUEL,
		select: { id: true, brokenAt: true }
	});
	return event && { eventId: event.id, won: !!event.brokenAt, wand: await wandOf(tx, event.id, userId) };
}

/**
 * The Elemental Master gives the account its wand, the same one for all its Dinoz and until the end. It is drawn among
 * the elements that fewer players have, so that none of them is missing.
 */
export async function giveWand(tx: Tx, userId: string, now = new Date()): Promise<Wand> {
	const duel = await readWand(tx, userId, now);
	if (!duel) throw new ExpectedError('dialogNotAvailable');
	if (duel.wand) return duel.wand;
	const { eventId } = duel;
	// One at a time: what the others have just been given counts.
	await tx.$queryRaw`SELECT id FROM wand_duel_event WHERE id = ${eventId} FOR UPDATE`;
	const given = await tx.wandDuelPlayer.groupBy({
		by: ['wand'],
		where: { eventId, wand: { not: null } },
		_count: { _all: true }
	});
	const players = (wand: Wand) => given.find(entry => entry.wand === wand)?._count._all ?? 0;
	const fewest = Math.min(...WANDS.map(players));
	const candidates = WANDS.filter(wand => players(wand) === fewest);
	const wand = candidates[Math.floor(Math.random() * candidates.length)];
	const data = { wand, receivedAt: now };
	await tx.wandDuelPlayer.upsert({
		where: { eventId_userId: { eventId, userId } },
		create: { eventId, userId, ...data },
		update: data
	});
	return wand;
}

/** For what every page shows of the duel: light, because every player asks for it once a minute. Visitors have no wand. */
export async function getWandDuelClock(userId?: string): Promise<WandDuelClock> {
	const duel = await refreshWandDuel();
	if (duel) {
		const wand = userId ? await wandOf(prisma, duel.id, userId) : null;
		return { startAt: null, endAt: duel.endAt.toISOString(), wand };
	}
	const startAt = wandDuelStart();
	const now = new Date();
	// Past its time it is still coming until the job opens it, unless it never will: the date was moved with one on.
	const coming = startAt && isComing(startAt, now) && (now < startAt || !(await isHeld(prisma, startAt)));
	return { startAt: coming ? startAt.toISOString() : null, endAt: null, wand: null };
}

/** Most damage to the shield first. With the same damage, whoever reached it first goes ahead. */
const rankedDuelists = (eventId: number) => Prisma.sql`
	SELECT h."userId", u.name, p.wand, SUM(h.damage)::int AS damage, COUNT(*)::int AS fights,
		(ROW_NUMBER() OVER (ORDER BY SUM(h.damage) DESC, MAX(h.id) ASC, h."userId" ASC))::int AS position
	FROM wand_duel_hit h
	JOIN "User" u ON u.id = h."userId"
	JOIN wand_duel_player p ON p."eventId" = h."eventId" AND p."userId" = h."userId"
	WHERE h."eventId" = ${eventId}
	GROUP BY h."userId", u.name, p.wand`;

function wandDuelRanking(db: Pick<Tx, '$queryRaw'>, eventId: number, limit = WAND_DUEL_RANKING_SIZE) {
	return db.$queryRaw<WandDuelRankingEntry[]>`
		SELECT ranked.* FROM (${rankedDuelists(eventId)}) ranked ORDER BY ranked.position LIMIT ${limit}`;
}

async function duelistCount(db: Pick<Tx, '$queryRaw'>, eventId: number) {
	const [{ count }] = await db.$queryRaw<{ count: number }[]>`
		SELECT COUNT(DISTINCT "userId")::int AS count FROM wand_duel_hit WHERE "eventId" = ${eventId}`;
	return count;
}

/** The last duel that has started, whether it is still on or not. */
export async function getWandDuel(userId: string, now = new Date()): Promise<WandDuelResponse> {
	const event = await prisma.wandDuelEvent.findFirst({ where: { startAt: { lte: now } }, ...LAST_DUEL });
	if (!event) return { duel: null, player: null, ranking: [] };
	const [taken, duelists, ranking, wand, [own]] = await Promise.all([
		takenFrom(prisma, event.id),
		duelistCount(prisma, event.id),
		wandDuelRanking(prisma, event.id),
		wandOf(prisma, event.id, userId),
		prisma.$queryRaw<WandDuelRankingEntry[]>`
			SELECT ranked.* FROM (${rankedDuelists(event.id)}) ranked WHERE ranked."userId" = ${userId}::uuid`
	]);
	const duel = { ...event, taken };
	const broken = wandDuelMasks(duel).length === 0;
	return {
		duel: {
			id: event.id,
			// The job writes that it is broken within a minute; here it is seen at once.
			status: broken ? 'won' : wandDuelStatus(event, now),
			startAt: event.startAt.toISOString(),
			endAt: event.endAt.toISOString(),
			shield: wandDuelShield(duel),
			duelists
		},
		player: { wand, damage: own?.damage ?? 0, fights: own?.fights ?? 0, position: own?.position ?? null },
		ranking
	};
}

/**
 * Announces the duel with a teaser and starts it at the configured time, with its news; writes down when the shield
 * breaks, and tells how it ended. It never starts one whose days have already gone by, nor a second one on top of another.
 */
export async function advanceWandDuel(startAt: Date | null, shield: number | null, now = new Date()) {
	const announced =
		!!startAt &&
		now < startAt &&
		isComing(startAt, now) &&
		(await prisma.$transaction(tx => publishWandDuelTeaserNews(tx, now)));
	let started = false;
	if (startAt && startAt <= now && now < endOf(startAt)) {
		started = await prisma.$transaction(async tx => {
			if (await isHeld(tx, startAt)) return false;
			const partHp = shield ?? wandDuelPartHp(await weeklyFights(tx, startAt));
			const event = await tx.wandDuelEvent.create({ data: { startAt, endAt: endOf(startAt), partHp } });
			await publishWandDuelStartNews(tx, event.id, startAt);
			return true;
		});
	}
	const due = await prisma.wandDuelEvent.findMany({ where: { closedAt: null, startAt: { lte: now } } });
	let closed = 0;
	for (const { id } of due) {
		await prisma.$transaction(async tx => {
			await tx.$queryRaw`SELECT id FROM wand_duel_event WHERE id = ${id} FOR UPDATE`;
			const event = await tx.wandDuelEvent.findUniqueOrThrow({ where: { id } });
			const taken = await takenFrom(tx, id);
			const won = !!event.brokenAt || standingParts(taken, event.partHp).length === 0;
			if (event.closedAt || (!won && now < event.endAt)) return;
			const brokenAt = won ? (event.brokenAt ?? now) : null;
			await publishWandDuelEndNews(tx, id, { won, top: await wandDuelRanking(tx, id, 10) }, brokenAt ?? event.endAt);
			await tx.wandDuelEvent.update({ where: { id }, data: { brokenAt, closedAt: now } });
			closed++;
		});
	}
	if (started || closed) forgetWandDuel();
	return { announced, started, closed };
}
