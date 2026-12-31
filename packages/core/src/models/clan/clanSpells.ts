/**
 * The spells of a clan's castle: the ten that DinoRPG allowed in its mana wars, with their prices and
 * effects. The member who casts one pays for it in gold. Those of a single use wait for an assault where
 * they are of any use, and each one may be cast once a day; the others last until the season ends.
 */
export const CLAN_SPELLS = [
	/** More guards come out to face the next assault. */
	'mercenaries',
	/** Nobody has any water in the next fight. */
	'drought',
	/** Nobody has any lightning in the next fight. */
	'overload',
	/** One of the next attackers runs away, unless it is alone. */
	'terror',
	/** The next attacker that hypnotizes changes sides instead. */
	'mirror',
	/** The Venerable takes the place of the defenders in the next fight. */
	'abomination',
	/** One more guard comes out to face every assault. */
	'reinforcements',
	/** Each defence raises the morale twice as much. */
	'victoryWind',
	/** Paints: they only change the look of the castle. */
	'red',
	'black'
] as const;
export type ClanSpell = (typeof CLAN_SPELLS)[number];

const SPELLS: Record<ClanSpell, { gold: number; lasting?: true }> = {
	mercenaries: { gold: 10_000 },
	drought: { gold: 5_000 },
	overload: { gold: 5_000 },
	terror: { gold: 5_000 },
	mirror: { gold: 5_000 },
	abomination: { gold: 5_000 },
	reinforcements: { gold: 30_000, lasting: true },
	victoryWind: { gold: 40_000, lasting: true },
	red: { gold: 20_000, lasting: true },
	black: { gold: 50_000, lasting: true }
};

export const clanSpellGold = (spell: ClanSpell) => SPELLS[spell].gold;
/** Whether a spell lasts until the season ends, instead of being used up by an assault. */
export const isLastingClanSpell = (spell: ClanSpell) => SPELLS[spell].lasting === true;

/** Spells of a castle: the ones in force or waiting, once for each time they were cast. */
export interface ClanSpellBook {
	spells: readonly string[];
	/** The day of the last cast, and what was cast in it. */
	spellDay: number | null;
	daySpells: readonly string[];
}

export type ClanSpellBlock = 'active' | 'today';

/** Why a spell cannot be cast on a castle today, or null when it can. */
export function clanSpellBlock(book: ClanSpellBook, spell: ClanSpell, day: number): ClanSpellBlock | null {
	if (isLastingClanSpell(spell)) return book.spells.includes(spell) ? 'active' : null;
	return book.spellDay === day && book.daySpells.includes(spell) ? 'today' : null;
}

/** The castle's spells after casting one. */
export const castClanSpellOn = (book: ClanSpellBook, spell: ClanSpell, day: number) => ({
	spells: [...book.spells, spell],
	spellDay: day,
	daySpells: book.spellDay === day ? [...book.daySpells, spell] : [spell]
});

/** What is left once an assault has used up one of each of these spells. */
export function clanSpellsLeft(spells: readonly string[], used: readonly ClanSpell[]): string[] {
	const left = [...spells];
	for (const spell of used) {
		const index = left.indexOf(spell);
		if (index >= 0) left.splice(index, 1);
	}
	return left;
}

const MERCENARIES = 2;
const REINFORCEMENTS = 1;

/** Guards that come out besides the usual ones: those of the lasting spell and those of the mercenaries. */
export const clanSpellDefenders = (spells: readonly string[]) => ({
	lasting: spells.includes('reinforcements') ? REINFORCEMENTS : 0,
	mercenaries: spells.includes('mercenaries') ? MERCENARIES : 0
});

/** Color of the castle in the fights: 0 for its own, 1 for red and 2 for black, which covers the red. */
export const clanCastleColor = (spells: readonly string[]) =>
	spells.includes('black') ? 2 : spells.includes('red') ? 1 : 0;
