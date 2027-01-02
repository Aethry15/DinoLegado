/**
 * Morale of a castle's defenders and the heroic actions it brings, as in DinoRPG's clan wars: every
 * assault driven back with the wall unharmed raises it, and once it is full a random heroic action
 * comes in the next assault. The amount for each defence is not recorded anywhere: 25 is ours.
 */
export const CLAN_MORALE_MAX = 100;
export const CLAN_MORALE_PER_DEFENCE = 25;

export const CLAN_HEROIC_ACTIONS = [
	/** A black hole takes every attacker away, and they may not attack for 7 hours. */
	'farewell',
	/** The defenders fly until the end, but each of their turns costs them 1 life point. */
	'airDefence',
	/** The defenders have twice their life. */
	'bloodTaste',
	/** One defender plays first and its assaults cannot be dodged. */
	'initiative',
	/** Every attacker starts poisoned. */
	'poisonedArrows',
	/** A goblin repairs the wall. */
	'repairs',
	/** Nothing hurts the defenders. */
	'immortals',
	/** The defenders are intangible. */
	'ghosts',
	/** Four goupignons for each attacker come out to defend. */
	'ravagers',
	/** The defenders have more armor. */
	'braveArmor'
] as const;
export type ClanHeroicAction = (typeof CLAN_HEROIC_ACTIONS)[number];

export const CLAN_FAREWELL_MS = 7 * 60 * 60 * 1000;
/** Life points the goblin gives back to the wall. */
export const CLAN_HEROIC_REPAIRS = 30;
export const CLAN_RAVAGERS_PER_ATTACKER = 4;

export const pickClanHeroicAction = (random: () => number): ClanHeroicAction =>
	CLAN_HEROIC_ACTIONS[Math.floor(random() * CLAN_HEROIC_ACTIONS.length)];

/** Morale each defence brings: twice as much with the wind of victory. */
export const clanMoraleGain = (spells: readonly string[]) =>
	CLAN_MORALE_PER_DEFENCE * (spells.includes('victoryWind') ? 2 : 1);

/** Morale after an assault: spent by a heroic action, higher when the wall was not touched. */
export function clanMoraleAfter(
	morale: number,
	assault: { damage: number; heroic: boolean },
	gain = CLAN_MORALE_PER_DEFENCE
): number {
	if (assault.heroic) return 0;
	return assault.damage > 0 ? morale : Math.min(CLAN_MORALE_MAX, morale + gain);
}
