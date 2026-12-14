import type { DinozConcentrationProgress } from '@dinorpg/core/models/dinoz/dinozFiche.js';

import { DinozConcentrationState } from '../../../../prisma/index.js';
import { prisma } from '../../prisma.js';
import { CAUSH_UNION_REQUIRED_DINOZ, isCaushUnionScope } from '../Controller/caushUnion.controller.js';
import { REQUIRED_DINOZ_COUNT } from '../Controller/concentrationDinoz.controller.js';

type ConcentrationProgressDb = Pick<typeof prisma, 'dinozConcentration'>;

/**
 * How many Dinoz are in the concentration of this Dinoz (its clan, or the player without a clan):
 * the seven places of the portal to the Shadow World, or the fourteen of the gate of Caushemesh.
 * `null` when the Dinoz is not concentrating.
 */
export async function getDinozConcentrationProgress(
	dinozId: number,
	db: ConcentrationProgressDb = prisma
): Promise<DinozConcentrationProgress | null> {
	const concentration = await db.dinozConcentration.findUnique({
		where: { dinozId },
		select: {
			session: {
				select: {
					scopeKey: true,
					state: true,
					_count: { select: { participants: true } }
				}
			}
		}
	});
	if (!concentration) return null;
	const { session } = concentration;
	const caush = isCaushUnionScope(session.scopeKey);
	return {
		kind: caush ? 'caush' : 'shadow',
		participants: session._count.participants,
		required: caush ? CAUSH_UNION_REQUIRED_DINOZ : REQUIRED_DINOZ_COUNT,
		open: session.state === DinozConcentrationState.OPEN
	};
}
