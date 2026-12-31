import { CDC_STAKE } from '@dinorpg/core/models/bank/championshipPrediction.js';
import {
	CLAN_BATTLE_DOOMSDAY_THEME,
	CLAN_BATTLE_FINAL_THEME,
	CLAN_CHAMPIONSHIP_DOOMSDAY_ROUND,
	type ClanBattleObstacle,
	clanBattleRoundThemes,
	type ClanBattleTheme,
	generateClanBattleBoard,
	isClanBattleBoardSymmetric
} from '@dinorpg/core/models/clan/clanBattle.js';
import {
	CLAN_CHAMPIONSHIP_BYE_POINTS,
	CLAN_CHAMPIONSHIP_GROUP_ROUNDS,
	CLAN_CHAMPIONSHIP_PRIZES,
	clanChampionshipBracket,
	type ClanChampionshipMatchView,
	clanChampionshipOpponentPoints,
	type ClanChampionshipOverview,
	type ClanChampionshipPhase,
	clanChampionshipPlacements,
	clanChampionshipPodium,
	clanChampionshipPoints,
	clanChampionshipPrizeClans,
	clanChampionshipStage,
	type ClanChampionshipTie,
	type ClanChampionshipView,
	type ClanMembershipEvent,
	drawClanChampionshipRound,
	FIRST_CLAN_CHAMPIONSHIP_CUPS,
	isClanChampionshipShown,
	nextClanChampionshipRoundStart,
	nextClanChampionshipTies,
	nextClanChampionshipWindow,
	openClanChampionshipWindow,
	rankClanChampionship
} from '@dinorpg/core/models/clan/clanChampionship.js';
import { ClanHistoryType } from '@dinorpg/core/models/enums/ClanHistoryType.js';
import { RewardEnum } from '@dinorpg/core/models/enums/Parser.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import {
	type ClanBattle,
	type ClanChampionship,
	GameLogType,
	MoneyType,
	type Prisma
} from '../../../../prisma/index.js';
import { createGameLog } from '../../Gamelog/Controller/gamelog.controller.js';
import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { publishClanChampionshipNews } from '../../News/Service/clanChampionshipNews.service.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { prisma } from '../../prisma.js';
import { addTreasureTicketTx } from '../../User/Controller/money.controller.js';
import { openClanBattle } from './clanBattle.service.js';

type Tx = Prisma.TransactionClient;
const TRANSACTION = { maxWait: 5_000, timeout: 30_000 };

const finish = (tx: Tx, id: number, now: Date, championClanId: number | null) =>
	tx.clanChampionship.update({ where: { id }, data: { phase: 'finished', finishedAt: now, championClanId } });

/**
 * Pays every player once, in the transaction that ends the championship, by how far the clan went that
 * is theirs for the prize: the last registered clan they belonged to from the start of the championship
 * on (see `clanChampionshipPrizeClans`). Leaving a clan keeps its prize; joining another registered
 * clan before the first knockout battle moves the prize to it. Returns the placements, for the closing news.
 */
