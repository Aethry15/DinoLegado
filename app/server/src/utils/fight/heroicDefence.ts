import type { ClanHeroicAction } from '@dinorpg/core/models/clan/clanHeroics.js';
import { FightStatus, FightStatusLength } from '@dinorpg/core/models/fight/fightStatus.js';
import { LeaveAnimation } from '@dinorpg/core/models/fight/fightStep.js';
import { NotificationList } from '@dinorpg/core/models/fight/transpiler.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { TIME_BASE, TIME_FACTOR } from '@dinorpg/core/utils/fightConstants.js';

import { addStatus, checkDeaths, getFighters, poison, stepFighter } from './fightMethods.js';
import type { DetailedFight } from './generateFight.js';

/** Turns the hero of `initiative` is ahead of everyone. */
const HERO_LEAD = 2;
const BRAVE_ARMOR = 1.5;

/**
 * The heroic action of a castle's defenders, once everyone has arrived and before the first turn. The
 * goblin that repairs the wall and the ravagers come from outside: here they are only announced.
 */
export function startHeroicDefence(fightData: DetailedFight, action: ClanHeroicAction) {
	const attackers = getFighters(fightData).filter(fighter => fighter.attacker);
	const defenders = getFighters(fightData).filter(fighter => !fighter.attacker);
	if (!attackers.length || !defenders.length) return;
	fightData.steps.push({
		action: 'fightText',
		text: { type: 'announce', text: `fight.heroic.${action}`, announcerFid: defenders[0].id }
	});

	switch (action) {
		case 'farewell':
			for (const fighter of attackers) {
				fighter.escaped = true;
				fightData.steps.push({
					action: 'leave',
					fighter: stepFighter(fighter),
					animation: LeaveAnimation.BLACKHOLE,
					attackerId: defenders[0].id
				});
			}
			checkDeaths(fightData);
			break;
		case 'airDefence':
			for (const fighter of defenders) {
				addStatus(fightData, fighter, FightStatus.KEEP_FLYING, FightStatusLength.INFINITE, false);
				addStatus(fightData, fighter, FightStatus.FLYING);
				fighter.tiredByFlight = true;
			}
			break;
		case 'bloodTaste':
			for (const fighter of defenders) {
				fighter.bonusLife = fighter.maxHp;
				fighter.maxHp += fighter.bonusLife;
				fighter.startingHp += fighter.bonusLife;
				fighter.hp += fighter.bonusLife;
			}
			break;
		case 'initiative': {
			const hero = defenders[Math.floor(fightData.rng() * defenders.length)];
			hero.time =
				Math.min(...getFighters(fightData).map(fighter => fighter.time)) - HERO_LEAD * TIME_BASE * TIME_FACTOR;
			hero.cancelAssaultDodge = true;
			fightData.steps.push({ action: 'notify', fids: [hero.id], notification: NotificationList.InitUp });
			break;
		}
		case 'poisonedArrows':
			for (const fighter of attackers) {
				poison(fightData, fighter, defenders[0], Skill.AURA_PUANTE, FightStatusLength.LONG);
			}
			break;
		case 'immortals':
			for (const fighter of defenders) fighter.invincible = true;
			fightData.steps.push({
				action: 'notify',
				fids: defenders.map(fighter => fighter.id),
				notification: NotificationList.Shield
			});
			break;
		case 'ghosts':
			for (const fighter of defenders) addStatus(fightData, fighter, FightStatus.INTANGIBLE);
			break;
		case 'braveArmor':
			for (const fighter of defenders) fighter.stats.special.armor *= BRAVE_ARMOR;
			fightData.steps.push({
				action: 'notify',
				fids: defenders.map(fighter => fighter.id),
				notification: NotificationList.Shield
			});
			break;
	}
}
