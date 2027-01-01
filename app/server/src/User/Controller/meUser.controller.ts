import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import { GameEvent } from '@dinorpg/core/models/game/gameEvents.js';
import { GAME_RULES_VERSION } from '@dinorpg/core/models/game/gameRules.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { getMaxXp, orderDinozList } from '@dinorpg/core/utils/dinozUtils.js';
import { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState, GameLogType, type MoneyType } from '../../../../prisma/index.js';
import { activeChampionshipSlot } from '../../Clan/Service/championshipOccupation.js';
import { getUserMaxDinoz } from '../../Dinoz/Controller/getActiveDinoz.js';
import { claimPendingDojoPrizes } from '../../Dojo/Service/pendingDojoPrize.service.js';
import { claimAnniversaryCandles } from '../../Events/Service/anniversaryCandles.service.js';
import { claimChristmasDailyTicket } from '../../Events/Service/christmasDailyTicket.service.js';
import { getEventEdition } from '../../Events/Service/eventTracking.service.js';
import { getActiveGameEvents } from '../../GameEvent/Service/gameEvent.service.js';
import { safeCreateGameLog } from '../../Gamelog/Controller/gamelog.controller.js';
import { settleUserMines } from '../../Mine/Service/mineSettlement.js';
import { prisma } from '../../prisma.js';
import { incrementUserStat } from '../../Stats/stats.service.js';
import { isSameDay } from '../../utils/dateHelpers.js';
import { calculatePlayerCompletion } from '../../utils/user/calculatePlayerCompletion.js';
import { claimDailyTicket } from '../Service/dailyTicket.service.js';

/** Pone la cuenta al día: jornadas de la mina, billetes, premios pendientes y, una vez al día, el reinicio diario. */
async function settleVisit(req: FastifyRequest, userId: string) {
	let connectedAt = new Date();
	const firstToday = await prisma.$transaction(async tx => {
		// Serialize the date check, inventory increment and lastLogin write for this account.
		await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
		const [clock] = await tx.$queryRaw<{ at: Date }[]>`SELECT clock_timestamp() AS at`;
		connectedAt = clock.at;
		// Jornadas de la mina terminadas: antes del reinicio diario, para que un Dino que acaba de salir
		// reciba las acciones de hoy y uno que sigue dentro no las reciba.
		await settleUserMines(tx, userId, connectedAt);
		const user = await tx.user.findUnique({
			where: { id: userId },
			select: { name: true, lastLogin: true, matelasseur: true }
		});
		if (!user) {
			return null;
		}
		await claimDailyTicket(tx, userId, connectedAt);
		await claimChristmasDailyTicket(tx, userId, connectedAt);
		await claimAnniversaryCandles(tx, userId, connectedAt, true);
		await claimPendingDojoPrizes(tx, userId);
		const isFirstLoginToday = connectedAt >= user.lastLogin && !isSameDay(connectedAt, user.lastLogin);
		if (!isFirstLoginToday) {
			return null;
		}
		const roster = await tx.dinoz.findMany({
			where: { userId },
			select: {
				id: true,
				life: true,
				maxLife: true,
				remaining: true,
				state: true,
				items: { select: { itemId: true } }
			}
		});
		// Update completion
		const completion = await calculatePlayerCompletion(userId, tx);
		await tx.ranking.upsert({
			where: { userId },
			update: { completion },
			create: { userId, completion }
		});
		// Update stat
		await incrementUserStat(StatTracking.P_DAYS, userId, 1, tx);
		// Give firecrackers during the Bastille Day event (14 Juillet)
		const isBastilleDayActive = getActiveGameEvents(connectedAt).some(event => event.event === GameEvent.BASTILLE_DAY);
		if (isBastilleDayActive) {
			const edition = getEventEdition(connectedAt);
			const tracking = await tx.userEventTracking.findUnique({
				where: {
					eventId_edition_userId: {
						eventId: GameEvent.BASTILLE_DAY,
						edition,
						userId
					}
				}
			});
			const isFirstLogin = !tracking;
			const firecrackersToGive = isFirstLogin ? 6 : 2;

			await tx.userEventTracking.upsert({
				where: {
					eventId_edition_userId: {
						eventId: GameEvent.BASTILLE_DAY,
						edition,
						userId
					}
				},
				create: {
					eventId: GameEvent.BASTILLE_DAY,
					edition,
					userId,
					daily: firecrackersToGive,
					total: firecrackersToGive
				},
				update: {
					daily: firecrackersToGive,
					total: { increment: firecrackersToGive }
				}
			});

			await tx.userItems.upsert({
				where: {
					itemId_userId: {
						userId,
						itemId: Item.FIRE_CRACKER
					}
				},
				create: {
					userId,
					itemId: Item.FIRE_CRACKER,
					quantity: firecrackersToGive
				},
				update: {
					quantity: { increment: firecrackersToGive }
				}
			});

			await tx.notification.create({
				data: {
					userId,
					type: NotificationType.BASTILLE_DAY_REWARD,
					content: [
						{
							rewardType: 'item',
							value: Item.FIRE_CRACKER,
							quantity: firecrackersToGive
						}
					]
				}
			});
		}
		// Tik bracelet regen (& alive)
		const dinozWithTikBracelet = roster.filter(d => d.life > 0 && d.items.some(i => i.itemId === Item.TIK_BRACELET));
		for (const d of dinozWithTikBracelet) {
			const newHp = Math.min(d.life + 10, d.maxLife);
			await tx.dinoz.updateMany({
				where: { id: d.id, clanBattles: { none: activeChampionshipSlot() } },
				data: { life: newHp }
			});
		}
		// Las acciones del día, sin quitar las que ya tenía guardadas. Las de un Dino en la mina las gasta su jornada.
		for (const d of roster) {
			if (d.state === DinozState.mining) continue;
			const remaining = Math.max(d.remaining, user.matelasseur ? 4 : 3);
			await tx.dinoz.update({
				where: { id: d.id },
				data: { remaining }
			});
		}
		await tx.user.update({
			where: { id: userId },
			data: { lastLogin: connectedAt }
		});
		return user;
	});
	if (firstToday) {
		void safeCreateGameLog(
			{
				type: GameLogType.PlayerConnected,
				userId,
				userNameSnapshot: firstToday.name,
				metadata: {
					ip: req.ip,
					userAgent: req.headers['user-agent'] ?? null,
					deviceId: (req as FastifyRequest & { deviceId?: string }).deviceId ?? null,
					connectedAt: connectedAt.toISOString()
				}
			},
			req.log
		);
	}
}