async function awardClanChampionshipPrizes(tx: Tx, id: number, startAt: Date) {
	const [entries, matches] = await Promise.all([
		tx.clanChampionshipEntry.findMany({ where: { championshipId: id }, select: { clanId: true } }),
		tx.clanChampionshipMatch.findMany({
			where: { championshipId: id },
			select: { round: true, leftClanId: true, rightClanId: true, winnerClanId: true }
		})
	]);
	const clanIds = entries.map(entry => entry.clanId);
	const placements = clanChampionshipPlacements(clanIds, matches);
	const [history, members] = await Promise.all([
		tx.clanHistory.findMany({
			where: {
				clanId: { in: clanIds },
				type: {
					in: [
						ClanHistoryType.CLAN_CREATED,
						ClanHistoryType.PLAYER_JOIN,
						ClanHistoryType.PLAYER_LEAVE,
						ClanHistoryType.PLAYER_EXCLUSION
					]
				}
			},
			orderBy: [{ date: 'asc' }, { id: 'asc' }],
			select: { clanId: true, type: true, authorId: true, authorMessage: true, date: true }
		}),
		tx.clanMember.findMany({ where: { clanId: { in: clanIds } }, select: { userId: true, clanId: true } })
	]);
	// An exclusion names the excluded player, not their account.
	const excludedNames = history
		.filter(event => event.type === ClanHistoryType.PLAYER_EXCLUSION)
		.map(event => event.authorMessage);
	const named = excludedNames.length
		? await tx.user.findMany({ where: { name: { in: excludedNames } }, select: { id: true, name: true } })
		: [];
	const idByName = new Map(named.map(user => [user.name, user.id]));
	const events: ClanMembershipEvent[] = [];
	for (const event of history) {
		const userId = event.type === ClanHistoryType.PLAYER_EXCLUSION ? idByName.get(event.authorMessage) : event.authorId;
		if (!userId) continue;
		const joined = event.type === ClanHistoryType.CLAN_CREATED || event.type === ClanHistoryType.PLAYER_JOIN;
		events.push({ clanId: event.clanId, userId, joined, at: event.date });
	}
	const prizeClans = clanChampionshipPrizeClans(clanIds, startAt, events, members);

	// The cups are those of the 1st championship: only the first one to end gives them.
	const firstToEnd = (await tx.clanChampionship.count({ where: { id: { not: id }, finishedAt: { not: null } } })) === 0;

	const { predictionPool } = await tx.clanChampionship.findUniqueOrThrow({
		where: { id },
		select: { predictionPool: true }
	});
	const shares = new Map<string, number>();
	if (predictionPool > 0) {
		const ids = [...prizeClans].filter(([, clan]) => placements.get(clan) === 'champion').map(([user]) => user);
		const winners = await tx.user.findMany({
			where: { id: { in: ids } },
			orderBy: { id: 'asc' },
			select: { id: true }
		});
		// Deterministic remainder keeps the total exact on every settlement retry.
		winners.forEach((member, i) =>
			shares.set(member.id, Math.floor(predictionPool / winners.length) + (i < predictionPool % winners.length ? 1 : 0))
		);
	}
	const napodino = itemList[Item.GOLDEN_NAPODINO];
	for (const [userId, clanId] of prizeClans) {
		const placement = placements.get(clanId);
		if (!placement) continue;
		const user = await tx.user.findUnique({ where: { id: userId }, select: { name: true } });
		if (!user) continue;
		const base = CLAN_CHAMPIONSHIP_PRIZES[placement];
		const predictionBonus = shares.get(userId) ?? 0;
		const prize = { ...base, gold: base.gold + predictionBonus };
		const rewards: { rewardType: RewardEnum; value: number; quantity: number }[] = [];
		if (prize.gold > 0) {
			const wallet = await tx.userWallet.upsert({
				where: { userId_type: { userId, type: MoneyType.GOLD } },
				create: { userId, type: MoneyType.GOLD, amount: prize.gold },
				update: { amount: { increment: prize.gold } }
			});
			await createGameLog(
				{
					type: GameLogType.GoldWon,
					userId,
					userNameSnapshot: user.name,
					values: [String(prize.gold)],
					metadata: {
						source: 'clanChampionship',
						championshipId: id,
						clanId,
						placement,
						amount: prize.gold,
						predictionBonus,
						wallet: MoneyType.GOLD,
						previousAmount: wallet.amount - prize.gold,
						newAmount: wallet.amount
					}
				},
				tx
			);
			rewards.push({ rewardType: RewardEnum.GOLD, value: prize.gold, quantity: prize.gold });
		}
		// Napodinos stop at the inventory's limit, like every other prize.
		const held = await tx.userItems.findUnique({
			where: { itemId_userId: { itemId: napodino.itemId, userId } },
			select: { quantity: true }
		});
		const napodinos = Math.min(prize.goldenNapodinos, Math.max(0, napodino.maxQuantity - (held?.quantity ?? 0)));
		if (napodinos > 0) {
			await addItemToInventory(userId, napodino.itemId, napodinos, tx);
			rewards.push({ rewardType: RewardEnum.ITEM, value: napodino.itemId, quantity: napodinos });
		}
		await addTreasureTicketTx(tx, userId, prize.treasureTickets);
		rewards.push({
			rewardType: RewardEnum.TREASURE_TICKET,
			value: prize.treasureTickets,
			quantity: prize.treasureTickets
		});
		for (const cup of firstToEnd ? FIRST_CLAN_CHAMPIONSHIP_CUPS[placement] : []) {
			const { count } = await tx.userRewards.createMany({ data: { userId, rewardId: cup }, skipDuplicates: true });
			if (count > 0) rewards.push({ rewardType: RewardEnum.EPIC, value: cup, quantity: 1 });
		}
		await newNotif(userId, NotificationType.CLAN_CHAMPIONSHIP_REWARD, JSON.stringify(rewards), tx);
	}
	return placements;
}

