/**
 * This file contains code derived from or adapted from:
 * Eternaltwin DinoRPG
 * Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/utils/translateFightStep.ts
 *
 * Copyright in the original contributions remains with the respective
 * authors and contributors.
 *
 * Modified by DinoRPG Remastered contributors from 2026-02-09 through 2026-04-24.
 * See NOTICE.md and the Git history for provenance and modification details.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { ElementNames } from '@dinorpg/core/models/enums/ElementType.js';
import { SkillVisualEffect } from '@dinorpg/core/models/enums/SkillVisualEffect.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import { BadFightStatus, GoodFightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { FightStep, StepFighter } from '@dinorpg/core/models/fight/fightStep.js';
import { itemNameList } from '@dinorpg/core/models/items/itemNameList.js';
import { type Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { KORGON_RAY } from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { sessionStore } from '../store/sessionStore';
import { formatText } from '../utils/formatText';
import { getSkillEnergy, isRoamingColossus, resolveFightText, resolveMonsterName } from './transpileFight';
import { wandSpell } from './wandShots';

export type TFunction = (key: string, data?: Record<string, string | number>) => string;

const IGNORE_STEPS = ['moveTo', 'moveBack', 'resist', 'notify', 'anim', 'flip', 'attach'];
const DISPLAYED_STATUSES = [...GoodFightStatus, ...BadFightStatus];

const getFighterName = (fighter: StepFighter | number, t: TFunction, fighters: readonly FighterRecap[] = []) => {
	let name = '';
	let attacker: boolean;
	if (typeof fighter === 'number') {
		const tempo = fighters.find(f => f.id === fighter);
		if (!tempo) return name;
		if (tempo.type === FighterType.DINOZ || tempo.type === FighterType.CLONE) {
			name = tempo.name;
		} else {
			name = resolveMonsterName(tempo.name, t);
		}
		attacker = tempo.attacker;
	} else {
		switch (fighter.type) {
			case FighterType.DINOZ:
				name = fighter.name;
				break;
			case FighterType.CLONE:
				name = `${fighter.name} (${t('fight.clone')})`;
				break;
			default:
				name = `${resolveMonsterName(fighter.name, t)} (${fighter.id})`;
				break;
		}
		attacker = fighter.attacker;
	}

	return `${attacker ? ':attack:' : ':defense:'} ${name}`;
};

const getStatusName = (status: string, t: TFunction) => t(`fight.status.${status}`);

/** Empty for the inner skills of some monsters, which have no name: the history leaves them out, like the fight. */
const getSkillName = (skill: Skill, t: TFunction) => {
	const key = `skill.name.${skillList[skill].name}`;
	const name = t(key);
	return name === key ? '' : name;
};

/** Duel of the wands: what whoever has one casts instead of his assault. */
const getCast = ({ id }: StepFighter, fighters: readonly FighterRecap[]) => {
	const fighter = fighters.find(f => f.id === id);
	if (!fighter?.wand) return null;
	return { text: wandSpell(fighter, fighter.wand) === KORGON_RAY ? 'ray' : 'spell', elements: `:${fighter.wand}:` };
};

