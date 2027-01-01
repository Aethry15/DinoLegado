/** Wiring against existing Remastered auth, conditions and locks. */
import { defaultConditionKeyMaps } from '@dinorpg/core/models/conditions/defaultConditionKeyMaps.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { mtDungeonEntryCondition } from '@dinorpg/core/models/dungeon/dungeon.definition.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { evalCondition } from '@dinorpg/core/models/utils/conditions/evalConditions.js';

import type { Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { getDinozFightDataRequest } from '../../Dinoz/Controller/getDinozFight.controller.js';
import { prisma } from '../../prisma.js';
import { hasCompletedMbeginForSewers } from '../../Scenario/Service/mbeginProgress.service.js';
import { buildConditionContext } from '../../utils/conditions/buildConditionContext.js';
import { withUserGameplayLock } from '../../utils/database/userGameplayLock.js';
import { isMonislDungeon, isMtDungeonSuspended } from '../mtDungeonSuspension.js';
import { prismaMtDungeonRunRepository } from '../Repository/prismaMtDungeonRun.repository.js';
import { assertMtDungeonPartyActions } from './mtDungeonActionGate.service.js';
import { MtDungeonArchive } from './mtDungeonArchive.service.js';
import { settleMtDungeonGoldArrival } from './mtDungeonGold.service.js';
import { settleMtDungeonHealArrival } from './mtDungeonHeal.service.js';
import { settleMonislDungeonGoldArrival } from './mtDungeonMonislGoldArrival.service.js';
import { loadMtDungeonProgress } from './mtDungeonProgress.service.js';
import type { MtDungeonSessionDependencies, MtSessionIdentity } from './mtDungeonSession.service.js';

export class MtDungeonEntryError extends Error {
	constructor(public readonly reason: string) {
		super(`MT dungeon entry denied: ${reason}`);
	}
}

/** Resolve the only historical dungeon whose entrance matches the leader's actual place.
 * This discovery is a convenience; assertMtDungeonEntry remains the authority under gameplay lock.
 */
export async function resolveMtDungeonAtLeaderPlace(
	archive: MtDungeonArchive,
	identity: MtSessionIdentity
): Promise<string> {
	const user = await getDinozFightDataRequest(identity.leaderDinozId, identity.userId, undefined, true);
	if (!user) throw new MtDungeonEntryError('user-not-found');
	const leader = user.dinoz.find(d => d.id === identity.leaderDinozId);
	if (!leader || leader.userId !== identity.userId || leader.leaderId !== null)
		throw new MtDungeonEntryError('not-owned-leader');
	return findMtDungeonAtPlace(archive, leader.placeId);
}

export function mtDungeonsAtPlace(archive: MtDungeonArchive, placeId: number) {
	return archive.definitions('fr').filter(def => {
		const place = Object.values(placeListv2).find(p => p.name === def.enter.place);
		return place?.placeId === placeId;
	});
}

/** The only dungeon whose entrance is at this place. */
export function findMtDungeonAtPlace(archive: MtDungeonArchive, placeId: number): string {
	const matches = mtDungeonsAtPlace(archive, placeId);
	if (!matches.length) throw new MtDungeonEntryError('no-dungeon-at-place');
	if (matches.length !== 1) throw new MtDungeonEntryError('ambiguous-dungeon-at-place');
	return matches[0]!.id;
}

/** Unresolved legacy rewards quarantine this dungeon across all leaders of the original account. */
export async function hasUncertainMtDungeonRelease(
	db: Pick<Prisma.TransactionClient, 'mtDungeonFightRecovery'>,
	userId: string,
	dungeonId: string
) {
	return Boolean(
		await db.mtDungeonFightRecovery.findFirst({
			where: { userId, dungeonId },
			select: { runId: true }
		})
	);
}

/** What the entrance check reads. The menu passes its own, which the leaders of an account share. */
export const mtDungeonEntryReads = {
	group: (identity: MtSessionIdentity) => getDinozFightDataRequest(identity.leaderDinozId, identity.userId),
	hasUncertainRelease: (userId: string, dungeonId: string) => hasUncertainMtDungeonRelease(prisma, userId, dungeonId),
	hasCompletedMbegin: (userId: string) => hasCompletedMbeginForSewers(userId),
	hasCompletedQuetzaco: async (userId: string) => {
		const quetzaco = await prisma.monislDungeonCompletion.findUnique({
			where: { userId_dungeonId: { userId, dungeonId: 'mquetz' } },
			select: { finalMapId: true }
		});
		return quetzaco?.finalMapId === 'mquetz_0';
	}
};

/** Check exact original entrance condition using Remastered's condition engine. */
export async function assertMtDungeonEntry(
	archive: MtDungeonArchive,
	identity: MtSessionIdentity,
	mapId: string,
	reads = mtDungeonEntryReads
): Promise<void> {
	const [dungeonId, stageIndex] = mapId.split('_');
	// Players enter only through the first stage; later stages require trusted server transition.
	if (stageIndex !== '0') throw new MtDungeonEntryError('non-entry-stage');
	if (isMtDungeonSuspended(mapId)) throw new MtDungeonEntryError('monisl-disabled');
	const def = archive.definition(dungeonId!);
	const place = Object.values(placeListv2).find(p => p.name === def.enter.place);
	if (!place) throw new MtDungeonEntryError('unknown-mt-entry-place');
	const user = await reads.group(identity);
	if (!user) throw new MtDungeonEntryError('user-not-found');
	const leader = user.dinoz.find((d: (typeof user.dinoz)[number]) => d.id === identity.leaderDinozId);
	if (!leader || leader.leaderId !== null || leader.userId !== identity.userId)
		throw new MtDungeonEntryError('not-owned-leader');
	if (await reads.hasUncertainRelease(identity.userId, def.id))
		throw new MtDungeonEntryError('fight-recovery-required');
	if (leader.canRename) throw new MtDungeonEntryError('unnamed-dinoz');
	if (user.dinoz.some((d: (typeof user.dinoz)[number]) => d.placeId !== place.placeId))
		throw new MtDungeonEntryError('group-not-at-entrance');
	if (
		user.dinoz.some(
			(d: (typeof user.dinoz)[number]) => d.life <= 0 || d.state !== null || d.concentration !== null || !d.fight
		)
	)
		throw new MtDungeonEntryError('group-unavailable');
	if (
		isMonislDungeon(mapId) &&
		user.dinoz.some(member => !member.status.some(status => status.statusId === DinozStatusId.MONISL))
	)
		throw new MtDungeonEntryError('condition-not-met');
	if (def.id === 'mbegin' && def.condition === 'mission(mbegin)') {
		if (!(await reads.hasCompletedMbegin(identity.userId))) {
			throw new MtDungeonEntryError('condition-not-met');
		}
		return;
	}
	const condition = mtDungeonEntryCondition(def.condition);
	for (const member of user.dinoz) {
		const context = buildConditionContext({ ...user, dinoz: [member] }, member.id, defaultConditionKeyMaps, {
			activeFeatures: gameConfig.world.activeFeatures
		});
		if (!evalCondition(context, condition)) throw new MtDungeonEntryError('condition-not-met');
	}
	if (def.id === 'mcuzco' && !(await reads.hasCompletedQuetzaco(identity.userId))) {
		throw new MtDungeonEntryError('condition-not-met');
	}
}

let singleton: MtDungeonArchive | null = null;
export function getMtDungeonArchive(): MtDungeonArchive {
	return (singleton ??= new MtDungeonArchive());
}

export function mtDungeonDependencies(): MtDungeonSessionDependencies {
	const archive = getMtDungeonArchive();
	return {
		repository: prismaMtDungeonRunRepository,
		loadProgress: (identity, mapId) => loadMtDungeonProgress(identity, mapId, id => archive.configuration(id)),
		assertPartyActions: assertMtDungeonPartyActions,
		settleHeal: settleMtDungeonHealArrival,
		settleGold: (identity, revision, pending, cfg, commands) =>
			isMonislDungeon(cfg.mapId)
				? settleMonislDungeonGoldArrival(archive, identity, revision, cfg.mapId, commands)
				: settleMtDungeonGoldArrival(identity, revision, pending, cfg, commands.length),
		getConfiguration: mapId => archive.configuration(mapId),
		getStageCount: dungeonId => archive.definition(dungeonId).stages.length,
		withLock: withUserGameplayLock,
		beforeOpen: (identity, mapId) => assertMtDungeonEntry(archive, identity, mapId)
	};
}
