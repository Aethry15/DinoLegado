import { defaultConditionKeyMaps } from '@dinorpg/core/models/conditions/defaultConditionKeyMaps.js';
import type { DigResponse, DigReward } from '@dinorpg/core/models/dinoz/digTreasure.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import { STAR_SCENARIO_STEPS } from '@dinorpg/core/models/scenarios/data/starScenario.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { FastifyReply, FastifyRequest } from 'fastify';

import { MoneyType, type Prisma } from '../../../../prisma/index.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { advanceDinozMissionOnDig } from '../../Mission/Controller/mission.progress.js';
import { prisma } from '../../prisma.js';
import { setUserScenarioProgression } from '../../Scenario/Controller/scenarioProgress.controller.js';
import { advanceStarScenarioWithRewardTx } from '../../Scenario/Controller/starScenario.controller.js';
import { incrementUserStat } from '../../Stats/stats.service.js';
import { addMoney } from '../../User/Controller/money.controller.js';
import { buildConditionContext } from '../../utils/conditions/buildConditionContext.js';
import { checkCondition } from '../../utils/conditions/checkCondition.js';
import { withUserGameplayLock } from '../../utils/database/userGameplayLock.js';
import { assertDinozNotConcentrating } from '../Controller/concentrationDinoz.controller.js';
import { digTreasures } from '../Controller/digTreasures.controller.js';
import { addStatusToDinoz, removeStatusFromDinoz } from '../Controller/dinozStatus.controller.js';

function hasStatus(statusIds: Set<number>, statusId: DinozStatusId) {
	return statusIds.has(statusId);
}