const walletAmounts = (wallets: { type: MoneyType; amount: number }[]) => ({
	gold: wallets.find(w => w.type === 'GOLD')?.amount ?? 0,
	treasureTicket: wallets.find(w => w.type === 'TREASURE_TICKET')?.amount ?? 0
});

/** Solo el oro y los boletos del tesoro. Antes pone la cuenta al día, igual que `meUser`. */
export async function walletUser(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	await settleVisit(req, userId);
	const wallets = await prisma.userWallet.findMany({
		where: { userId, type: { in: ['GOLD', 'TREASURE_TICKET'] } },
		select: { type: true, amount: true }
	});
	return reply.send(walletAmounts(wallets));
}

export async function meUser(req: FastifyRequest, reply: FastifyReply, _officialClock = false) {
	try {
		const userId = req.user.id;
		if (!userId) return reply.code(401).send({ message: 'Authentication required' });
		await settleVisit(req, userId);
		const user = await prisma.user.findUnique({
			where: { id: userId },
			select: {
				id: true,
				name: true,
				role: true,
				clanId: true,
				dojo: {
					select: {
						id: true
					}
				},
				priest: true,
				shopKeeper: true,
				leader: true,
				messie: true,
				dinoz: {
					select: {
						id: true,
						leaderId: true,
						display: true,
						name: true,
						life: true,
						maxLife: true,
						experience: true,
						placeId: true,
						level: true,
						order: true,
						raceId: true,
						state: true,
						nbrUpFire: true,
						nbrUpWood: true,
						nbrUpWater: true,
						nbrUpLightning: true,
						nbrUpAir: true,
						remaining: true,
						fight: true,
						gather: true,
						items: { select: { itemId: true } },
						status: { select: { statusId: true } },
						skills: { select: { skillId: true, state: true } },
						followers: { select: { id: true, fight: true, remaining: true, gather: true, name: true } }
					}
				},
				wallets: {
					where: { type: { in: ['GOLD', 'TREASURE_TICKET'] } },
					select: { type: true, amount: true }
				},
				rewards: true,
				discoveredSkills: true,
				keepSeedReincarnationCount: true,
				classicReincarnationCount: true,
				gameRulesAcceptedVersion: true,
				gameRulesAcceptedAt: true
			}
		});
		if (!user) {
			throw new ExpectedError('userNotFound', {
				statusCode: 404,
				params: {
					userId
				}
			});
		}
		const maxDinoz = getUserMaxDinoz({
			leader: user.leader,
			messie: user.messie
		});
		return reply.send({
			id: user.id,
			name: user.name,
			role: req.user.role,
			clanId: user.clanId,
			dojoId: user.dojo?.id ?? null,
			...walletAmounts(user.wallets),
			maxDinoz,
			priest: user.priest,
			shopKeeper: user.shopKeeper,
			dinoz: orderDinozList(
				user.dinoz.map(dinoz => ({
					...dinoz,
					maxExperience: getMaxXp(dinoz)
				}))
			),
			rewards: user.rewards.map(reward => reward.rewardId),
			discoveredSkills: user.discoveredSkills,
			keepSeedReincarnationCount: user.keepSeedReincarnationCount,
			classicReincarnationCount: user.classicReincarnationCount,
			gameRules: {
				currentVersion: GAME_RULES_VERSION,
				acceptedVersion: user.gameRulesAcceptedVersion,
				acceptedAt: user.gameRulesAcceptedAt?.toISOString() ?? null,
				required: user.gameRulesAcceptedVersion !== GAME_RULES_VERSION
			}
		});
	} catch (err) {
		req.log.error(err);
		return reply.code(500).send({ message: 'Internal Server Error' });
	}
}
