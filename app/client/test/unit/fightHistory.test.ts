import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { FightStep, StepFighter } from '@dinorpg/core/models/fight/fightStep.js';
import { AuraFxType, LifeEffect, NotificationList } from '@dinorpg/core/models/fight/transpiler.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import translateFightStep from '../../src/fight/translateFightStep';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import { sessionStore } from '../../src/store/sessionStore';

const locales = { ES, EN, FR, DE };
const recap = (id: number, name: string, type: FighterType, attacker: boolean): FighterRecap => ({
	id,
	name,
	type,
	attacker,
	display: name,
	maxHp: 100,
	startingHp: 100,
	energy: 100,
	maxEnergy: 100,
	energyRecovery: 1
});
const fighters = [recap(1, 'Brizna', FighterType.DINOZ, true), recap(-1, 'thief', FighterType.MONSTER, false)];
const [dinoz, thief] = fighters as [StepFighter, StepFighter];

/** One of each kind of step a fight can have. */
const steps: { [Action in FightStep['action']]: Extract<FightStep, { action: Action }> } = {
	timeLimit: { action: 'timeLimit', time: 300 },
	timeOut: { action: 'timeOut', delta: 10 },
	prepare: {
		action: 'prepare',
		dinozList: [{ fid: 1, statusList: [FightStatus.FLYING] }],
		monsterList: [{ fid: -1, statusList: [FightStatus.ASLEEP] }]
	},
	arrive: { action: 'arrive', fid: -1 },
	leave: { action: 'leave', fighter: thief },
	resist: { action: 'resist', dinoz },
	hit: { action: 'hit', fighter: dinoz, target: thief, damage: 12, critical: false, elements: [ElementType.FIRE] },
	attemptHit: { action: 'attemptHit', fighter: dinoz, target: thief },
	death: { action: 'death', fighter: thief },
	moveTo: { action: 'moveTo', fid: 1, tid: -1 },
	counter: { action: 'counter', fighter: dinoz, opponent: thief },
	moveBack: { action: 'moveBack', fid: 1 },
	survive: { action: 'survive', dinoz },
	skillAnnounce: { action: 'skillAnnounce', fid: 1, skill: Skill.AMAZONIE },
	skillActivate: {
		action: 'skillActivate',
		fid: 1,
		skill: Skill.LANCER_DE_ROCHE,
		targets: [{ tid: -1, damages: 15 }]
	},
	skillExpire: { action: 'skillExpire', dinoz, skill: Skill.AMAZONIE },
	notify: { action: 'notify', fids: [1], notification: NotificationList.InitUp },
	looseHp: { action: 'looseHp', fid: 1, hp: 4, fx: LifeEffect.Normal },
	heal: { action: 'heal', fighter: dinoz, hp: 9, fx: LifeEffect.Heal },
	addStatus: { action: 'addStatus', fighter: dinoz, status: FightStatus.POISONED },
	removeStatus: { action: 'removeStatus', fighter: dinoz, status: FightStatus.POISONED },
	itemUse: { action: 'itemUse', fighter: dinoz, itemId: Item.CLOUD_BURGER },
	activateEnvironment: { action: 'activateEnvironment', environment: Skill.AMAZONIE },
	expireEnvironment: { action: 'expireEnvironment', environment: Skill.AMAZONIE },
	setCostume: { action: 'setCostume', fighter: dinoz, costume: monsterList.FRUTOX_DEFENDER.name },
	removeCostume: { action: 'removeCostume', fighter: dinoz },
	hypnotize: { action: 'hypnotize', fighter: dinoz, target: thief },
	endHypnosis: { action: 'endHypnosis', fighter: dinoz, ally: dinoz },
	gainEnergy: { action: 'gainEnergy', fighter: dinoz, energy: 20 },
	reduceEnergy: { action: 'reduceEnergy', fighter: dinoz },
	loseSphere: { action: 'loseSphere', fighter: dinoz, element: ElementType.WATER },
	disabledItems: { action: 'disabledItems', fighter: dinoz, items: [Item.CLOUD_BURGER] },
	stealGold: { action: 'stealGold', fighter: thief, target: dinoz, gold: 110 },
	cursed: { action: 'cursed', fighter: dinoz },
	revive: { action: 'revive', fighter: dinoz },
	newTurn: { action: 'newTurn', fighter: dinoz, delta: 1 },
	statusTurn: { action: 'statusTurn', fighter: dinoz, delta: 1 },
	tired: { action: 'tired', fighter: dinoz },
	flip: { action: 'flip', fid: 1 },
	anim: { action: 'anim', fid: 1, anim: 'attack' },
	attach: { action: 'attach', fid: 1, fx: 'fx' },
	loseCostume: { action: 'loseCostume', fid: 1, currentHp: 10 },
	fightText: {
		action: 'fightText',
		text: { type: 'talk', text: 'scenarios.magnet.texts.initialAmbushRescue', speakerFid: -1 }
	},
	aura: { action: 'aura', fid: 1, type: AuraFxType.Line, color: '0xFF3366' },
	enchant: { action: 'enchant', fighter: dinoz }
};

