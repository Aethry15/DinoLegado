import { ingredientKeeperSelect } from '../../Inventory/ingredientCapacity.js';
import { prisma } from '../../prisma.js';

export async function getDinozGatherData(dinozId: number, userId: string) {
	const user = await prisma.user.findUnique({
		where: { id: userId },
		select: {
			...ingredientKeeperSelect,
			id: true,
			wallets: {
				where: { type: 'GOLD' },
				select: { amount: true }
			},
			//dailyGridRewards: true,
			items: { select: { id: true, itemId: true, quantity: true } },
			rewards: { select: { rewardId: true } },
			ingredients: true,
			// Needed by gather conditions such as the Nimbao laboratory: scenario(nimbao,41).
			scenarios: { select: { scenarioKey: true, progression: true, tracking: true, updatedAt: true } },
			//quests: { select: { questId: true, progression: true } },
			ranking: { select: { dinozCount: true, points: true } },
			dinoz: {
				select: {
					id: true,
					placeId: true,
					level: true,
					life: true,
					state: true,
					items: { select: { itemId: true } },
					gather: true,
					user: {},
					skills: { select: { skillId: true } },
					status: { select: { statusId: true } }
					//missions: { select: { missionId: true, isFinished: true } }
				},
				where: { id: dinozId }
			}
		}
	});

	return user;
}
