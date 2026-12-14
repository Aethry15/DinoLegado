import { DinozRace } from '@dinorpg/core/models/dinoz/dinozRace.js';
import { raceList } from '@dinorpg/core/models/dinoz/raceList.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import gameConfig from '../../config/game.config.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { generateDinozDisplay, getRandomNumber } from '../../utils/dinoz/displayDinoz.js';

type DinozShopEntry = {
	id: string;
	race: number;
	display: string;
};

function formatDinozShop(
	rows: {
		id: number;
		raceId: number;
		display: string;
	}[]
): DinozShopEntry[] {
	return rows
		.map(row => ({
			id: row.id.toString(),
			race: row.raceId,
			display: row.display
		}))
		.sort((a, b) => Number(a.id) - Number(b.id));
}

const BASE_DINOZ_SHOP_RACES: RaceEnum[] = [
	RaceEnum.WINKS,
	RaceEnum.SIRAIN,
	RaceEnum.CASTIVORE,
	RaceEnum.NUAGOZ,
	RaceEnum.GORILLOZ,
	RaceEnum.WANWAN,
	RaceEnum.PLANAILLE,
	RaceEnum.MOUEFFE,
	RaceEnum.PIGMOU
];

const REWARD_DINOZ_SHOP_RACES: Partial<Record<Reward, RaceEnum>> = {
	[Reward.ROCKY]: RaceEnum.ROCKY,
	[Reward.HIPPO]: RaceEnum.HIPPOCLAMP,
	[Reward.PTEROZ]: RaceEnum.PTEROZ,
	[Reward.QUETZU]: RaceEnum.QUETZU
};

function getTrophyShopRaceIds(rewardIds: readonly number[]): Set<RaceEnum> {
	const raceIds = new Set<RaceEnum>();
	for (const rewardId of rewardIds) {
		const raceId = REWARD_DINOZ_SHOP_RACES[rewardId as Reward];
		if (raceId !== undefined) {
			raceIds.add(raceId);
		}
	}
	return raceIds;
}

export function getAvailableDinozShopRaces(rewardIds: readonly number[]): DinozRace[] {
	return [...BASE_DINOZ_SHOP_RACES, ...getTrophyShopRaceIds(rewardIds)].map(raceId => raceList[raceId]);
}

export async function getOrCreateDinozShop(userId: string): Promise<DinozShopEntry[]> {
	return withUserGameplayTransaction(userId, async tx => {
		const user = await tx.user.findUnique({
			where: {
				id: userId
			},
			select: {
				id: true,
				dinozShop: {
					select: {
						id: true,
						raceId: true,
						display: true
					}
				},
				rewards: {
					select: {
						rewardId: true
					}
				}
			}
		});
		if (!user) {
			throw new ExpectedError(`User ${userId} doesn't exist.`);
		}
		const rewardIds = user.rewards.map(reward => reward.rewardId);
		const stockedRaceIds = new Set(user.dinozShop.map(offer => offer.raceId));
		const racesToAdd = [...getTrophyShopRaceIds(rewardIds)].filter(raceId => !stockedRaceIds.has(raceId));
		if (user.dinozShop.length === 0) {
			const availableRaces = getAvailableDinozShopRaces(rewardIds);
			while (racesToAdd.length < gameConfig.shop.dinozNumber) {
				const randomRace = availableRaces[getRandomNumber(0, availableRaces.length)];
				racesToAdd.push(randomRace.raceId);
			}
		}
		if (racesToAdd.length === 0) {
			return formatDinozShop(user.dinozShop);
		}
		await tx.userDinozShop.createMany({
			data: racesToAdd.map(raceId => ({
				userId,
				raceId,
				display: generateDinozDisplay(raceList[raceId], '0', '0', '0')
			}))
		});
		/*
		 * Read the persisted rows instead of
		 * returning our generated input.
		 *
		 * We therefore return the real DB IDs.
		 */
		const created = await tx.userDinozShop.findMany({
			where: {
				userId
			},
			orderBy: {
				id: 'asc'
			},
			select: {
				id: true,
				raceId: true,
				display: true
			}
		});
		return formatDinozShop(created);
	});
}
