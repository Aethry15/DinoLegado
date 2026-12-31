import type { ClanSpell } from '@dinorpg/core/models/clan/clanSpells.js';
import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import type { DetailedFighter } from '@dinorpg/core/models/fight/detailedFighter.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';

import { getFighters, stepFighter } from './fightMethods.js';
import type { DetailedFight } from './generateFight.js';
import { applyGlobalDefenseBonus, initializeMonster } from './getFighters.js';

const sides = (fightData: DetailedFight) => {
	const fighters = getFighters(fightData);
	return {
		attackers: fighters.filter(fighter => fighter.attacker),
		defenders: fighters.filter(fighter => !fighter.attacker)
	};
};

/** Uses up a spell of the castle that is being attacked. False when it does not have it. */
export function spendCastleSpell(fightData: DetailedFight, spell: ClanSpell, announcer: DetailedFighter): boolean {
	if (!fightData.castleSpells?.includes(spell) || fightData.spentSpells?.includes(spell)) return false;
	fightData.spentSpells = [...(fightData.spentSpells ?? []), spell];
	fightData.steps.push({
		action: 'fightText',
		text: { type: 'announce', text: `clanWar.spells.${spell}.name`, announcerFid: announcer.id }
	});
	return true;
}

const flee = (fightData: DetailedFight, fighter: DetailedFighter) => {
	fighter.escaped = true;
	fightData.steps.push({ action: 'leave', fighter: stepFighter(fighter) });
};

/**
 * The spells of a castle that start with the fight (MT: `onStartFight` in Castle.hx), before the first
 * turn. The mirror waits for an attacker to hypnotize: see HYPNOSE. One that would do nothing is kept.
 */
export function startCastleSpells(fightData: DetailedFight) {
	const holds = (spell: ClanSpell) => fightData.castleSpells?.includes(spell);

	if (holds('abomination')) {
		for (const guard of sides(fightData).defenders) flee(fightData, guard);
		const existingMonsters = fightData.fighters.filter(fighter => fighter.type !== FighterType.DINOZ).length;
		const venerable = initializeMonster(
			{ existingMonsters, renfortApplied: 0, wormCalls: 0 },
			null,
			1,
			bossList[Boss.VENERABLE_2],
			fightData.place,
			false,
			fightData.rng
		);
		fightData.fighters.push(venerable);
		fightData.steps.push({ action: 'arrive', fid: venerable.id });
		spendCastleSpell(fightData, 'abomination', venerable);
	}

	for (const [spell, element] of [
		['drought', ElementType.WATER],
		['overload', ElementType.LIGHTNING]
	] as const) {
		const { attackers, defenders } = sides(fightData);
		if (!attackers.length || !defenders.length || !spendCastleSpell(fightData, spell, defenders[0])) continue;
		for (const fighter of [...attackers, ...defenders]) {
			applyGlobalDefenseBonus(fighter, element, -fighter.stats.base[element]);
			fighter.stats.base[element] = 0;
		}
	}

	const { attackers } = sides(fightData);
	if (holds('terror') && attackers.length > 1) {
		const coward = attackers[Math.floor(fightData.rng() * attackers.length)];
		spendCastleSpell(fightData, 'terror', coward);
		flee(fightData, coward);
	}
}