function getRandomGold(min = 0, max = 1000) {
	return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function applyDigReward(userId: string, dinozId: number, reward: DigReward) {
	switch (reward.type) {
		case 'status':
			await addStatusToDinoz(dinozId, reward.statusId);
			return reward;
		case 'item':
			await addItemToInventory(userId, reward.itemId, reward.quantity);
			return reward;
		case 'scenario':
			await prisma.$transaction(tx =>
				setUserScenarioProgression(tx, {
					userId,
					scenarioKey: reward.scenarioKey,
					progression: reward.progression
				})
			);
			return reward;
	}
}

async function breakShovel(
	dinozId: number,
	statusIds: Set<number>,
	db: Pick<Prisma.TransactionClient, 'dinozStatus'> = prisma
): Promise<boolean> {
	if (hasStatus(statusIds, DinozStatusId.SHOVEL)) {
		await removeStatusFromDinoz(dinozId, DinozStatusId.SHOVEL, db);
		await addStatusToDinoz(dinozId, DinozStatusId.BROKEN_SHOVEL, db);
		return true;
	}
	if (hasStatus(statusIds, DinozStatusId.ENHANCED_SHOVEL)) {
		const shouldBreak = Math.random() < 0.25;
		if (shouldBreak) {
			await removeStatusFromDinoz(dinozId, DinozStatusId.ENHANCED_SHOVEL, db);
			await addStatusToDinoz(dinozId, DinozStatusId.BROKEN_ENHANCED_SHOVEL, db);
			return true;
		}
	}
	return false;
}

/** The dig the Dinoz's current mission asks for at this place, if any. It uses up the shovel like any other. */
function digForMission(
	userId: string,
	dinoz: { id: number; placeId: number },
	statusIds: Set<number>
): Promise<DigResponse | null> {
	return prisma.$transaction(async tx => {
		const found = await advanceDinozMissionOnDig(tx, { dinozId: dinoz.id, place: dinoz.placeId });
		if (!found) return null;
		if (await breakShovel(dinoz.id, statusIds, tx)) {
			await incrementUserStat(StatTracking.BROKEN_SHOVEL, userId, 1, tx);
		}
		return { treasureId: null, rewards: [{ type: 'mission', messageKey: found.messageKey }] };
	});
}

export async function digWithDinoz(userId: string, dinozId: number): Promise<DigResponse> {
	const player = await prisma.user.findUnique({
		where: { id: userId },
		select: {
			id: true,
			ranking: {
				select: {
					dinozCount: true,
					points: true
				}
			},
			items: {
				select: {
					itemId: true,
					quantity: true
				}
			},
			ingredients: {
				select: {
					ingredientId: true,
					quantity: true
				}
			},
			rewards: {
				select: {
					rewardId: true
				}
			},
			scenarios: {
				select: {
					scenarioKey: true,
					progression: true,
					tracking: true
				}
			},
			wallets: {
				where: {
					type: MoneyType.GOLD
				},
				select: {
					amount: true
				}
			},
			dinoz: {
				select: {
					id: true,
					level: true,
					life: true,
					placeId: true,
					raceId: true,
					state: true,
					status: {
						select: {
							statusId: true
						}
					},
					skills: {
						select: {
							skillId: true
						}
					},
					items: {
						select: {
							itemId: true
						}
					}
				}
			}
		}
	});
	if (!player) {
		throw new ExpectedError(`User ${userId} not found`);
	}
	const activeDinoz = player.dinoz.find(dinoz => dinoz.id === dinozId);
	if (!activeDinoz) {
		throw new ExpectedError(`Dinoz ${dinozId} not found`);
	}
	await assertDinozNotConcentrating(dinozId);
	if (activeDinoz.state !== null) {
		throw new ExpectedError('Dinoz is unavailable');
	}
	const statusIds = new Set(activeDinoz.status.map(status => status.statusId));
	if (!hasStatus(statusIds, DinozStatusId.SHOVEL) && !hasStatus(statusIds, DinozStatusId.ENHANCED_SHOVEL)) {
		throw new ExpectedError(`Dinoz ${dinozId} cannot dig`);
	}
	if (activeDinoz.life <= 0) {
		throw new ExpectedError('dead');
	}
	const conditionContext = buildConditionContext(player, dinozId, defaultConditionKeyMaps);
	const treasure = digTreasures.find(entry => {
		if (entry.place !== activeDinoz.placeId) return false;
		if (!entry.cond) return true;
		return checkCondition(entry.cond, conditionContext);
	});
	// Lo que pide una búsqueda sale antes que lo de la misión: con otra pala se consigue lo que falte, y nada se pierde.
	if (!treasure) {
		const missionDig = await digForMission(userId, activeDinoz, statusIds);
		if (missionDig) return missionDig;
	}
	// En las Minas de Coral solo se excava si una búsqueda manda hacerlo (fragmento del medallón).
	if (!treasure && activeDinoz.placeId === PlaceEnum.MINES_DE_CORAIL) {
		throw new ExpectedError('shovelMine');
	}
	// Al no recuerda el lugar. La primera excavación ordinaria libre de otros objetivos da el robot.
	if (!treasure && player.scenarios.some(s => s.scenarioKey === 'joujou' && s.progression === 11)) {
		return prisma.$transaction(async tx => {
			const claimed = await tx.userScenario.updateMany({
				where: { userId, scenarioKey: 'joujou', progression: 11 },
				data: { progression: 12 }
			});
			if (claimed.count !== 1) throw new ExpectedError('dialogNotAvailable');
			if (await breakShovel(activeDinoz.id, statusIds, tx)) {
				await incrementUserStat(StatTracking.BROKEN_SHOVEL, userId, 1, tx);
			}
			return {
				treasureId: 'joujou_robot',
				rewards: [
					{
						type: 'scenario' as const,
						scenarioKey: 'joujou',
						progression: 12,
						messageKey: 'scenarios.joujou.texts.robot'
					}
				]
			};
		});
	}
	if (treasure?.id === 'fourth_star') {
		return prisma.$transaction(async tx => {
			const claimed = await advanceStarScenarioWithRewardTx(tx, {
				userId,
				expectedProgression: STAR_SCENARIO_STEPS.DIG,
				nextProgression: STAR_SCENARIO_STEPS.SKULLY
			});
			if (!claimed) throw new ExpectedError('dialogNotAvailable');
			if (await breakShovel(activeDinoz.id, statusIds, tx)) {
				await incrementUserStat(StatTracking.BROKEN_SHOVEL, userId, 1, tx);
			}
			return { treasureId: treasure.id, rewards: treasure.rewards };
		});
	}
	return prisma.$transaction(async () => {
		const rewards: DigResponse['rewards'] = [];
		if (treasure) {
			for (const reward of treasure.rewards) {
				rewards.push(await applyDigReward(player.id, activeDinoz.id, reward));
			}
		} else if (activeDinoz.placeId !== PlaceEnum.FORGES_DU_GTC) {
			const gold = getRandomGold();
			await addMoney(player.id, gold);
			rewards.push({ type: 'gold', amount: gold });
		}
		const shovelBroken = await breakShovel(activeDinoz.id, statusIds);
		if (shovelBroken) {
			await incrementUserStat(StatTracking.BROKEN_SHOVEL, player.id, 1);
		}
		return {
			treasureId: treasure?.id ?? null,
			rewards
		};
	});
}

type DigWithDinozRequest = FastifyRequest<{
	Params: {
		id: number;
	};
}>;

export async function digWithDinozHandler(req: DigWithDinozRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const dinozId = req.params.id;
	return withUserGameplayLock(userId, async () => {
		await assertNoActiveMtDungeon(userId, [dinozId]);
		const result = await digWithDinoz(userId, dinozId);
		return reply.send(result);
	});
}