/** Disbanding would invalidate the bracket, so this lock starts at the draw. */
export async function assertClanDisbandingOpen(clanId: number) {
	const locked = await prisma.clanChampionshipEntry.findFirst({
		where: { clanId, championship: { phase: 'finals', finishedAt: null } },
		select: { id: true }
	});
	if (locked) throw new ExpectedError('clanBattle.membershipLocked', { statusCode: 409 });
}

/** Joining, leaving and expulsions close for every registered clan at the first actual knockout battle. */
export async function assertClanMembershipOpen(clanId: number, db: Pick<Tx, 'clanChampionshipEntry'>, at = new Date()) {
	const locked = await db.clanChampionshipEntry.findFirst({
		where: {
			clanId,
			championship: {
				phase: 'finals',
				finishedAt: null,
				matches: {
					some: { round: { gt: CLAN_CHAMPIONSHIP_GROUP_ROUNDS }, battle: { startAt: { lte: at } } }
				}
			}
		},
		select: { id: true }
	});
	if (locked) throw new ExpectedError('clanBattle.membershipLocked', { statusCode: 409 });
}

/**
 * The boards of a round's battles, in the order of its ties. The final has its own; every other round
 * takes turns between the themes, and the round where the end of the world first appeared starts with it.
 */
function roundThemes(phase: 'groups' | 'finals', round: number, battles: number, final = false): ClanBattleTheme[] {
	if (final) return Array.from({ length: battles }, () => CLAN_BATTLE_FINAL_THEME);
	const first =
		phase === 'groups' && round === CLAN_CHAMPIONSHIP_DOOMSDAY_ROUND ? CLAN_BATTLE_DOOMSDAY_THEME : undefined;
	return clanBattleRoundThemes(battles, Math.random, first);
}

const battleCount = (ties: ClanChampionshipTie[]) =>
	ties.filter(([left, right]) => left !== null && right !== null).length;

/** Opens the ties of a round: a battle where two clans meet, a free pass where one stands alone. */
async function openTies(
	tx: Tx,
	championshipId: number,
	round: number,
	ties: ClanChampionshipTie[],
	now: Date,
	themes: ClanBattleTheme[],
	start = now
) {
	let battles = 0;
	for (const [slot, [left, right]] of ties.entries()) {
		const battle =
			left !== null && right !== null ? await openClanBattle(tx, left, right, start, themes[battles++]) : null;
		await tx.clanChampionshipMatch.create({
			data: {
				championshipId,
				round,
				slot,
				leftClanId: left,
				rightClanId: right,
				battleId: battle?.id ?? null,
				...(battle ? {} : { winnerClanId: left ?? right, resolvedAt: now })
			}
		});
	}
}

/** Draws a round of the group phase. The clan left without a rival takes its points at once. */
async function openGroupRound(tx: Tx, championshipId: number, round: number, now: Date, start = now) {
	const entries = await tx.clanChampionshipEntry.findMany({ where: { championshipId }, orderBy: { id: 'asc' } });
	const earlier = await tx.clanChampionshipMatch.findMany({ where: { championshipId, round: { lt: round } } });
	const draw = drawClanChampionshipRound(
		entries.map(entry => entry.clanId),
		earlier.flatMap(match =>
			match.leftClanId !== null && match.rightClanId !== null
				? [[match.leftClanId, match.rightClanId] as [number, number]]
				: []
		),
		earlier.flatMap(match => (match.rightClanId === null && match.leftClanId !== null ? [match.leftClanId] : [])),
		Math.random
	);
	const ties: ClanChampionshipTie[] = [...draw.pairs];
	if (draw.bye !== null) {
		ties.push([draw.bye, null]);
		await tx.clanChampionshipEntry.update({
			where: { championshipId_clanId: { championshipId, clanId: draw.bye } },
			data: { points: { increment: CLAN_CHAMPIONSHIP_BYE_POINTS }, byes: { increment: 1 } }
		});
	}
	await openTies(tx, championshipId, round, ties, now, roundThemes('groups', round, battleCount(ties)), start);
	await tx.clanChampionship.update({ where: { id: championshipId }, data: { phase: 'groups', round } });
}

