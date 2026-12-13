import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { getRenacerPrice } from '@dinorpg/core/models/game/gameConfig.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState, type Prisma } from '../../../../prisma/index.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { removeMoney } from '../../User/Controller/money.controller.js';
import { getDinozToReincarnate } from '../Controller/getDinozToReincarnate.controller.js';
import { resetDinozProgressionTx } from '../Controller/resetDinozProgression.controller.js';
import { assertNoDemyomCurseTx } from '../demyomCurseRestriction.js';
import { withDinozGroupGameplayLocks } from './groupGameplayLock.helper.js';

type Params = {
	id: string;
};

type ReincarnateRequest = FastifyRequest<{
	Params: Params;
	Body: {
		keepSeed?: boolean;
		expectedPrice?: number;
	};
}>;

async function reincarnateTx(tx: Prisma.TransactionClient, req: ReincarnateRequest) {
	const dinozId = +req.params.id;
	const authed = req.user;
	const keepSeed = req.body?.keepSeed ?? false;
	const dinoz = await getDinozToReincarnate(dinozId, tx);
	if (!dinoz) {
		throw new ExpectedError('dinozNotFound', {
			params: {
				dinozId
			}
		});
	}
	/*
	 * La réincarnation modifie beaucoup
	 * d'état lié au compte.
	 *
	 * Il est donc indispensable de vérifier
	 * l'ownership avant toute mutation.
	 */
	if (dinoz.userId !== authed.id) {
		throw new ExpectedError('dinozDoesNotBelongToUser', {
			params: {
				dinozId,
				userId: authed.id
			}
		});
	}
	await assertNoDemyomCurseTx(tx, authed.id, 'reincarnate', dinozId);
	if (dinoz.state === DinozState.clinic) {
		throw new ExpectedError('clinic.treatmentInProgress', { statusCode: 409 });
	}
	if (
		!dinoz.skills.some(s => s.skillId === Skill.REINCARNATION) ||
		dinoz.level < 40 ||
		dinoz.status.some(
			s =>
				s.statusId === DinozStatusId.REINCARNATION ||
				s.statusId === DinozStatusId.SPECIAL_REINCARNATION ||
				s.statusId === DinozStatusId.RENAISSANCE
		)
	) {
		throw new ExpectedError('reincarnationNotPossible', {
			params: {
				id: dinozId
			}
		});
	}
	if (keepSeed) {
		const user = await tx.user.findUniqueOrThrow({
			where: { id: authed.id },
			select: { keepSeedReincarnationCount: true }
		});
		const price = getRenacerPrice(user.keepSeedReincarnationCount);
		if (req.body?.expectedPrice !== price) {
			throw new ExpectedError('renacerPriceChanged', { statusCode: 409 });
		}
		await removeMoney(authed.id, price, tx);
		await tx.user.update({
			where: {
				id: authed.id
			},
			data: {
				keepSeedReincarnationCount: {
					increment: 1
				}
			}
		});
	} else {
		await tx.user.update({
			where: {
				id: authed.id
			},
			data: {
				classicReincarnationCount: {
					increment: 1
				}
			}
		});
	}
	await resetDinozProgressionTx(tx, dinoz, {
		keepSeed,
		statuses: [keepSeed ? DinozStatusId.SPECIAL_REINCARNATION : DinozStatusId.REINCARNATION]
	});
}

export async function reincarnate(req: ReincarnateRequest, _reply: FastifyReply) {
	const dinozId = Number(req.params.id);
	return withDinozGroupGameplayLocks(req.user.id, dinozId, async tx => {
		await assertNoActiveMtDungeon(req.user.id, [dinozId], tx);
		return reincarnateTx(tx, req);
	});
}
