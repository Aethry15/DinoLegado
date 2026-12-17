import { Item } from '@dinorpg/core/models/items/itemList.js';
import { calculatePvExp, getCombatZoneXpMultiplier, getMaxXp } from '@dinorpg/core/utils/dinozUtils.js';

import { GameLogType, type Prisma, type User } from '../../../prisma/index.js';
import gameConfig from '../config/game.config.js';
import type { DinozToRewardFight } from '../Fight/Service/fight.service.js';
import { createGameLog } from '../Gamelog/Controller/gamelog.controller.js';
import { addMoney } from '../User/Controller/money.controller.js';
import { calculateXPBonus } from '../utils/dinoz/dinozFiche.mapper.js';
import { getRandomNumber } from '../utils/dinoz/displayDinoz.js';

// A defending Dino counts as an ordinary opponent without monster drops or event progress.
export async function rewardDevourerVictory(
	tx: Prisma.TransactionClient,
	user: Pick<User, 'id' | 'teacher'>,
	team: DinozToRewardFight[],
	defenders: { level: number }[],
	goldLost: number
) {
	const teamLevel = team.reduce((sum, d) => sum + d.level, 0);
	let xpEarned = 0;
	let levelUp = false;
	let baseGold = 0;
	let goldWeight = 0;
	for (const d of team) {
		const max = getMaxXp(d);
		const share = d.level / teamLevel;
		const weight = defenders.reduce((sum, f) => sum + share * (4 / (4 + Math.max(0, d.level - f.level))), 0);
		goldWeight += weight * (d.level <= 5 && d.experience >= max ? 0.1 : 1);
		baseGold += (getRandomNumber(0, 36) + 43) * 10;
		if (d.experience >= max) continue;
		const newbieBonus = [15, 10, 6.6, 4.3, 2.5][d.level - 1] ?? 0;
		const baseXp = calculatePvExp(
			10 * weight + newbieBonus * share * defenders.length,
			d.level,
			gameConfig.dinoz.maxLevel,
			gameConfig.dinoz.initialMaxLevel
		);
		const xp = Math.round(calculateXPBonus(d, baseXp, user) * getCombatZoneXpMultiplier(d.placeId));
		if (xp <= 0) continue;
		const updated = await tx.dinoz.update({
			where: { id: d.id, userId: user.id },
			data: { experience: { increment: xp } },
			select: { experience: true }
		});
		xpEarned += xp;
		levelUp ||= updated.experience >= max;
		await createGameLog(
			{
				type: GameLogType.XPEarned,
				userId: user.id,
				dinozId: d.id,
				dinozNameSnapshot: d.name,
				values: [String(xp)],
				metadata: {
					source: 'devourer',
					level: d.level,
					previousExperience: d.experience,
					newExperience: updated.experience
				}
			},
			tx
		);
	}
	// Napodinos de Oro: con uno o más en el grupo el ×10 pasa del 1 % al 5 % (el ×3 sigue en 10 %); no se acumulan.
	const napos = team.some(d => d.items.some(item => item.itemId === Item.GOLDEN_NAPODINO)) ? 1 : 0;
	const roll = getRandomNumber(0, 100) - 4 * napos;
	const multiplier = roll < 1 ? 10 : roll < 11 ? 3 : 1;
	let groupFactor = 1;
	for (let i = 2; i <= team.length; i++) groupFactor -= 0.5 * Math.pow(0.1, i - 2);
	const goldEarned = Math.max(
		0,
		Math.round(baseGold * multiplier * goldWeight * (goldWeight >= 1 ? groupFactor : 1)) - goldLost
	);
	if (goldEarned > 0) await addMoney(user.id, goldEarned, tx);
	return { goldEarned, xpEarned, levelUp };
}
