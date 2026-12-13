import type { DinozRenaissanceOffer } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { getRenacerPrice } from '@dinorpg/core/models/game/gameConfig.js';
import { skillList } from '@dinorpg/core/models/skills/skillList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { getLevelXp } from '@dinorpg/core/utils/dinozUtils.js';
import type { FastifyRequest } from 'fastify';

import type { Dinoz, DinozSkills, DinozStatus, Prisma } from '../../../../prisma/index.js';
import { isInChampionshipBattle } from '../../Clan/Service/clanBattle.service.js';
import gameConfig from '../../config/game.config.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { assertDinozNotInActiveTournamentTx } from '../../Market/Helpers/market.helper.js';
import { removeMoney } from '../../User/Controller/money.controller.js';
import { getDinozToReincarnate } from '../Controller/getDinozToReincarnate.controller.js';
import { resetDinozProgressionTx } from '../Controller/resetDinozProgression.controller.js';
import { assertNoDemyomCurseTx } from '../demyomCurseRestriction.js';
import { withDinozGroupGameplayLocks } from './groupGameplayLock.helper.js';

const RENAISSANCE_LEVEL = 80;
const RENAISSANCE_XP = Array.from({ length: 9 }, (_, index) => getLevelXp(index + 1)).reduce((sum, xp) => sum + xp, 0);

type RenaissanceDinoz = Pick<Dinoz, 'state' | 'level' | 'life' | 'renaissanceAuthorizedFor'> & {
	status: Pick<DinozStatus, 'statusId'>[];
	skills: Pick<DinozSkills, 'skillId'>[];
};

function isRenaissanceEnabled() {
	return gameConfig.world.activeFeatures.includes('renaissance');
}

function canRenaissance(userId: string, dinoz: RenaissanceDinoz) {
	return (
		dinoz.level === RENAISSANCE_LEVEL &&
		dinoz.life <= 0 &&
		dinoz.state === null &&
		dinoz.renaissanceAuthorizedFor === userId &&
		!dinoz.status.some(({ statusId }) => statusId === DinozStatusId.RENAISSANCE)
	);
}

export async function authorizeRenaissanceAtVilla(
	tx: Pick<Prisma.TransactionClient, 'dinoz'>,
	userId: string,
	dinozId: number
) {
	if (!isRenaissanceEnabled()) return;
	await tx.dinoz.updateMany({
		where: {
			id: dinozId,
			userId,
			placeId: PlaceEnum.VILLA,
			level: RENAISSANCE_LEVEL,
			life: { gt: 0 },
			state: null,
			status: { none: { statusId: { in: [DinozStatusId.RENAISSANCE, DinozStatusId.CUSCOUZ_MALEDICTION] } } }
		},
		data: { renaissanceAuthorizedFor: userId }
	});
}

export function getRenaissanceOffer(
	userId: string,
	count: number,
	dinoz: RenaissanceDinoz
): DinozRenaissanceOffer | undefined {
	if (!isRenaissanceEnabled() || !canRenaissance(userId, dinoz)) return;
	if (dinoz.status.some(({ statusId }) => statusId === DinozStatusId.CUSCOUZ_MALEDICTION)) return;
	const skillIds = dinoz.skills.map(skill => skill.skillId).filter(id => Object.hasOwn(skillList, id));
	if (skillIds.length > 0) return { price: getRenacerPrice(count), skillIds };
}

export async function renaissanceDinoz(
	req: FastifyRequest<{ Params: { id: number }; Body: { skillId: number; expectedPrice: number } }>
) {
	if (!isRenaissanceEnabled()) throw new ExpectedError('renaissanceDisabled', { statusCode: 403 });
	const userId = req.user.id;
	const dinozId = Number(req.params.id);
	const { skillId, expectedPrice } = req.body;
	return withDinozGroupGameplayLocks(userId, dinozId, async tx => {
		const dinoz = await getDinozToReincarnate(dinozId, tx);
		if (!dinoz || !canRenaissance(userId, dinoz))
			throw new ExpectedError('renaissanceUnavailable', { statusCode: 409 });
		await assertNoDemyomCurseTx(tx, userId, 'reincarnate', dinozId);
		await assertNoActiveMtDungeon(userId, [dinozId], tx);
		await assertDinozNotInActiveTournamentTx(tx, dinozId);
		if (await isInChampionshipBattle(dinozId, tx))
			throw new ExpectedError('renaissanceUnavailable', { statusCode: 409 });

		const retainedSkill = dinoz.skills.find(skill => skill.skillId === skillId);
		if (!retainedSkill || !Object.hasOwn(skillList, skillId)) throw new ExpectedError('renaissanceInvalidSkill');
		const { renaissanceCount } = await tx.user.findUniqueOrThrow({
			where: { id: userId },
			select: { renaissanceCount: true }
		});
		const price = getRenacerPrice(renaissanceCount);
		if (expectedPrice !== price) throw new ExpectedError('renaissancePriceChanged', { statusCode: 409 });
		await removeMoney(userId, price, tx);
		await tx.user.update({ where: { id: userId }, data: { renaissanceCount: { increment: 1 } } });
		await resetDinozProgressionTx(tx, dinoz, {
			keepSeed: false,
			statuses: [DinozStatusId.REINCARNATION, DinozStatusId.RENAISSANCE],
			retainedSkillId: retainedSkill.skillId,
			bonusPoints: 10,
			xp: RENAISSANCE_XP
		});
		return { ok: true };
	});
}
