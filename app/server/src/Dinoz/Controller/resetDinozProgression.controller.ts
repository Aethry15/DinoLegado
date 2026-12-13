import { CLAN_EGG_DEMON_RANKS, clanEggLifeBonus } from '@dinorpg/core/models/clan/clanEgg.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { getRace } from '@dinorpg/core/utils/dinozUtils.js';

import type { Prisma } from '../../../../prisma/index.js';
import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { removeItemFromDinoz } from '../../Inventory/Controller/removeItemFromDinoz.controller.js';
import { computeUSkillsForUser } from '../../Level/Controller/applySkillEffect.controller.js';
import { updatePoints } from '../../Ranking/Controller/updatePoints.js';
import { reincarnateDinoz } from '../../utils/dinoz/level.mapper.js';
import { applySkillToDinoz } from '../../utils/dinoz/skillParser.js';
import {
	addMultipleUnlockableSkills,
	removeAllSkillFromDinoz,
	removeAllUnlockableSkillsFromDinoz
} from './addMultipleSkill.controller.js';
import { addSkillToDinoz } from './addSkillToDinoz.controller.js';
import { addStatusToDinoz, removeAllStatusFromDinoz } from './dinozStatus.controller.js';
import { getDinozToReincarnate, removeAllMissionsFromDinoz } from './getDinozToReincarnate.controller.js';
import { updateDinoz } from './updateDinoz.controller.js';

type DinozToReset = NonNullable<Awaited<ReturnType<typeof getDinozToReincarnate>>>;

export async function resetDinozProgressionTx(
	tx: Prisma.TransactionClient,
	dinoz: DinozToReset,
	options: { keepSeed: boolean; statuses: DinozStatusId[]; retainedSkillId?: Skill; bonusPoints?: number; xp?: number }
) {
	const race = getRace(dinoz.raceId);
	const freshDinoz = reincarnateDinoz(
		race,
		dinoz.display,
		options.keepSeed,
		dinoz.seed,
		clanEggLifeBonus(dinoz.clanEggRank),
		CLAN_EGG_DEMON_RANKS.some(rank => rank === dinoz.clanEggRank) && race.isDemon,
		options.bonusPoints
	);
	const retainedSkill = options.retainedSkillId === undefined ? undefined : skillList[options.retainedSkillId];
	const passiveStats = retainedSkill?.effects
		? applySkillToDinoz(retainedSkill.effects, { id: dinoz.id, ...freshDinoz })
		: {};

	for (const item of dinoz.items) {
		await removeItemFromDinoz(dinoz.id, item.itemId, tx);
		await addItemToInventory(dinoz.userId, item.itemId, 1, tx);
	}
	await updateDinoz(
		dinoz.id,
		{
			...freshDinoz,
			...passiveStats,
			experience: options.xp ?? freshDinoz.experience,
			renaissanceAuthorizedFor: null,
			leader: { disconnect: true },
			followers: { set: [] }
		},
		tx
	);
	await removeAllSkillFromDinoz(dinoz.id, tx);
	await removeAllStatusFromDinoz(dinoz.id, tx);
	await removeAllMissionsFromDinoz(dinoz.id, tx);
	await removeAllUnlockableSkillsFromDinoz(dinoz.id, tx);

	const skillIds = new Set(race.skillId ?? []);
	if (retainedSkill) skillIds.add(retainedSkill.id);
	for (const skillId of skillIds) await addSkillToDinoz(dinoz.id, skillId, true, tx);
	if (retainedSkill) {
		const unlockables = Object.values(skillList)
			.filter(
				skill =>
					!skillIds.has(skill.id) &&
					skill.unlockedFrom?.includes(retainedSkill.id) &&
					skill.unlockedFrom.every(required => skillIds.has(required)) &&
					(!skill.raceId || skill.raceId.includes(dinoz.raceId))
			)
			.map(skill => ({ dinozId: dinoz.id, skillId: skill.id }));
		if (unlockables.length > 0) await addMultipleUnlockableSkills(unlockables, tx);
	}
	for (const status of options.statuses) await addStatusToDinoz(dinoz.id, status, tx);
	await updatePoints(dinoz.userId, -dinoz.level, tx);
	await computeUSkillsForUser(dinoz.userId, tx);
}
