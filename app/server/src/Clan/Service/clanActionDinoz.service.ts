import {
	Action,
	type ActionFiche,
	actionList,
	CLAN_ACTION_BATCH,
	planClanActionBatch
} from '@dinorpg/core/models/dinoz/dinozActions.js';

import { prisma } from '../../prisma.js';
import { listClanActions } from './clanAction.service.js';

/**
 * Les actions du clan ne sont visibles que sur le lieu prévu par MT et
 * après avoir débloqué l'étape correspondante du scénario.
 * La progression affichée est commune à tous les membres du clan actuel.
 */
/** What the x10 option needs to know: the actions of the Dinoz and the Potions of the Bruja Lola of the player. */
export type ClanActionBatchContext = { fight: boolean; gather: boolean; remaining: number; irmaStock: number };

export async function getAvailableClanActionsForDinoz(
	userId: string,
	placeId: number,
	batchContext?: ClanActionBatchContext
): Promise<ActionFiche[]> {
	const membership = await prisma.clanMember.findUnique({
		where: { userId },
		select: { clanId: true }
	});
	if (!membership) return [];

	const actions = await listClanActions(userId, membership.clanId);
	return (
		actions
			// Una obra terminada (Clínica, Torre, bruma…) ya no se ofrece: el contador y la contribución desaparecen
			// para los miembros del clan que la terminó. Cada clan tiene su propia obra, así que otro clan sigue viéndola.
			.filter(action => action.available && action.placeId === placeId && !action.completed)
			.flatMap(action => {
				const clanAction = {
					clanId: action.clanId,
					actionKey: action.actionKey,
					progress: action.progress,
					total: action.total,
					percentage: action.percentage,
					completed: action.completed
				};
				const single: ActionFiche = { ...actionList[Action.CLAN_ACTION], prop: action.actionKey, clanAction };
				if (!batchContext) return [single];
				// x10 only when it saves clicks and the player has the potions it needs, like the x5 potions.
				const batch = planClanActionBatch(batchContext, Math.min(CLAN_ACTION_BATCH, action.remaining));
				if (batch.contributions < 2 || batch.potions > batchContext.irmaStock) return [single];
				return [
					single,
					{ ...actionList[Action.CLAN_ACTION_BATCH], prop: action.actionKey, clanAction: { ...clanAction, batch } }
				];
			})
	);
}