const getTranslatedString = (fightStep: FightStep, t: TFunction, fighters: readonly FighterRecap[]) => {
	if (IGNORE_STEPS.includes(fightStep.action)) {
		return [''];
	}

	switch (fightStep.action) {
		case 'leave':
			return isRoamingColossus(fightStep.fighter) ? [t(`scenarios.caush.colossus.${fightStep.fighter.name}.fled`)] : [];
		case 'timeLimit':
			return [
				t(`fight.step.${fightStep.action}`, {
					time: fightStep.time
				})
			];
		case 'castle':
			return [t(`fight.step.${fightStep.action}`, { life: fightStep.life, max: fightStep.maxLife })];
		case 'attackCastle':
			return [
				t(`fight.step.${fightStep.action}`, {
					name: getFighterName(fightStep.fid, t),
					damage: fightStep.damage
				})
			];
		case 'timeOut':
			return [t(`fight.step.${fightStep.action}`)];
		case 'prepare':
			const actions: string[] = [];
			fightStep.dinozList.forEach(d => {
				const fighterName = getFighterName(d.fid, t, fighters);
				actions.push(
					t(`fight.step.arrive`, {
						name: fighterName
					})
				);
				d.statusList.forEach(s => {
					if (!DISPLAYED_STATUSES.includes(s)) {
						return;
					}
					actions.push(
						t(`fight.step.addStatus`, {
							fighter: fighterName,
							status: getStatusName(s, t)
						})
					);
				});
			});
			fightStep.monsterList.forEach(m => {
				const fighterName = getFighterName(m.fid, t, fighters);
				actions.push(
					t(`fight.step.arrive`, {
						name: fighterName
					})
				);
				m.statusList.forEach(s => {
					if (!DISPLAYED_STATUSES.includes(s)) {
						return '';
					}
					actions.push(
						t(`fight.step.addStatus`, {
							fighter: fighterName,
							status: getStatusName(s, t)
						})
					);
				});
			});
			return actions;
		case 'resist':
			return [
				t(`fight.step.${fightStep.action}`, {
					dinoz: getFighterName(fightStep.dinoz, t)
				})
			];
		case 'hit': {
			if (fightStep.damage === null) {
				return [
					t(`fight.step.hit-dodge`, {
						fighter: getFighterName(fightStep.fighter, t),
						target: getFighterName(fightStep.target, t)
					})
				];
			} else {
				const cast = fightStep.skill ? null : getCast(fightStep.fighter, fighters);
				if (cast) {
					return [
						t(`fight.step.${cast.text}${fightStep.critical ? '-critical' : ''}`, {
							fighter: getFighterName(fightStep.fighter, t),
							damage: fightStep.damage,
							target: getFighterName(fightStep.target, t),
							elements: cast.elements
						})
					];
				}
				if (fightStep.critical) {
					return [
						t('fight.step.hit-critical', {
							fighter: getFighterName(fightStep.fighter, t),
							damage: fightStep.damage,
							target: getFighterName(fightStep.target, t),
							elements: fightStep.elements.map(element => `:${ElementNames[element]}:`).join(', ')
						})
					];
				} else {
					return [
						t('fight.step.hit', {
							fighter: getFighterName(fightStep.fighter, t),
							damage: fightStep.damage,
							target: getFighterName(fightStep.target, t),
							elements: fightStep.elements.map(element => `:${ElementNames[element]}:`).join(', ')
						})
					];
				}
			}
		}
		case 'moveTo':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fid, t, fighters),
					target: getFighterName(fightStep.tid, t, fighters)
				})
			];
		case 'moveBack':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fid, t, fighters)
				})
			];
		case 'attemptHit': {
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					target: getFighterName(fightStep.target, t)
				})
			];
		}
		case 'death':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t)
				})
			];
		case 'counter':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					opponent: getFighterName(fightStep.opponent, t)
				})
			];
		case 'survive':
			return [
				t(`fight.step.${fightStep.action}`, {
					dinoz: getFighterName(fightStep.dinoz, t)
				})
			];
		case 'skillAnnounce':
			// Las habilidades de jefe sin nombre en el original tampoco se anuncian en el historial.
			if (!getSkillName(fightStep.skill, t)) return [];
			return [
				t(`fight.step.skillAnnounce`, {
					dinoz: getFighterName(fightStep.fid, t, fighters),
					skill: getSkillName(fightStep.skill, t),
					energy: getSkillEnergy(fightStep.skill)
				})
			];
		case 'skillActivate':
			if (!getSkillName(fightStep.skill, t)) return [];
			if (fightStep.targets.length) {
				if (skillList[fightStep.skill].visualEffect == SkillVisualEffect.HEAL) {
					return [
						t(`fight.step.skillActivate-heal-targets`, {
							dinoz: getFighterName(fightStep.fid, t, fighters),
							skill: t(`skill.name.${skillList[fightStep.skill].name}`),
							targets: fightStep.targets.map(target => getFighterName(target.tid, t, fighters)).join(', '),
							heals: fightStep.targets.map(target => target.damages ?? 0).join(', '),
							elements: skillList[fightStep.skill].element.map(element => `:${ElementNames[element]}:`).join(', ')
						})
					];
				} else {
					return [
						t(`fight.step.skillActivate-hit-targets`, {
							dinoz: getFighterName(fightStep.fid, t, fighters),
							skill: t(`skill.name.${skillList[fightStep.skill].name}`),
							targets: fightStep.targets.map(target => getFighterName(target.tid, t, fighters)).join(', '),
							damages: fightStep.targets.map(target => target.damages ?? 0).join(', '),
							elements: skillList[fightStep.skill].element.map(element => `:${ElementNames[element]}:`).join(', ')
						})
					];
				}
			}
			return [
				t(`fight.step.${fightStep.action}`, {
					dinoz: getFighterName(fightStep.fid, t, fighters),
					skill: t(`skill.name.${skillList[fightStep.skill].name}`)
				})
			];
		case 'skillExpire':
			return [
				t(`fight.step.${fightStep.action}`, {
					dinoz: getFighterName(fightStep.dinoz, t),
					skill: t(`skill.name.${skillList[fightStep.skill].name}`)
				})
			];
		case 'looseHp':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fid, t, fighters),
					hp: fightStep.hp
				})
			];
		case 'addStatus':
			if (!DISPLAYED_STATUSES.includes(fightStep.status)) {
				return [''];
			}
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					status: getStatusName(fightStep.status, t)
				})
			];
		case 'removeStatus':
			if (!DISPLAYED_STATUSES.includes(fightStep.status)) {
				return [''];
			}
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					status: getStatusName(fightStep.status, t)
				})
			];
		case 'heal':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					hp: fightStep.hp
				})
			];
		case 'itemUse':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					item: t(`items.name.${itemNameList[fightStep.itemId]}`)
				})
			];
		case 'hypnotize':
			return [
				t('fight.step.capture', {
					fighter: getFighterName(fightStep.target, t)
				})
			];
		case 'gainEnergy':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					energy: fightStep.energy
				})
			];
		case 'newTurn':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t)
				})
			];
		case 'statusTurn':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t)
				})
			];
		case 'tired':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t)
				})
			];
		case 'enchant':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t)
				})
			];
		case 'loseCostume':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fid, t, fighters)
				})
			];
		case 'arrive': {
			const name = getFighterName(fightStep.fid, t, fighters);
			return name ? [t('fight.step.arrive', { name })] : [];
		}
		case 'endHypnosis':
			return [
				t('fight.step.endHypnotize', {
					fighter: getFighterName(fightStep.fighter, t)
				})
			];
		case 'revive':
		case 'reduceEnergy':
		case 'cursed':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t)
				})
			];
		case 'setCostume':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					costume: resolveMonsterName(fightStep.costume, t)
				})
			];
		case 'loseSphere':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					element: `:${ElementNames[fightStep.element]}:`
				})
			];
		case 'stealGold':
			return [
				t(`fight.step.${fightStep.action}`, {
					fighter: getFighterName(fightStep.fighter, t),
					target: getFighterName(fightStep.target, t),
					gold: fightStep.gold
				})
			];
		case 'activateEnvironment':
		case 'expireEnvironment':
			return [
				t(`fight.step.${fightStep.action}`, {
					skill: getSkillName(fightStep.environment, t)
				})
			];
		case 'fightText': {
			const text = resolveFightText(fightStep.text, t);
			if (fightStep.text.type !== 'talk') return [text];
			return [
				t('fight.step.talk', {
					fighter: getFighterName(fightStep.text.speakerFid, t, fighters),
					text
				})
			];
		}
		// Only drawn in the fight.
		case 'notify':
		case 'anim':
		case 'flip':
		case 'attach':
		case 'aura':
		// The server does not send these.
		case 'removeCostume':
		case 'disabledItems':
			return [];
		default:
			// A new kind of step needs its line here to compile. One that this version does not know is left out.
			fightStep satisfies never;
			return [];
	}
};

/** The steps that only carry the id of a fighter take its name from the fighters of that same fight. */
const translateFightStep = (
	fightStep: FightStep,
	t: TFunction,
	fighters: readonly FighterRecap[] = sessionStore().getFightResult?.fighters ?? []
) => {
	return getTranslatedString(fightStep, t, fighters).map(s => formatText(s));
};

export default translateFightStep;