type BoardBattle = Pick<ClanBattle, 'id' | 'theme' | 'obstacles' | 'startAt' | 'finishedAt'>;

/**
 * A battle drawn before the board's latest rules (the mirrored halves, the themes taking turns) gets a
 * board drawn by them, as long as it has not started and no Dinoz has entered it: a round already drawn
 * plays on the new boards. Each battle comes with the theme it must have, or none to keep its own.
 * Boards that already follow the rules are left alone, so it changes each battle at most once.
 */
export async function redrawUnstartedBoards(
	tx: Pick<Tx, 'clanBattle' | 'clanBattleDinoz'>,
	battles: { battle: BoardBattle; theme?: ClanBattleTheme }[],
	now: Date
) {
	for (const { battle, theme } of battles) {
		if (battle.finishedAt || battle.startAt <= now) continue;
		const wanted = theme ?? (battle.theme as ClanBattleTheme);
		const obstacles = battle.obstacles as unknown as ClanBattleObstacle[];
		if (battle.theme === wanted && isClanBattleBoardSymmetric(obstacles)) continue;
		if ((await tx.clanBattleDinoz.count({ where: { battleId: battle.id } })) > 0) continue;
		const board = generateClanBattleBoard(Math.random, wanted);
		await tx.clanBattle.update({
			where: { id: battle.id },
			data: { theme: board.theme, obstacles: board.obstacles as unknown as Prisma.InputJsonArray }
		});
	}
}

/**
 * Moves one championship forward as far as the clock and its battles allow: from registration to
 * the first round, from a round whose battles are all over to the next one, and to its end.
 */
async function advanceClanChampionship(tx: Tx, id: number, now: Date) {
	await tx.$queryRaw`SELECT "id" FROM "ClanChampionship" WHERE "id" = ${id} FOR UPDATE`;
	const championship = await tx.clanChampionship.findUnique({ where: { id } });
	if (!championship || championship.finishedAt) return;

	if (championship.phase === 'registration') {
		if (now < championship.startAt) return;
		const clans = await tx.clanChampionshipEntry.count({ where: { championshipId: id } });
		// A championship needs two clans at least.
		if (clans < 2) await finish(tx, id, now, null);
		else await openGroupRound(tx, id, 1, now);
		return;
	}

	const matches = await tx.clanChampionshipMatch.findMany({
		where: { championshipId: id, round: championship.round },
		orderBy: { slot: 'asc' },
		include: { battle: true }
	});
	// Battles drawn before the latest rules get them before they start. The round the end of the world
	// first appeared in takes its themes in turn from it (always the same ones, so they are set once); any
	// other battle keeps its look (the final's own, or the one it was drawn with) and only gets the mirrored
	// halves.
	const battles = matches.flatMap(match => (match.battle ? [match.battle] : []));
	const themes =
		championship.phase === 'groups' && championship.round === CLAN_CHAMPIONSHIP_DOOMSDAY_ROUND
			? roundThemes('groups', championship.round, battles.length)
			: undefined;
	await redrawUnstartedBoards(
		tx,
		battles.map((battle, i) => ({ battle, theme: themes?.[i] })),
		now
	);
	if (matches.some(match => !match.resolvedAt && match.battle && !match.battle.finishedAt)) return;

	const groups = championship.phase === 'groups';
	const winners: (number | null)[] = [];
	for (const match of matches) {
		if (match.resolvedAt || !match.battle || match.leftClanId === null || match.rightClanId === null) {
			winners.push(match.winnerClanId);
			continue;
		}
		const { leftScore, rightScore } = match.battle;
		const sides = [
			{ clanId: match.leftClanId, own: leftScore, opposing: rightScore },
			{ clanId: match.rightClanId, own: rightScore, opposing: leftScore }
		];
		// The final phases have no draws: level on points, one clan goes through by lot.
		const winner =
			leftScore === rightScore
				? groups
					? null
					: sides[Math.random() < 0.5 ? 0 : 1].clanId
				: sides[leftScore > rightScore ? 0 : 1].clanId;
		if (groups) {
			for (const side of sides) {
				await tx.clanChampionshipEntry.updateMany({
					where: { championshipId: id, clanId: side.clanId },
					data: {
						points: { increment: clanChampionshipPoints(side.own, side.opposing) },
						wins: { increment: side.own > side.opposing ? 1 : 0 },
						draws: { increment: side.own === side.opposing ? 1 : 0 },
						losses: { increment: side.own < side.opposing ? 1 : 0 },
						scoreFor: { increment: side.own },
						scoreAgainst: { increment: side.opposing }
					}
				});
			}
		}
		await tx.clanChampionshipMatch.update({ where: { id: match.id }, data: { winnerClanId: winner, resolvedAt: now } });
		winners.push(winner);
	}

	// The clans rest between rounds: the next battles start two days after these ones did, at the same hour.
	const ends = matches.flatMap(match => (match.battle ? [match.battle.endAt.getTime()] : []));
	const start = nextClanChampionshipRoundStart(ends.length > 0 ? new Date(Math.max(...ends)) : null, now);
	if (groups && championship.round < CLAN_CHAMPIONSHIP_GROUP_ROUNDS) {
		await openGroupRound(tx, id, championship.round + 1, now, start);
		return;
	}
	let ties: ClanChampionshipTie[];
	if (groups) {
		const entries = await tx.clanChampionshipEntry.findMany({ where: { championshipId: id }, orderBy: { id: 'asc' } });
		const groupMatches = await tx.clanChampionshipMatch.findMany({
			where: { championshipId: id, round: { lte: CLAN_CHAMPIONSHIP_GROUP_ROUNDS } }
		});
		ties = clanChampionshipBracket(
			rankClanChampionship(withOpponentPoints(entries, groupMatches)).map(entry => entry.clanId)
		);
	} else if (matches.length > 1) {
		ties = nextClanChampionshipTies(winners);
	} else {
		await finish(tx, id, now, winners[0] ?? null);
		const placements = await awardClanChampionshipPrizes(tx, id, championship.startAt);
		await publishClanChampionshipNews(tx, id, clanChampionshipPodium(placements), now);
		return;
	}
	// Only the bracket's last tie is the final (a group round with a single battle is not): it gets its own board.
	const final = clanChampionshipStage(ties.length) === 'final';
	const nextThemes = roundThemes('finals', championship.round + 1, battleCount(ties), final);
	await openTies(tx, id, championship.round + 1, ties, now, nextThemes, start);
	await tx.clanChampionship.update({ where: { id }, data: { phase: 'finals', round: championship.round + 1 } });
}