function translator(locale: keyof typeof locales) {
	const { global } = createI18n({
		legacy: false,
		locale,
		messages: { [locale]: locales[locale] },
		fallbackLocale: false,
		missingWarn: false
	});
	return (key: string, data: Record<string, string | number> = {}) => global.t(key, data);
}
const read = (step: FightStep, locale: keyof typeof locales = 'ES') =>
	translateFightStep(step, translator(locale), fighters)
		.map(line =>
			line
				.replace(/<img[^>]*alt="(attack|defense)"[^>]*> ?/g, '')
				.replace(/<img[^>]*alt="([^"]*)"[^>]*>/g, '[$1]')
				.replace(/<\/?strong>/g, '')
		)
		.join('\n');

describe('History of a fight', () => {
	// The names come from the fight itself: the recovered results are not in the session.
	beforeEach(() => setActivePinia(createPinia()));

	it.each(Object.keys(locales) as (keyof typeof locales)[])(
		'%s: never shows the data of a step, a key nor an empty name',
		locale => {
			for (const step of Object.values(steps)) {
				const html = translateFightStep(step, translator(locale), fighters).join('\n');
				expect(html, step.action).not.toMatch(/[{}]/);
				expect(html, step.action).not.toMatch(/\b(?:fight|skill|items|scenarios)\.\w/);
				expect(html, step.action).not.toMatch(/<strong>\s*<\/strong>|> <\/strong>|undefined|null/);
			}
		}
	);

	it('tells what used to come out as code', () => {
		const thiefName = ES.fight.monster.thief;
		expect(read(steps.arrive)).toBe(`¡${thiefName} ha llegado!`);
		expect(read(steps.revive)).toBe('¡Brizna vuelve a levantarse!');
		expect(read(steps.activateEnvironment)).toBe('Amazonía se extiende por todo el campo de batalla.');
		expect(read(steps.expireEnvironment)).toBe('Amazonía desaparece del campo de batalla.');
		expect(read(steps.setCostume)).toBe('Brizna se ha transformado en Guardia Frutox.');
		expect(read(steps.cursed)).toBe('¡Brizna ha sido maldecido!');
		expect(read(steps.endHypnosis)).toBe('Brizna ya no está hipnotizado y ha vuelto a su bando original.');
		expect(read(steps.reduceEnergy)).toBe('La energía de Brizna se debilita.');
		expect(read(steps.loseSphere)).toBe('Brizna pierde sus competencias esféricas [eau] por el resto del combate.');
		expect(read(steps.stealGold)).toBe(`${thiefName} (-1) ha robado 110 monedas de oro a Brizna.`);
		expect(read(steps.fightText)).toBe(`${thiefName}: «${ES.scenarios.magnet.texts.initialAmbushRescue}»`);
	});

	it('leaves out what is only drawn, the skills without a name and the steps it does not know', () => {
		for (const step of [steps.aura, steps.notify, steps.anim, steps.attach, steps.flip]) expect(read(step)).toBe('');
		const { skillActivate } = steps;
		expect(read({ ...skillActivate, skill: Skill.M_INFINITE_REINFORCEMENTS, targets: [] })).toBe('');
		expect(read({ ...skillActivate, skill: Skill.M_DEMYOM_HEAL, targets: [] })).toBe('');
		expect(read({ action: 'somethingNew', fid: 1 } as unknown as FightStep)).toBe('');
	});

	it('takes the names from its own fight, whatever the last one in the session was', () => {
		sessionStore().setFightResult({
			fighters: [recap(1, 'Otro', FighterType.DINOZ, true)],
			history: [],
			result: true,
			goldEarned: 0,
			xpEarned: 0,
			levelUp: false,
			totalHpLost: 0,
			hpLost: [],
			itemsUsed: [],
			place: PlaceEnum.DINOVILLE
		});
		expect(read(steps.looseHp)).toBe('Brizna ha perdido 4 PV.');
		expect(read(steps.skillAnnounce)).toContain('Brizna usa Amazonía');
	});
});
