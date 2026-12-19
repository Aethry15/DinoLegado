import { DOJO_SIMULATION_COOLDOWN_MS, DOJO_SIMULATION_TEAM_SIZE } from '@dinorpg/core/models/dojo/constants.js';
import type { DojoFightResume } from '@dinorpg/core/models/dojo/dojoFightResume.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState } from '../../../../prisma/client.js';
import { calculateFightBetweenPlayers } from '../../Fight/Service/fight.service.js';
import { prisma } from '../../prisma.js';
import { DOJO_CHALLENGE_RULES, FightRules } from '../../utils/fight/fight.mapper.js';
import { getDojoFightPreparationRequest } from '../Controller/dojoFight.controller.js';
import { dojoSimulationSchema } from '../Schema/dojo.schema.js';
import { createSimulationThrottle } from './dojoSimulationThrottle.js';
import { getDinozForDojoFight, toFighterRecaps } from './dojoTest.service.js';

/** Every skill and status, but no equipment at all: no consumables, no magic or permanent objects. */
export const DOJO_SIMULATION_RULES: FightRules = {
	...DOJO_CHALLENGE_RULES,
	enableStats: false,
	canUseEquipment: false,
	canUsePermanentEquipmentOnly: false
};

/** Frozen Dinoz may fight in the simulation too; sacrificed ones never do. */
export function simulationDinozIds(dinoz: { id: number; state: DinozState | null }[]): number[] {
	return dinoz.filter(d => d.state !== DinozState.sacrificed).map(d => d.id);
}

/** Picks two random teams from the player's fight-ready Dinoz: up to 3 vs 3, never two of the same Dinoz. */
export function pickSimulationTeams(dinozIds: number[], random: () => number = Math.random): [number[], number[]] {
	const pool = [...dinozIds];
	for (let i = pool.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[pool[i], pool[j]] = [pool[j], pool[i]];
	}
	const size = Math.min(DOJO_SIMULATION_TEAM_SIZE, Math.floor(pool.length / 2));
	return [pool.slice(0, size), pool.slice(size, size * 2)];
}

/** One new simulation per viewer every 5 s, and 15 per 10 s for the whole server. */
const throttle = createSimulationThrottle<DojoFightResume | null>({
	cooldownMs: DOJO_SIMULATION_COOLDOWN_MS,
	windowMs: 10_000,
	maxPerWindow: 15
});

async function simulate(userId: string): Promise<DojoFightResume | null> {
	const owner = await getDojoFightPreparationRequest(userId);
	if (!owner) return null;

	const [leftIds, rightIds] = pickSimulationTeams(simulationDinozIds(owner.dinoz));
	if (leftIds.length === 0) return null;

	const [leftTeam, rightTeam, last] = await Promise.all([
		getDinozForDojoFight(leftIds),
		getDinozForDojoFight(rightIds),
		prisma.dojoSettlement.findFirst({
			where: { cancelled: false, completedAt: { not: null } },
			orderBy: { completedAt: 'desc' },
			select: { ranking: true }
		})
	]);
	[...leftTeam, ...rightTeam].forEach(d => {
		d.life = d.maxLife;
		d.items = [];
	});

	const result = calculateFightBetweenPlayers(
		DOJO_SIMULATION_RULES,
		leftTeam,
		owner.cooker,
		rightTeam,
		owner.cooker,
		PlaceEnum.DOJO
	);
	const player = { id: userId, name: owner.name };
	return {
		id: result.seed,
		fighters: toFighterRecaps(result),
		history: result.steps,
		result: result.outcome === FightOutcome.AttackerWin,
		seed: result.seed,
		leftPlayer: player,
		rightPlayer: player,
		place: Array.isArray(last?.ranking) && last.ranking[0] === userId ? PlaceEnum.DOJO_WINNER : PlaceEnum.DOJO
	};
}

/**
 * A friendly fight between a player's own Dinoz, shown from their profile. Nothing is saved, paid or changed:
 * a page refresh plays a new random match, within the limits of the throttle above (`busy` when it says no).
 */
export async function dojoSimulation(req: FastifyRequest, reply: FastifyReply) {
	const { userId } = dojoSimulationSchema.parse(req.params);
	const pending = throttle.run(req.user.id, userId, () => simulate(userId));
	if (!pending) return reply.send({ fight: null, busy: true });
	return reply.send({ fight: await pending });
}
