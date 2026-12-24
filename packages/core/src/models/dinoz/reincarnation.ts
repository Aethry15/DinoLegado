import { DinozStatusId } from './statusList.js';

export const REINCARNATION_MIN_LEVEL = 40;
/** Rebirth ("Renacer") keeps the destiny and is reserved for the maximum level. */
export const REBIRTH_MIN_LEVEL = 80;
/** Element points each reincarnation or rebirth adds to those of the race. */
export const REINCARNATION_ELEMENT_POINTS = 5;

export type ReincarnationKind = 'rebirth' | 'reincarnation';

type DinozForReincarnation = { level: number; status: readonly { statusId: number }[] };

/** The mark a Dinoz keeps for the rest of its lives: it can live each kind once, in any order. */
export const reincarnationMark: Record<ReincarnationKind, DinozStatusId> = {
	rebirth: DinozStatusId.SPECIAL_REINCARNATION,
	reincarnation: DinozStatusId.REINCARNATION
};

export const pastReincarnations = (dinoz: Pick<DinozForReincarnation, 'status'>): DinozStatusId[] =>
	Object.values(reincarnationMark).filter(mark => dinoz.status.some(status => status.statusId === mark));

/** Only the level and the past lives; the skill and being dead are checked apart. */
export const canReincarnate = (dinoz: DinozForReincarnation, kind: ReincarnationKind): boolean =>
	dinoz.level >= (kind === 'rebirth' ? REBIRTH_MIN_LEVEL : REINCARNATION_MIN_LEVEL) &&
	!pastReincarnations(dinoz).includes(reincarnationMark[kind]);
