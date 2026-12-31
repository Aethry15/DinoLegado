import { DinozStatusId } from './statusList.js';

export const REINCARNATION_MIN_LEVEL = 40;
export const REINCARNATION_MAX_LEVEL = 80;
export const SPECIAL_REINCARNATION_MAX_LEVEL = 50;
export const SPECIAL_REINCARNATION_LIMIT = 10;
/** Uses taken off the account's count each January 1st (UTC), never below zero. */
export const SPECIAL_REINCARNATION_YEARLY_REFUND = 2;

export const getSpecialReincarnationPrice = (used: number): number => Math.min(Math.floor(used / 2) + 1, 5) * 100_000;

export const remainingSpecialReincarnations = (used: number): number => Math.max(0, SPECIAL_REINCARNATION_LIMIT - used);

/** Element points each reincarnation adds to those of the race. */
export const REINCARNATION_ELEMENT_POINTS = 5;

export type ReincarnationKind = 'special' | 'reincarnation';

type DinozForReincarnation = { level: number; status: readonly { statusId: number }[] };

/** Normal and special are mutually exclusive. Either permanent mark consumes the same choice. */
export const reincarnationMark: Record<ReincarnationKind, DinozStatusId> = {
	special: DinozStatusId.SPECIAL_REINCARNATION,
	reincarnation: DinozStatusId.REINCARNATION
};

export const pastReincarnations = (dinoz: Pick<DinozForReincarnation, 'status'>): DinozStatusId[] =>
	Object.values(reincarnationMark).filter(mark => dinoz.status.some(status => status.statusId === mark));

/** The Ether Drop itself commits the Dinoz to the new skill tree. */
export const canReincarnate = (dinoz: DinozForReincarnation, kind: ReincarnationKind = 'reincarnation'): boolean => {
	if (dinoz.level < REINCARNATION_MIN_LEVEL || pastReincarnations(dinoz).length) return false;
	if (dinoz.status.some(({ statusId }) => statusId === DinozStatusId.ETHER_DROP)) return false;
	return dinoz.level <= (kind === 'special' ? SPECIAL_REINCARNATION_MAX_LEVEL : REINCARNATION_MAX_LEVEL);
};
