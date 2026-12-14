import { skillList } from '@dinorpg/core/models/skills/skillList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { addMultipleUnlockableSkills } from '../../Dinoz/Controller/addMultipleSkill.controller.js';
import { prisma } from '../../prisma.js';

type UnlockSkillsDb = Pick<typeof prisma, 'dinoz' | 'dinozSkillsUnlockable'>;

/**
 * Tras recibir una competencia fuera de la subida de nivel (p. ej. Invocador, que enseña un NPC),
 * desbloquea las competencias que dependían de ella y cuyos otros requisitos el Dino ya tiene,
 * igual que hace learnSkill al aprender una competencia.
 */
export async function unlockSkillsFrom(dinozId: number, skillId: number, db: UnlockSkillsDb = prisma) {
	const dinoz = await db.dinoz.findUnique({
		where: { id: dinozId },
		select: {
			raceId: true,
			skills: { select: { skillId: true } },
			unlockableSkills: { select: { skillId: true } }
		}
	});
	if (!dinoz) {
		throw new ExpectedError('dinozNotFound', { params: { id: dinozId } });
	}
	const owned = new Set(dinoz.skills.map(skill => skill.skillId));
	const alreadyUnlockable = new Set(dinoz.unlockableSkills.map(skill => skill.skillId));
	const newUnlockableSkills = Object.values(skillList)
		.filter(skill => skill.unlockedFrom?.includes(skillId))
		.filter(skill => skill.unlockedFrom?.every(id => owned.has(id)))
		.filter(skill => !skill.raceId || skill.raceId.includes(dinoz.raceId))
		.filter(skill => !owned.has(skill.id) && !alreadyUnlockable.has(skill.id))
		.map(skill => ({ skillId: skill.id, dinozId }));
	if (newUnlockableSkills.length > 0) {
		await addMultipleUnlockableSkills(newUnlockableSkills, db);
	}
	return newUnlockableSkills.map(skill => skill.skillId);
}
