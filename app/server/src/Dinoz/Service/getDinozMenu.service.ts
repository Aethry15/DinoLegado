import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState } from '../../../../prisma/index.js';
import { activeChampionshipSlot } from '../../Clan/Service/championshipOccupation.js';
import { getCompletedClanActionKeys } from '../../Clan/Service/completedClanActionKeys.service.js';
import { finishReadyClinicOperations, getActiveClinicStatuses } from '../../Clinic/Service/clinicActivity.service.js';
import { findDueMines, settleMine } from '../../Mine/Service/mineSettlement.js';
import { prisma } from '../../prisma.js';
import { toDinozFiche } from '../../utils/dinoz/dinozFiche.mapper.js';
import { rosterDinozWhere } from '../../utils/dinoz/rosterDinozWhere.js';
import TournamentManager from '../../utils/tournamentManager.js';
import { getDinozMenuRequest } from '../Controller/getDinozMenu.controller.js';
import { findRestingDinoz, type RestInfos, settleRest } from '../Controller/getRestDinoz.controller.js';
import { applyUnfreezeIfNeeded, pendingUnfreezeUpdate } from '../Controller/getUnfreezeDinoz.controller.js';
import { accountDinozReads } from './dinozActionReads.service.js';
import { getAvailableActions, getItinerantPlaceId } from './getDinozActions.service.js';

function isActiveDinozState(state: DinozState | null): boolean {
	return state !== DinozState.frozen && state !== DinozState.sacrificed;
}

/** Applies what time has done to the Dinoz since the last visit: clinic, mine, thaw and rest. */
async function settleDinozStates(userId: string): Promise<Map<number, RestInfos>> {
	const roster = await prisma.dinoz.findMany({
		where: { userId, ...rosterDinozWhere },
		select: { id: true, state: true, stateTimer: true }
	});
	const idsIn = (state: DinozState) => roster.filter(dinoz => dinoz.state === state).map(dinoz => dinoz.id);
	const clinicIds = idsIn(DinozState.clinic);
	const miningIds = idsIn(DinozState.mining);
	const restingIds = idsIn(DinozState.resting);
	const thawing = new Set(roster.filter(dinoz => pendingUnfreezeUpdate(dinoz)).map(dinoz => dinoz.id));
	const restInfos = new Map<number, RestInfos>();
	// The usual case is that there is nothing to settle, and then no transaction is opened.
	if (clinicIds.length + miningIds.length + restingIds.length + thawing.size === 0) return restInfos;
	return prisma.$transaction(async tx => {
		await finishReadyClinicOperations(tx, userId, clinicIds);
		const dueMines = await findDueMines(tx, miningIds);
		const resting = await findRestingDinoz(tx, userId, restingIds);
		// Written in the order of the roster: lists without an order of their own show the one rows were written in.
		for (const { id } of roster) {
			if (dueMines.has(id)) await settleMine(tx, id);
			if (thawing.has(id)) await applyUnfreezeIfNeeded(tx, id);
			const dinoz = resting.get(id);
			if (dinoz) restInfos.set(id, await settleRest(tx, dinoz));
		}
		return restInfos;
	});
}

export async function getDinozMenu(req: FastifyRequest, reply: FastifyReply) {
	const authedId = req.user.id;
	const restInfosByDinozId = await settleDinozStates(authedId);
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
	const reads = await accountDinozReads(authedId, playerData.dinoz, occupied);
	for (const dinoz of playerData.dinoz) {
		const rest = restInfosByDinozId.get(dinoz.id);
		const fiche = toDinozFiche(
			playerData,
			dinoz.id,
			rest ? { regen: rest.regen, next: rest.next.toISOString(), maxed: rest.maxed } : null,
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
				itinerantPlaceId,
				reads
			}
		);
		fiche.clinic = clinicStatuses.get(dinoz.id) ?? null;
		dinozList.push(fiche);
	}
	return reply.send(dinozList);
}
