import { DEMON_CEMETERY_DAYS, DEMON_SACRIFICE_WAIT_HOURS } from '@dinorpg/core/models/shop/demonShop.js';

import { type DemonShopSacrifice, DinozState, GameLogRetention, type Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { MARKET_OFFER_LOG_TYPES } from '../../Market/Helpers/marketFundingEvidence.helper.js';
import { prisma } from '../../prisma.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';

export const DEMON_CEMETERY_JOB_KEY = 'demon-cemetery-purge';
export const DEMON_CEMETERY_JOB_INTERVAL_MS = 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;
const CEMETERY_MS = DEMON_CEMETERY_DAYS * 24 * HOUR_MS;
const WAIT_MS = DEMON_SACRIFICE_WAIT_HOURS * HOUR_MS;

type SacrificeDate = Pick<DemonShopSacrifice, 'changedAt'>;

export function isDemonShopEnabled(): boolean {
	return gameConfig.world.activeFeatures.includes('katatombs') && gameConfig.world.activeFeatures.includes('demonShop');
}

export function demonDeletionDate({ changedAt }: SacrificeDate): Date {
	return new Date(changedAt.getTime() + CEMETERY_MS);
}

/** Past its deadline a sacrificed Dinoz is lost, whether the hourly task has already deleted it or not. */
export function canRecoverDemonSacrifice(sacrifice: SacrificeDate, now = new Date()): boolean {
	return demonDeletionDate(sacrifice) > now;
}

/** When a recovered Dinoz may be sacrificed again, or null if it already may. */
export function nextDemonSacrificeDate(last: SacrificeDate | null, now = new Date()): Date | null {
	if (!last) return null;
	const date = new Date(last.changedAt.getTime() + WAIT_MS);
	return date > now ? date : null;
}

async function findExpired(db: Pick<Prisma.TransactionClient, 'demonShopSacrifice'>, now: Date, userId?: string) {
	const sacrifices = await db.demonShopSacrifice.findMany({
		where: {
			dinoz: {
				userId,
				state: DinozState.sacrificed,
				// A clan battle still counts the Dinoz that entered it: they wait until it is over.
				clanBattles: { none: { battle: { finishedAt: null } } }
			}
		},
		select: { changedAt: true, dinoz: { select: { id: true, userId: true } } },
		orderBy: { dinozId: 'asc' }
	});
	return sacrifices.filter(sacrifice => !canRecoverDemonSacrifice(sacrifice, now)).map(({ dinoz }) => dinoz);
}

/**
 * Deletes for good the Dinoz that spent their 30 days in the cemetery, with everything of theirs: the
 * database deletes the rows that hang from each Dinoz. What counts for the player's account stays:
 * dungeons completed, dojo results, market sales and moderation records.
 * While the shop is closed nobody can recover a Dinoz, so nothing is deleted either.
 */
export async function purgeDemonCemetery(now = new Date()): Promise<number[]> {
	if (!isDemonShopEnabled()) return [];
	const found = await findExpired(prisma, now);
	if (found.length === 0) return [];

	// These two tables keep the number of the Dinoz without hanging from it. They can go first, all at once:
	// an expired sacrifice can no longer be recovered.
	const ofThem = { dinozId: { in: found.map(dinoz => dinoz.id) } };
	await prisma.directFightReceipt.deleteMany({ where: ofThem });
	await prisma.pepperMissionReceipt.deleteMany({ where: ofThem });

	const deleted: number[] = [];
	const errors: unknown[] = [];
	for (const userId of new Set(found.map(dinoz => dinoz.userId))) {
		try {
			const ids = await withUserGameplayTransaction(userId, async tx => {
				const own = (await findExpired(tx, now, userId)).map(dinoz => dinoz.id);
				await tx.gameLog.deleteMany({
					where: {
						dinozId: { in: own },
						retention: GameLogRetention.TEMPORARY,
						type: { notIn: [...MARKET_OFFER_LOG_TYPES] }
					}
				});
				await tx.dinoz.deleteMany({ where: { id: { in: own } } });
				return own;
			});
			deleted.push(...ids);
		} catch (error) {
			// One account must not hold back the others; the next run tries it again.
			errors.push(error);
		}
	}
	if (errors.length > 0) throw new AggregateError(errors, 'Demon cemetery: some accounts could not be cleaned');
	return deleted;
}
