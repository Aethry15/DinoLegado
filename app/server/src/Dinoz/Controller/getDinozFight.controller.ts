import type { Prisma } from '../../../../prisma/index.js';
import { assertFreeForWorld } from '../../Clan/Service/championshipOccupation.js';
import { prisma } from '../../prisma.js';

export async function getDinozFightDataRequest(
	dinozId: number,
	userId: string,
	db: Pick<Prisma.TransactionClient, 'user' | 'dinoz'> = prisma,
	readOnly = false
) {
	const user = await getDinozGroupsFightDataRequest([dinozId], userId, db);

	if (!readOnly && user?.dinoz.length) {
		await assertFreeForWorld({ id: { in: user.dinoz.map(member => member.id) } }, db);
	}
	return user;
}

/** Fight data of several groups of the account, all in the same list. It checks nothing: it only reads. */
export function getDinozGroupsFightDataRequest(
	leaderIds: readonly number[],
	userId: string,
	db: Pick<Prisma.TransactionClient, 'user'> = prisma
) {
	const ids = [...leaderIds];
	return db.user.findUnique({
		where: { id: userId },
		select: {
			id: true,
			name: true,
			monislDungeonCompletions: { select: { dungeonId: true } },
			wallets: {
				where: { type: 'GOLD' },
				select: { amount: true }
			},
			items: { select: { itemId: true, quantity: true } },
			rewards: { select: { rewardId: true } },
			scenarios: { select: { scenarioKey: true, progression: true, tracking: true, updatedAt: true } },
			ranking: { select: { dinozCount: true, points: true } },
			ingredients: { select: { ingredientId: true, quantity: true } },
			teacher: true,
			cooker: true,
			clanId: true,
			dinoz: {
				select: {
					id: true,
					display: true,
					userId: true,
					name: true,
					level: true,
					life: true,
					maxLife: true,
					clanEggRank: true,
					experience: true,
					nbrUpFire: true,
					nbrUpWood: true,
					state: true,
					nbrUpWater: true,
					nbrUpLightning: true,
					nbrUpAir: true,
					placeId: true,
					leaderId: true,
					canRename: true,
					fight: true,
					items: { select: { itemId: true } },
					skills: {
						select: { skillId: true },
						where: { state: { equals: true } }
					},
					status: { select: { statusId: true } },
					catches: { select: { id: true, hp: true, monsterId: true } },
					missions: true,
					concentration: {
						select: {
							dinozId: true,
							sessionId: true
						}
					}
				},
				where: {
					OR: [{ id: { in: ids } }, { leaderId: { in: ids } }]
				}
			}
		}
	});
}
