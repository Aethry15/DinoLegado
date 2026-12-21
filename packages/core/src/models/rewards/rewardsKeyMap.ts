import { StatTracking } from '../enums/StatsTracking.js';
import { Reward } from './rewardList.js';

export const rewardIdByKey: Record<string, Reward> = {
	perle: Reward.PERLE,
	pteroz: Reward.PTEROZ,
	hippo: Reward.HIPPO,
	rocky: Reward.ROCKY,
	msg: Reward.MSG,
	vener: Reward.VENER,
	tour: Reward.TOUR,
	pda: Reward.PDA,
	dico1: Reward.DICO1,
	dicarb: Reward.DICARB,
	quetzu: Reward.QUETZU,
	pmi: Reward.PMI,
	plume: Reward.PLUME,
	merguez_card: Reward.MERGUEZ_CARD,
	magnet: Reward.MAGNET,
	kaura: Reward.KAURA,
	taurus: Reward.TAURUS,
	belius: Reward.BELIUS,
	caush: Reward.CAUSH,
	tid: Reward.TID1,
	demon: Reward.DEMON,
	fmedal: Reward.FMEDAL
};

export const rewardKeyById: Partial<Record<number, string>> = Object.fromEntries(
	Object.entries(rewardIdByKey).map(([key, id]) => [id, key])
);

export const statTrackingByCollectionKey: Partial<Record<string, StatTracking>> = {
	perle: StatTracking.PERLE,
	pteroz: StatTracking.PTEROZ,
	hippo: StatTracking.HIPPO,
	rocky: StatTracking.ROCKY,
	msg: StatTracking.MSG,
	vener: StatTracking.VENER,
	tour: StatTracking.TOUR,
	quetzu: StatTracking.QUETZU,
	pda: StatTracking.PDA,
	plume: StatTracking.PLUME,
	merguez_card: StatTracking.MERGUEZ_CARD,
	magnet: StatTracking.MAGNET,
	kaura: StatTracking.KAURA,
	taurus: StatTracking.TAURUS,
	belius: StatTracking.BELIUS,
	caush: StatTracking.CAUSH,
	tid: StatTracking.TID1,
	demon: StatTracking.DEMON,
	fmedal: StatTracking.FMEDAL
};
