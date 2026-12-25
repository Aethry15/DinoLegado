import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState } from '../../../../prisma/index.js';
import { activeChampionshipSlot } from '../../Clan/Service/championshipOccupation.js';
import { getCompletedClanActionKeys } from '../../Clan/Service/completedClanActionKeys.service.js';
import { finishReadyClinicOperations, getActiveClinicStatuses } from '../../Clinic/Service/clinicActivity.service.js';
import { settleMine } from '../../Mine/Service/mineSettlement.js';
import { prisma } from '../../prisma.js';
import { toDinozFiche } from '../../utils/dinoz/dinozFiche.mapper.js';
import { rosterDinozWhere } from '../../utils/dinoz/rosterDinozWhere.js';
import TournamentManager from '../../utils/tournamentManager.js';
import { getDinozMenuRequest } from '../Controller/getDinozMenu.controller.js';
import { applyRestIfNeeded } from '../Controller/getRestDinoz.controller.js';
import { applyUnfreezeIfNeeded } from '../Controller/getUnfreezeDinoz.controller.js';
import { getAvailableActions, getItinerantPlaceId } from './getDinozActions.service.js';

function isActiveDinozState(state: DinozState | null): boolean {
	return state !== DinozState.frozen && state !== DinozState.sacrificed;
}

export async function getDinozMenu(req: FastifyRequest, reply: FastifyReply) {
	const authedId = req.user.id;
	const dinozIds = await prisma.dinoz.findMany({
		where: {
			userId: authedId,
			...rosterDinozWhere
		},
		select: {
			id: true,
			state: true
		}
	});
	const restInfosByDinozId = await prisma.$transaction(async tx => {
		const restInfos = new Map<number, { regen: number; next: string; maxed: boolean }>();
		// Seuls les Dinoz réellement hospitalisés nécessitent une lecture des opérations.
		const clinicIds = dinozIds.filter(dinoz => dinoz.state === DinozState.clinic).map(dinoz => dinoz.id);
		await finishReadyClinicOperations(tx, authedId, clinicIds);
		for (const dinoz of dinozIds) {
			if (dinoz.state === DinozState.mining) await settleMine(tx, dinoz.id);
			await applyUnfreezeIfNeeded(tx, dinoz.id);
			const restInfo = await applyRestIfNeeded(tx, dinoz.id);
			if (restInfo) {
				restInfos.set(dinoz.id, {
					regen: restInfo.regen,
					next: restInfo.next.toISOString(),
					maxed: restInfo.maxed
				});
			}
		}

		return restInfos;
	});
	const playerData = await getDinozMenuRequest(authedId);
	if (!playerData) {
		throw new ExpectedError('userNotFound', {
			params: {
				authedId
			}
		});
	}
	const clinicStatuses = await getActiveClinicStatuses(
		authedId,
		playerData.dinoz.filter(dinoz => dinoz.state === DinozState.clinic).map(dinoz => dinoz.id)
	);
	const activeDinozCount = playerData.dinoz.filter(dinoz => isActiveDinozState(dinoz.state)).length;
	const itinerantPlaceId = await getItinerantPlaceId();
	const followableDinozCandidates = playerData.dinoz.map(dinoz => ({
		id: dinoz.id,
		raceId: dinoz.raceId,
		placeId: dinoz.placeId,
		leaderId: dinoz.leaderId,
		state: dinoz.state,
		life: dinoz.life,
		followers: dinoz.followers,
		skills: dinoz.skills,
		items: dinoz.items,
		nbrUpFire: dinoz.nbrUpFire,
		nbrUpWood: dinoz.nbrUpWood,
		nbrUpWater: dinoz.nbrUpWater,
		nbrUpLightning: dinoz.nbrUpLightning,
		nbrUpAir: dinoz.nbrUpAir
	}));
	const completedClanActionKeys = await getCompletedClanActionKeys(prisma, authedId);
	const currentTournament = await TournamentManager.getCurrentTournamentState(prisma);
	const dinozList: DinozFiche[] = [];
	const occupied = new Set(
		(
			await prisma.clanBattleDinoz.findMany({
				where: { dinozId: { in: playerData.dinoz.map(d => d.id) }, ...activeChampionshipSlot() },
				select: { dinozId: true }
			})
		).map(slot => slot.dinozId)
	);
	for (const dinoz of playerData.dinoz) {
		const fiche = toDinozFiche(
			playerData,
			dinoz.id,
			restInfosByDinozId.get(dinoz.id) ?? null,
			currentTournament,
			completedClanActionKeys
		);
		if (occupied.has(dinoz.id)) {
			fiche.championshipOccupied = true;
			fiche.actions = [];
			dinozList.push(fiche);
			continue;
		}
		fiche.actions = await getAvailableActions(
			{ ...dinoz, tournament: fiche.tournament },
			playerData,
			{},
			{
				activeDinozCount,
				followableDinozCandidates,
				itinerantPlaceId
			}
		);
		fiche.clinic = clinicStatuses.get(dinoz.id) ?? null;
		dinozList.push(fiche);
	}
	return reply.send(dinozList);
}