/** Adds the strength of the rivals met to every group entry, which breaks ties after the points. */
function withOpponentPoints<T extends { clanId: number; points: number }>(
	entries: T[],
	groupMatches: { leftClanId: number | null; rightClanId: number | null; resolvedAt: Date | null }[]
): (T & { opponentPoints: number })[] {
	const strength = clanChampionshipOpponentPoints(
		entries,
		groupMatches.map(match => ({
			leftClanId: match.leftClanId,
			rightClanId: match.rightClanId,
			played: match.resolvedAt !== null
		}))
	);
	return entries.map(entry => ({ ...entry, opponentPoints: strength.get(entry.clanId) ?? 0 }));
}

/** Scheduled: opens the edition whose registration has begun and moves the running ones forward. */
export async function advanceClanChampionships(): Promise<void> {
	const now = new Date();
	const window = openClanChampionshipWindow(now);
	if (window) {
		await prisma.clanChampionship.upsert({
			where: { startAt: window.startAt },
			update: {},
			create: { ...window, predictionCost: CDC_STAKE }
		});
	}
	const running = await prisma.clanChampionship.findMany({ where: { finishedAt: null }, select: { id: true } });
	for (const { id } of running) {
		await prisma.$transaction(tx => advanceClanChampionship(tx, id, new Date()), TRANSACTION);
	}
}

/** Who may register a clan: its leader, its officers and the members who hold any right in it. */
async function viewerClan(userId: string) {
	const member = await prisma.clanMember.findUnique({
		where: { userId },
		select: { clanId: true, rights: true, officer: true, clan: { select: { leaderId: true } } }
	});
	if (!member) return null;
	return {
		clanId: member.clanId,
		officer: member.clan.leaderId === userId || member.officer || member.rights.length > 0
	};
}

const registrationOpen = (championship: { phase: string; registrationAt: Date; registrationEndAt: Date }, now: Date) =>
	championship.phase === 'registration' && championship.registrationAt <= now && now < championship.registrationEndAt;

