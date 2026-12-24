export type FightRewardOptions = {
	disableGoldReward?: boolean;
	disableMonsterHuntReward?: boolean;
	xpMultiplier?: number;
	/** Keeps the XP of the fight out of the bonus of the map it takes place in. */
	ignoreZoneXp?: boolean;
	autoReequip?: boolean;
};
