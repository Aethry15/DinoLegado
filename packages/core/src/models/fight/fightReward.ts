export type FightRewardOptions = {
	disableGoldReward?: boolean;
	disableMonsterHuntReward?: boolean;
	xpMultiplier?: number;
	/** Keeps the XP of the fight out of the bonus of the map it takes place in. */
	ignoreZoneXp?: boolean;
	/** Place whose zone multiplies the XP. By default, the place where each Dinoz stands. */
	zoneXpPlaceId?: number;
	autoReequip?: boolean;
	/** Chance, in percent, of ten times the gold. By default, the 1 of every fight. */
	goldJackpotPercent?: number;
};