/** The latest championship: its table, its rounds and what the viewer can do in it. */
export async function getClanChampionship(req: FastifyRequest, reply: FastifyReply) {
	const now = new Date();
	const championship = await prisma.clanChampionship.findFirst({
		orderBy: { startAt: 'desc' },
		include: {
			entries: { orderBy: { id: 'asc' }, include: { clan: { select: { name: true } } } },
			matches: { orderBy: [{ round: 'asc' }, { slot: 'asc' }], include: { battle: true } }
		}
	});
	const overview: ClanChampionshipOverview = {
		championship: null,
		visible: false,
		nextRegistrationAt: nextClanChampionshipWindow(now).registrationAt.toISOString()
	};
	if (!championship) return reply.send(overview);

	const names = new Map(championship.entries.map(entry => [entry.clanId, entry.clan.name]));
	const clan = (clanId: number | null) => (clanId === null ? null : { clanId, name: names.get(clanId) ?? '?' });
	const viewer = await viewerClan(req.user.id);
	const registered = !!viewer && names.has(viewer.clanId);

	const matches: ClanChampionshipMatchView[] = championship.matches.map(match => ({
		id: match.id,
		round: match.round,
		slot: match.slot,
		left: clan(match.leftClanId),
		right: clan(match.rightClanId),
		battleId: match.battleId,
		leftScore: match.battle?.leftScore ?? null,
		rightScore: match.battle?.rightScore ?? null,
		status: !match.battle
			? 'bye'
			: match.battle.finishedAt
				? 'finished'
				: now < match.battle.startAt
					? 'scheduled'
					: 'active',
		winnerClanId: match.winnerClanId
	}));
	const view: ClanChampionshipView = {
		id: championship.id,
		phase: championship.phase as ClanChampionshipPhase,
		round: championship.round,
		groupRounds: CLAN_CHAMPIONSHIP_GROUP_ROUNDS,
		registrationAt: championship.registrationAt.toISOString(),
		registrationEndAt: championship.registrationEndAt.toISOString(),
		startAt: championship.startAt.toISOString(),
		serverTime: now.toISOString(),
		standings: rankClanChampionship(
			withOpponentPoints(
				championship.entries,
				championship.matches.filter(match => match.round <= CLAN_CHAMPIONSHIP_GROUP_ROUNDS)
			)
		).map(entry => ({
			clanId: entry.clanId,
			name: entry.clan.name,
			points: entry.points,
			wins: entry.wins,
			draws: entry.draws,
			losses: entry.losses,
			byes: entry.byes,
			scoreFor: entry.scoreFor,
			scoreAgainst: entry.scoreAgainst,
			opponentPoints: entry.opponentPoints,
			played: entry.wins + entry.draws + entry.losses
		})),
		matches,
		champion: clan(championship.championClanId),
		viewer: {
			clanId: viewer?.clanId ?? null,
			registered,
			canRegister: !!viewer?.officer && !registered && registrationOpen(championship, now)
		}
	};
	return reply.send({
		...overview,
		championship: view,
		visible: isClanChampionshipShown(championship.finishedAt, now)
	});
}

/** Registers the viewer's clan in the championship whose registration is open. */
export async function registerClanChampionship(req: FastifyRequest, reply: FastifyReply) {
	const viewer = await viewerClan(req.user.id);
	if (!viewer) throw new ExpectedError('clanChampionship.noClan');
	if (!viewer.officer) throw new ExpectedError('clanChampionship.noRight');
	await prisma.$transaction(async tx => {
		const [championship] = await tx.$queryRaw<
			Pick<ClanChampionship, 'id' | 'phase' | 'registrationAt' | 'registrationEndAt'>[]
		>`SELECT "id", "phase", "registrationAt", "registrationEndAt"
			FROM "ClanChampionship" ORDER BY "startAt" DESC LIMIT 1 FOR UPDATE`;
		if (!championship || !registrationOpen(championship, new Date())) {
			throw new ExpectedError('clanChampionship.closed');
		}
		await tx.clanChampionshipEntry.createMany({
			data: { championshipId: championship.id, clanId: viewer.clanId },
			skipDuplicates: true
		});
	}, TRANSACTION);
	return getClanChampionship(req, reply);
}
