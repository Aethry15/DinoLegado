import { CLAN_HEROIC_ACTIONS } from '@dinorpg/core/models/clan/clanHeroics.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { SkillVisualEffect } from '@dinorpg/core/models/enums/SkillVisualEffect.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import { type FightStep, LeaveAnimation, type StepFighter } from '@dinorpg/core/models/fight/fightStep.js';
import {
	AuraFxType,
	DinoAction,
	FighterProperty,
	FinishState,
	LifeEffect,
	SkillFxType,
	StatusEffect
} from '@dinorpg/core/models/fight/transpiler.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import translateFightStep from '../../src/fight/translateFightStep';
import {
	DEFAULT_FIGHT_MARGIN_BOTTOM,
	resolveFighterDisplay,
	resolveFighterSize,
	resolveFightingPlace,
	resolveMonsterName,
	transpileFight
} from '../../src/fight/transpileFight';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import { sessionStore } from '../../src/store/sessionStore';

const keys = [
	'frking',
	'frutox',
	'muking',
	'mugard',
	'veginf',
	'cuzbos',
	'singmu',
	'singm2',
	'minimo',
	'minim2',
	'mosqui',
	'mantoo',
	'ffrutx',
	'goupignon',
	'goupi',
	'pira'
];

const recap = (fixture: Partial<FighterRecap> = {}): FighterRecap => ({
	id: 1,
	type: FighterType.DINOZ,
	name: 'Brizna',
	display: 'dinoz:demo',
	attacker: true,
	maxHp: 100,
	startingHp: 100,
	energy: 100,
	maxEnergy: 100,
	energyRecovery: 1,
	...fixture
});
const t = (key: string) => key;
const owner: StepFighter = { id: 1, type: FighterType.DINOZ, name: 'Brizna', attacker: true };
const caught: StepFighter = { id: 2, type: FighterType.MONSTER, name: 'goupignon', attacker: true };

const frutoxReveal = (): FightStep[] => [
	{ action: 'cursed', fighter: owner },
	{ action: 'setCostume', fighter: owner, costume: monsterList.FRUTOX_DEFENDER.name }
];

it('keeps the replay and the new guards when a defeated Vegetox calls reinforcements', () => {
	const guard = recap({ id: -1, name: 'veginf', display: 'mugard', type: FighterType.MONSTER, attacker: false });
	const visual = transpileFight(
		[recap(), guard, { ...guard, id: -2 }, { ...guard, id: -3 }],
		[
			{ action: 'arrive', fid: 1 },
			{ action: 'arrive', fid: -1 },
			{ action: 'death', fighter: guard },
			{ action: 'skillActivate', fid: -1, skill: Skill.M_INFINITE_REINFORCEMENTS, targets: [] },
			{ action: 'arrive', fid: -2 },
			{ action: 'arrive', fid: -3 }
		],
		t,
		false
	);
	expect(visual?.filter(step => step.action === DinoAction.ADD).map(step => step.fighter.fid)).toEqual([1, -1, -2, -3]);
	expect(visual?.at(-1)?.action).toBe(DinoAction.FINISH);
});

describe('Lanzarroca', () => {
	it.each([1, 15, 108, 0, null])('plays one rock with the server result %s', damages => {
		setActivePinia(createPinia());
		const enemy = recap({
			id: -1,
			name: 'goupignon',
			attacker: false,
			type: FighterType.MONSTER,
			display: 'goupignon'
		});
		const steps: FightStep[] = [
			{ action: 'prepare', dinozList: [{ fid: 1, statusList: [] }], monsterList: [{ fid: -1, statusList: [] }] },
			{ action: 'skillAnnounce', fid: 1, skill: Skill.LANCER_DE_ROCHE },
			{ action: 'skillActivate', fid: 1, skill: Skill.LANCER_DE_ROCHE, targets: [{ tid: -1, damages }] }
		];
		const history = transpileFight([recap(), enemy], steps, t, true);
		expect(history?.filter(step => step.action === DinoAction.SKILL)).toMatchObject([
			{ skill: SkillVisualEffect.PROJECTILE, details: { fid: 1, fx: 'rocher', targets: [{ id: -1, life: damages }] } }
		]);
	});
});

describe('Rapacarapace attacks', () => {
	it.each(Object.entries({ ES, EN, DE, FR }))('names the attacker and spell in both views (%s)', (locale, messages) => {
		setActivePinia(createPinia());
		const { global } = createI18n({ legacy: false, locale, messages: { [locale]: messages }, fallbackLocale: false });
		const translate = (key: string, data = {}) => global.t(key, data);
		for (const [name, skill, label, effect] of [
			['rapaca', Skill.M_AIR_BLADE, messages.skill.name.AirBlade, SkillVisualEffect.MISTRAL],
			['rapac2', Skill.M_TORNADO, messages.skill.name.Tornado, SkillVisualEffect.TORNADE]
		] as const) {
			const enemy = recap({ id: -1, name, attacker: false, type: FighterType.MONSTER, display: name });
			expect(resolveFighterDisplay(enemy)).toBe('rapaca');
			if (locale === 'ES' && skill === Skill.M_AIR_BLADE) expect(label).toBe('Cuchilla de aire');
			const fighters = [recap(), enemy];
			const steps: FightStep[] = [
				{ action: 'prepare', dinozList: [{ fid: 1, statusList: [] }], monsterList: [{ fid: -1, statusList: [] }] },
				{ action: 'skillAnnounce', fid: -1, skill },
				{ action: 'skillActivate', fid: -1, skill, targets: [{ tid: 1, damages: 41 }] }
			];
			sessionStore().setFightResult({
				fighters,
				history: steps,
				result: true,
				goldEarned: 0,
				xpEarned: 0,
				levelUp: false,
				totalHpLost: 41,
				hpLost: [],
				itemsUsed: [],
				place: PlaceEnum.DINOVILLE
			});
			const lines = steps.slice(1).map(step => translateFightStep(step, translate).join(' '));
			for (const line of lines) {
				expect(line).toContain(messages.fight.monster[name]);
				expect(line).toContain(label);
				expect(line).not.toContain('skill.name.');
			}
			expect(lines[1]).toContain('41');
			expect(lines[1]).toContain('Brizna');
			const history = transpileFight(fighters, steps, translate, true);
			expect(history).toContainEqual({ action: DinoAction.ANNOUNCE, fid: -1, message: label });
			expect(history?.filter(s => s.action === DinoAction.SKILL)).toMatchObject([
				{ skill: effect, details: { fid: -1, targets: [{ id: 1, life: 41 }] } }
			]);
		}
	});
});

describe('Karinbao and roaming Colossi', () => {
	it('uses available scenes for the tower and both directions of travel', () => {
		expect(resolveFightingPlace(PlaceEnum.GO_TO_KARINBAO_TOWER)?.bg).toBe('tourbt');
		expect(resolveFightingPlace(PlaceEnum.TOURUP)?.bg).toBe('tourbt');
		expect(resolveFightingPlace(PlaceEnum.GO_TO_CELESTIAL_ISLAND)?.bg).toBe('i_voie');
		expect(resolveFightingPlace(PlaceEnum.GO_TO_GORGES_PROFONDES)?.bg).toBe('gorges');
		expect(resolveFightingPlace(PlaceEnum.GO_TO_STEPPES)?.bg).toBe('s_desertEnt');
		expect(resolveFightingPlace(PlaceEnum.GOTOST)?.bg).toBe('s_caushDoor');
		expect(resolveFightingPlace(PlaceEnum.GO_TO_KARINBAO_TOWER, 's_dnv')?.bg).toBe('s_dnv');
	});

	it.each(['arcadu', 'behemu', 'serpe'])(
		'shows the five allies before %s enters and keeps survivors on screen',
		name => {
			const party = Array.from({ length: 5 }, (_, i) => recap({ id: i + 1 }));
			const boss = recap({ id: -1, name, type: FighterType.BOSS, attacker: false, display: name });
			const steps: FightStep[] = [
				{
					action: 'prepare',
					dinozList: party.map(f => ({ fid: f.id, statusList: [] })),
					monsterList: [{ fid: boss.id, statusList: [] }]
				}
			];
			const history = transpileFight([...party, boss], steps, t, true)!;
			const allies = history
				.slice(
					0,
					history.findIndex(s => s.action === DinoAction.DISPLAY)
				)
				.flatMap(s => (s.action === DinoAction.ADD ? [s.fighter] : []));
			expect(allies.map(f => f.fid)).toEqual([1, 2, 3, 4, 5]);
			expect(new Set(allies.map(f => f.y)).size).toBe(5);
			expect(allies.every(f => f.dino && f.side && f.x !== undefined && f.x > 0 && f.x < 200)).toBe(true);
			expect(history.at(-1)).toMatchObject({ action: DinoAction.FINISH, left: FinishState.STAND });
		}
	);

	it.each(['arcadu', 'behemu', 'serpe'])('shows %s escaping instead of dying in the replay and log', name => {
		const boss = recap({ id: -1, name, type: FighterType.BOSS, attacker: false, display: name });
		const leave: FightStep = { action: 'leave', fighter: boss };
		const steps: FightStep[] = [
			{ action: 'prepare', dinozList: [{ fid: 1, statusList: [] }], monsterList: [{ fid: -1, statusList: [] }] },
			leave
		];
		const visual = transpileFight([recap(), boss], steps, t, true)!;
		expect(visual).toContainEqual({ action: DinoAction.ESCAPE, fid: -1 });
		expect(visual.some(step => step.action === DinoAction.DEAD)).toBe(false);
		expect(translateFightStep(leave, t).join(' ')).toContain(`scenarios.caush.colossus.${name}.fled`);
	});

	it('keeps the usual victory exit in other encounters', () => {
		expect(transpileFight([], [], t, true)?.at(-1)).toMatchObject({ left: FinishState.RUN });
	});
});

describe('Biosha in his final phase', () => {
	it.each([
		['biosha_rage', { x: 285, y: 262 }, true],
		['', {}, false]
	])('stands in front, whole and still, only with his other look (%s)', (display, place, fixed) => {
		setActivePinia(createPinia());
		const boss = recap({ id: -1, name: 'biosha', attacker: false, type: FighterType.BOSS, display });
		const steps: FightStep[] = [
			{ action: 'prepare', dinozList: [{ fid: 1, statusList: [] }], monsterList: [{ fid: -1, statusList: [] }] }
		];
		const added = transpileFight([recap(), boss], steps, t, true)?.flatMap(step =>
			step.action === DinoAction.ADD ? [step.fighter] : []
		);
		const biosha = added?.find(fighter => fighter.fid === -1);
		expect({ x: biosha?.x, y: biosha?.y }).toEqual({ x: undefined, y: undefined, ...place });
		expect(biosha?.props.includes(FighterProperty.Static)).toBe(fixed);
		const dino = added?.find(fighter => fighter.fid === 1);
		expect([dino?.x, dino?.props.includes(FighterProperty.Static)]).toEqual([undefined, false]);
	});
});

describe('Stationary boss attacks', () => {
	it.each(['morg2', 'grizor', 'grizo2', 'grizo3', 'serpe', 'sofia'])(
		'%s attacks once and applies only the recorded damage to each target',
		name => {
			const boss = recap({ id: -1, type: FighterType.BOSS, name, display: name, attacker: false });
			const targets = [
				{ tid: 1, damages: 13 },
				{ tid: 2, damages: 0 },
				{ tid: 3, damages: null },
				{ tid: -2, damages: 19 }
			];
			const party = targets.map(({ tid }) => recap({ id: tid }));
			const history = transpileFight(
				[...party, boss],
				[
					{
						action: 'prepare',
						dinozList: party.map(f => ({ fid: f.id, statusList: [] })),
						monsterList: [{ fid: boss.id, statusList: [] }]
					},
					{ action: 'skillActivate', fid: boss.id, skill: Skill.M_GRIZOU, targets }
				],
				t,
				false
			);
			expect(history?.filter(step => step.action === DinoAction.SKILL)).toEqual([
				{ action: DinoAction.SKILL, skill: SkillVisualEffect.ANIM, details: { fid: -1, anim: 'attack' } }
			]);
			expect(history?.filter(step => step.action === DinoAction.LOST)).toEqual([
				{ action: DinoAction.LOST, fid: 1, amount: 13, lifeFx: { fx: LifeEffect.Normal } },
				{ action: DinoAction.LOST, fid: -2, amount: 19, lifeFx: { fx: LifeEffect.Normal } }
			]);
			expect(history?.some(step => step.action === DinoAction.DAMAGES)).toBe(false);
		}
	);
});

describe('Yakuzi clones', () => {
	it.each(['yakuzi', undefined])('uses the boss sprite at normal scale for a 1 HP clone with display %s', display => {
		const clone = recap({
			id: -2,
			type: FighterType.CLONE,
			name: 'yakuzi',
			display,
			maxHp: 1,
			startingHp: 1,
			attacker: false
		});
		const visual = transpileFight([clone], [{ action: 'arrive', fid: clone.id }], t, false);
		expect(visual?.find(step => step.action === DinoAction.ADD)).toMatchObject({
			fighter: { fid: -2, dino: false, gfx: 'yakuzi', scale: 1, life: 1, maxLife: 1, side: false }
		});
	});
	it('keeps the appearance of a cloned player Dino named yakuzi', () => {
		const clone = recap({ type: FighterType.CLONE, name: 'yakuzi', display: 'dinoz:demo', maxHp: 150 });
		const visual = transpileFight([clone], [{ action: 'arrive', fid: clone.id }], t, true);
		expect(visual?.find(step => step.action === DinoAction.ADD)).toMatchObject({
			fighter: { dino: true, gfx: 'demo', scale: 1.5 }
		});
	});
});

describe('Demyom victory appearance', () => {
	it('projects one Demyom group attack and uses its recorded damage in the Frutox reveal', () => {
		const demyom = -1;
		const second = 3;
		const history: FightStep[] = [
			{ action: 'arrive', fid: owner.id },
			{ action: 'arrive', fid: second },
			{ action: 'arrive', fid: demyom },
			{ action: 'addStatus', fighter: owner, status: FightStatus.INTANGIBLE },
			{
				action: 'skillActivate',
				fid: demyom,
				skill: Skill.M_DEMYOM_ATTACK,
				targets: [
					{ tid: second, damages: 4 },
					{ tid: owner.id, damages: 7 }
				]
			},
			{ action: 'heal', fighter: owner, hp: 2, fx: LifeEffect.Heal },
			...frutoxReveal()
		];
		const original = structuredClone(history);
		const visual = transpileFight(
			[
				recap({ startingHp: 93 }),
				recap({ id: second }),
				recap({ id: demyom, type: FighterType.MONSTER, name: 'cuzbos', display: 'singmu', attacker: false })
			],
			history,
			t,
			true
		);

		expect(
			visual?.filter(step => step.action === DinoAction.SKILL && step.skill !== SkillVisualEffect.AURA)
		).toMatchObject([
			{
				action: DinoAction.SKILL,
				skill: SkillVisualEffect.CREPUSCULE,
				details: {
					fid: demyom,
					targets: [
						{ id: second, life: 4 },
						{ id: owner.id, life: 7 }
					]
				}
			}
		]);
		expect(visual?.filter(step => step.action === DinoAction.ADD).at(-1)).toMatchObject({
			fighter: { fid: owner.id, gfx: 'frutox', life: 88, maxLife: 100 }
		});
		expect(visual?.filter(step => step.action === DinoAction.FINISH)).toHaveLength(1);
		expect(history).toEqual(original);
	});

	it('projects the original black aura and one Frutox reveal before continued healing and the cartela', () => {
		const history: FightStep[] = [
			{ action: 'arrive', fid: owner.id },
			{ action: 'arrive', fid: caught.id },
			{ action: 'addStatus', fighter: owner, status: FightStatus.INTANGIBLE },
			{ action: 'addStatus', fighter: owner, status: FightStatus.ASLEEP },
			{ action: 'removeStatus', fighter: owner, status: FightStatus.ASLEEP },
			{ action: 'looseHp', fid: owner.id, hp: 11, fx: LifeEffect.Normal },
			{ action: 'skillActivate', fid: caught.id, skill: Skill.BOULE_DE_FEU, targets: [{ tid: owner.id, damages: 5 }] },
			{ action: 'heal', fighter: owner, hp: 3, fx: LifeEffect.Heal },
			...frutoxReveal(),
			{ action: 'heal', fighter: owner, hp: 8, fx: LifeEffect.Heal }
		];
		const original = structuredClone(history);
		const visual = transpileFight(
			[recap({ energy: 65, maxEnergy: 97 }), recap({ id: caught.id, type: FighterType.MONSTER })],
			history,
			t,
			true,
			undefined,
			{ type: 'message', text: 'fight.victory' },
			false,
			'victory'
		);
		const aura = visual?.findIndex(
			action => action.action === DinoAction.SKILL && action.skill === SkillVisualEffect.AURA
		);
		expect(aura).toBeGreaterThan(0);
		expect(visual?.slice(aura!, aura! + 6)).toMatchObject([
			{ action: DinoAction.SKILL, details: { fid: 1, type: AuraFxType.Line, color: '0x000000' } },
			{ action: DinoAction.ESCAPE, fid: 1 },
			{
				action: DinoAction.ADD,
				fighter: { fid: 1, gfx: 'frutox', life: 87, maxLife: 100, dino: false, side: true, name: 'Brizna' }
			},
			{ action: DinoAction.MAXENERGY, fighters: [{ fid: 1, energy: 97 }] },
			{ action: DinoAction.ENERGY, fighters: [{ fid: 1, energy: 65 }] },
			{ action: DinoAction.STATUS, fid: 1, status: StatusEffect.Intang }
		]);
		expect(visual?.slice(-3)).toMatchObject([
			{ action: DinoAction.REGEN, fid: 1, amount: 8 },
			{ action: DinoAction.TEXT, message: 'fight.victory' },
			{ action: DinoAction.FINISH }
		]);
		expect(history).toEqual(original);
	});

	it.each([Monster.VEGETOX_GUARD, Monster.GOBLIN])('leaves equipped costume %s in front of the curse', costume => {
		const history: FightStep[] = [
			{ action: 'prepare', dinozList: [{ fid: owner.id, statusList: [], costume }], monsterList: [] },
			...frutoxReveal()
		];
		const visual = transpileFight([recap()], history, t, true);
		expect(visual?.filter(action => action.action === DinoAction.ADD)).toMatchObject([
			{ fighter: { gfx: monsterList[costume].display || monsterList[costume].name } }
		]);
		expect(visual).toContainEqual({
			action: DinoAction.SKILL,
			skill: SkillVisualEffect.AURA,
			details: { fid: owner.id, type: AuraFxType.Line, color: '0x000000' }
		});
		expect(visual?.some(action => action.action === DinoAction.ESCAPE)).toBe(false);
	});

	it('reveals an existing curse after legitimate costume loss with one reentry and the recorded life', () => {
		const history: FightStep[] = [
			{
				action: 'prepare',
				dinozList: [{ fid: owner.id, statusList: [FightStatus.FLYING], costume: Monster.VEGETOX_GUARD }],
				monsterList: []
			},
			{ action: 'loseCostume', fid: owner.id, currentHp: 31 },
			{ action: 'setCostume', fighter: owner, costume: 'frutox' }
		];
		const visual = transpileFight([recap({ costume: monsterList.FRUTOX_DEFENDER })], history, t, false);
		expect(
			visual?.filter(action => action.action === DinoAction.ADD || action.action === DinoAction.ESCAPE)
		).toMatchObject([
			{ action: DinoAction.ADD, fighter: { gfx: 'mugard' } },
			{ action: DinoAction.ESCAPE, fid: 1 },
			{ action: DinoAction.ADD, fighter: { fid: 1, gfx: 'frutox', life: 31 } }
		]);
		expect(visual?.at(-2)).toEqual({ action: DinoAction.STATUS, fid: 1, status: StatusEffect.Fly });
	});

	it.each(['leave', 'death'] as const)(
		'keeps the FINISH after a %s without targeting a missing or dead model',
		action => {
			const history: FightStep[] = [
				{ action: 'arrive', fid: owner.id },
				{ action, fighter: owner },
				...frutoxReveal(),
				{ action: 'fightText', text: { type: 'message', text: 'fight.ending' } }
			];
			const visual = transpileFight([recap()], history, t, true);
			expect(visual?.filter(step => step.action === DinoAction.ADD)).toHaveLength(1);
			expect(visual?.some(step => step.action === DinoAction.SKILL)).toBe(false);
			expect(visual?.slice(-2)).toMatchObject([
				{ action: DinoAction.TEXT, message: 'fight.ending' },
				{ action: DinoAction.FINISH }
			]);
		}
	);

	it('permits the transformation when resurrection has restored life and presence', () => {
		const history: FightStep[] = [
			{ action: 'arrive', fid: owner.id },
			{ action: 'looseHp', fid: owner.id, hp: 100, fx: LifeEffect.Normal },
			{ action: 'death', fighter: owner },
			{ action: 'revive', fighter: owner },
			{ action: 'heal', fighter: owner, hp: 18, fx: LifeEffect.Heal },
			...frutoxReveal()
		];
		const visual = transpileFight([recap()], history, t, true);
		expect(visual?.filter(action => action.action === DinoAction.ADD)).toMatchObject([
			{ fighter: { gfx: 'demo', life: 100 } },
			{ fighter: { gfx: 'frutox', life: 18 } }
		]);
	});

	it('retains old appearances and presents a later cured Dinoz directly from the new receipt', () => {
		const history: FightStep[] = [{ action: 'arrive', fid: owner.id }];
		const beforeCure = transpileFight([recap({ costume: monsterList.FRUTOX_DEFENDER })], history, t, false);
		const afterCure = transpileFight([recap()], history, t, true);
		expect(beforeCure?.[0]).toMatchObject({ action: DinoAction.ADD, fighter: { fid: 1, dino: false, gfx: 'frutox' } });
		expect(afterCure?.[0]).toMatchObject({ action: DinoAction.ADD, fighter: { fid: 1, dino: true, gfx: 'demo' } });
	});

	it.each(['defeat', 'tie', 'timeout'] as const)('does not project a new paired curse in %s', outcome => {
		const history: FightStep[] = [{ action: 'arrive', fid: owner.id }, ...frutoxReveal()];
		const visual = transpileFight([recap()], history, t, false, undefined, undefined, undefined, outcome);
		expect(visual?.filter(action => action.action === DinoAction.ADD)).toHaveLength(1);
		expect(visual?.some(action => action.action === DinoAction.SKILL)).toBe(false);
		expect(visual?.at(-1)).toMatchObject({ action: DinoAction.FINISH });
	});
});

describe('Monster Island fight presentation', () => {
	it.each(Object.entries({ DE, EN, ES, FR }))('renders tie and timeout explicitly in %s', (locale, messages) => {
		const i18n = createI18n({ legacy: false, locale, messages: { [locale]: messages }, missingWarn: false });
		const translate = (key: string) => i18n.global.t(key);
		for (const outcome of ['tie', 'timeout'] as const) {
			const key = `fight.outcome.${outcome}`;
			expect(i18n.global.te(key)).toBe(true);
			const expected = { action: DinoAction.TEXT, message: translate(key) };
			const animation = transpileFight([], [], translate, false, undefined, undefined, undefined, outcome);
			expect(animation?.at(-2)).toEqual(expected);
			expect(animation?.at(-1)).toMatchObject({ action: DinoAction.FINISH });
		}
		expect(translate('fight.outcome.tie')).not.toBe(translate('fight.outcome.timeout'));
		expect(translate('fight.outcome.legacy')).not.toBe(translate('fight.lose'));
	});

	it('continues the cartela after regeneration of a withdrawn fighter, without altering the receipt', () => {
		const history: FightStep[] = [
			{ action: 'arrive', fid: owner.id },
			{ action: 'arrive', fid: caught.id },
			{ action: 'heal', fighter: owner, hp: 2, fx: LifeEffect.Heal },
			{ action: 'leave', fighter: owner },
			{ action: 'heal', fighter: owner, hp: 1, fx: LifeEffect.Heal },
			{ action: 'heal', fighter: owner, hp: 0, fx: LifeEffect.Heal },
			{ action: 'heal', fighter: caught, hp: 3, fx: LifeEffect.Heal },
			{ action: 'fightText', text: { type: 'message', text: 'fight.testEnding' } }
		];
		const original = structuredClone(history);
		const animation = transpileFight([recap(), recap({ id: caught.id })], history, t, false);
		expect(
			animation
				?.filter(step => step.action !== DinoAction.ENERGY && step.action !== DinoAction.MAXENERGY)
				.map(step => step.action)
		).toEqual([
			DinoAction.ADD,
			DinoAction.ADD,
			DinoAction.REGEN,
			DinoAction.ESCAPE,
			DinoAction.REGEN,
			DinoAction.TEXT,
			DinoAction.FINISH
		]);
		expect(animation?.filter(step => step.action === DinoAction.REGEN)).toMatchObject([
			{ fid: owner.id, amount: 2 },
			{ fid: caught.id, amount: 3 }
		]);
		expect(animation?.at(-2)).toEqual({ action: DinoAction.TEXT, message: 'fight.testEnding' });
		expect(history).toEqual(original);
	});

	it('lets a Mantooze act again after group healing without a separate revive event', () => {
		const ally = { ...caught, id: -2, attacker: false, name: 'mantoo' };
		const history: FightStep[] = [
			{ action: 'arrive', fid: ally.id },
			{ action: 'death', fighter: ally },
			{ action: 'heal', fighter: ally, hp: 1, fx: LifeEffect.Heal },
			{ action: 'skillAnnounce', fid: ally.id, skill: Skill.M_HEAL_GROUP }
		];
		const animation = transpileFight([recap(ally)], history, t, true);
		expect(animation?.filter(step => step.action === DinoAction.ADD)).toHaveLength(1);
		expect(animation).toContainEqual(expect.objectContaining({ action: DinoAction.REGEN, fid: -2, amount: 1 }));
		expect(animation).toContainEqual(expect.objectContaining({ action: DinoAction.ANNOUNCE, fid: -2 }));
		expect(animation?.at(-1)?.action).toBe(DinoAction.FINISH);
	});

	it('keeps visual regeneration for revival and for a withdrawn fighter explicitly added again', () => {
		const history: FightStep[] = [
			{ action: 'arrive', fid: owner.id },
			{ action: 'death', fighter: owner },
			{ action: 'revive', fighter: owner },
			{ action: 'heal', fighter: owner, hp: 15, fx: LifeEffect.Heal },
			{ action: 'leave', fighter: owner },
			{ action: 'arrive', fid: owner.id },
			{ action: 'heal', fighter: owner, hp: 2, fx: LifeEffect.Heal }
		];
		const animation = transpileFight([recap()], history, t, false);
		expect(animation?.filter(step => step.action === DinoAction.REGEN)).toMatchObject([
			{ fid: owner.id, amount: 0 },
			{ fid: owner.id, amount: 15 },
			{ fid: owner.id, amount: 2 }
		]);
		expect(animation?.map(step => step.action)).toContain(DinoAction.DEAD);
	});

	it('plays no aura on a fighter that has fallen or left, which would stop the replay', () => {
		const aura: FightStep = { action: 'aura', fid: owner.id, type: AuraFxType.Spiral, color: '0xFF3366' };
		const auras = (...before: FightStep[]) =>
			transpileFight([recap()], [{ action: 'arrive', fid: owner.id }, ...before, aura], t, false)?.filter(
				step => step.action === DinoAction.SKILL && step.skill === SkillVisualEffect.AURA
			).length;
		expect(auras()).toBe(1);
		expect(auras({ action: 'death', fighter: owner })).toBe(0);
		expect(auras({ action: 'leave', fighter: owner })).toBe(0);
		expect(auras({ action: 'death', fighter: owner }, { action: 'revive', fighter: owner })).toBe(1);
	});

	it('draws the hole of the dimensional powder although its owner went through it first', () => {
		const leave = (fighter: StepFighter): FightStep => ({
			action: 'leave',
			fighter,
			animation: LeaveAnimation.BLACKHOLE,
			attackerId: owner.id
		});
		const animation = transpileFight(
			[recap(), recap({ id: caught.id })],
			[{ action: 'arrive', fid: owner.id }, { action: 'arrive', fid: caught.id }, leave(owner), leave(caught)],
			t,
			false
		);
		expect(
			animation?.flatMap(step =>
				step.action === DinoAction.SKILL && step.skill === SkillVisualEffect.HOLE ? [step.details.fid] : []
			)
		).toEqual([owner.id, caught.id]);
	});

	it('preserves historical replay timing and the original victory cartela', () => {
		const old = transpileFight([], [], t, false);
		expect(old?.some(step => step.action === DinoAction.TEXT)).toBe(false);
		const win = transpileFight([], [], t, true, undefined, { text: 'fight.testVictory' }, undefined, 'victory');
		expect(win?.at(-2)).toEqual({ action: DinoAction.TEXT, message: 'fight.testVictory' });
		expect(win?.at(-1)).toMatchObject({ action: DinoAction.FINISH });
	});

	it.each([
		['frking', '', 'frking'],
		['frutox', '', 'frutox'],
		['muking', undefined, 'muking'],
		['mugard', '', 'mugard'],
		['veginf', '', 'mugard'],
		['singm2', 'singm2', 'singmu'],
		['cuzbos', 'singmu', 'singmu'],
		['minimo', '', 'mosqui'],
		['minim2', 'minimo', 'mosqui'],
		['mosqui', '', 'mosqui'],
		['mantoo', '', 'mantoo'],
		['goupignon', 'goupi', 'goupi'],
		['pira', '', 'pira']
	])('uses the authorized animation for %s with legacy display %s', (name, display, expected) => {
		const fighter = recap({ name, display, type: FighterType.MONSTER });
		expect(resolveFighterDisplay(fighter)).toBe(expected);
		expect(transpileFight([fighter], [{ action: 'arrive', fid: fighter.id }], t, false)).toContainEqual(
			expect.objectContaining({ action: DinoAction.ADD, fighter: expect.objectContaining({ gfx: expected }) })
		);
	});

	it.each([50, 100, 200, 300, 500, 1000, 2500])(
		'uses %i max HP regardless of current HP or side and keeps the independent Demyom size',
		maxHp => {
			for (const attacker of [false, true]) {
				expect(resolveFighterSize(recap({ maxHp, startingHp: maxHp, attacker }))).toBe(maxHp / 100);
				expect(resolveFighterSize(recap({ maxHp, startingHp: 1, attacker }))).toBe(maxHp / 100);
			}
			expect(resolveFighterSize(recap({ name: 'cuzbos', type: FighterType.BOSS, maxHp: 300, size: 500 }))).toBe(5);
		}
	);

	it.each(['minimo', 'minim2'])('uses the original half-size input for %s', name => {
		expect(resolveFighterSize(recap({ name, type: FighterType.MONSTER, maxHp: 10 }))).toBe(0.5);
	});

	it.each([
		[Skill.BOULE_DE_FEU, SkillVisualEffect.FIREBALL, undefined],
		[Skill.LANCEUR_DE_GLAND, SkillVisualEffect.PROJECTILE, 'gland'],
		[Skill.AIGUILLON, SkillVisualEffect.PROJECTILE, 'aiguillon']
	])('renders skill %s with its historical projectile, retaining the target and damage', (skill, effect, fx) => {
		const defender = { ...caught, attacker: false };
		const steps: FightStep[] = [
			{
				action: 'prepare',
				dinozList: [{ fid: owner.id, statusList: [] }],
				monsterList: [{ fid: defender.id, statusList: [] }]
			},
			{ action: 'addStatus', fighter: defender, status: FightStatus.SHIELDED },
			{ action: 'skillActivate', fid: owner.id, skill, targets: [{ tid: defender.id, damages: 12 }] },
			{ action: 'removeStatus', fighter: defender, status: FightStatus.SHIELDED }
		];
		const playback = transpileFight([recap(owner), recap(defender)], steps, t, true);
		expect(
			playback?.filter(step => [DinoAction.STATUS, DinoAction.NOSTATUS, DinoAction.SKILL].includes(step.action))
		).toEqual([
			{ action: DinoAction.STATUS, fid: defender.id, status: StatusEffect.Shield },
			{
				action: DinoAction.SKILL,
				skill: effect,
				details: expect.objectContaining({ fid: owner.id, fx, targets: [{ id: defender.id, life: 12 }] })
			},
			{ action: DinoAction.NOSTATUS, fid: defender.id, status: StatusEffect.Shield }
		]);
	});

	it.each(Object.entries({ DE, EN, ES, FR }))('resolves monster and capture labels in %s', (locale, messages) => {
		const i18n = createI18n({ legacy: false, locale, messages: { [locale]: messages }, missingWarn: false });
		const translate = (key: string) => i18n.global.t(key);
		for (const key of keys) {
			expect(i18n.global.te(`fight.monster.${key}`)).toBe(true);
			expect(resolveMonsterName(key, translate)).toBe(translate(`fight.monster.${key}`));
		}
		expect(resolveMonsterName('unknown-fixture', translate)).toBe(messages.fight.monster.unknown);
		expect(i18n.global.te('fight.step.capture')).toBe(true);
		expect(i18n.global.te('npc.monislWar.grotoxStart')).toBe(true);
	});

	it.each([false, true])('plays capture from the capturer for a legacy receipt = %s', legacy => {
		const steps: FightStep[] = [
			{
				action: 'prepare',
				dinozList: [{ fid: owner.id, statusList: [] }],
				monsterList: [{ fid: caught.id, statusList: [] }]
			},
			{ action: 'skillAnnounce', fid: owner.id, skill: Skill.CATCH },
			{ action: 'hypnotize', fighter: legacy ? caught : owner, target: caught }
		];
		const replay = transpileFight(
			[recap(owner), recap({ ...caught, attacker: legacy, display: 'goupi' })],
			steps,
			t,
			true
		);
		expect(replay).toContainEqual(
			expect.objectContaining({
				action: DinoAction.ADD,
				fighter: expect.objectContaining({ fid: caught.id, side: false })
			})
		);
		expect(replay).toContainEqual({
			action: DinoAction.SKILL,
			skill: SkillVisualEffect.HYPNOSE,
			details: { fid: owner.id, targets: [{ id: caught.id }] }
		});
	});
});

describe('Fight scene margins', () => {
	it('keeps the original bottom margin so fighters do not step on the lower edge of the scene', () => {
		// MT data/Background.hx: mbottom is 20 unless the background says otherwise.
		expect(DEFAULT_FIGHT_MARGIN_BOTTOM).toBe(20);
		// Extraction complex (cextra): where Mandragore and Sofia fight Belius and Taurus.
		expect(resolveFightingPlace(140)).toMatchObject({ bg: 'c_labo', top: 120, bottom: 20 });
		// A place with its own top margin keeps it.
		expect(resolveFightingPlace(5)).toMatchObject({ bg: 's_dnv', top: 155, bottom: 20 });
	});
});

describe('Yakuzi and Igor fight dialogue', () => {
	it.each(Object.entries({ DE, EN, ES, FR }))('localizes new and saved lines in %s', (locale, messages) => {
		const i18n = createI18n({ legacy: false, locale, messages: { [locale]: messages }, fallbackLocale: false });
		const translate = (key: string) => i18n.global.t(key);
		for (const [original, key] of [
			["A l'attaque mes Dinoz adorés !", 'scenarios.kabuki.texts.igorCharge'],
			[
				"Après vous avoir écrasé, Igor s'éloigne accompagné de ses fidèles Dinoz, en direction de l'Ile du Totem...",
				'scenarios.kabuki.texts.igorDeparture'
			],
			["Profitant d'un instant d'inattention, Yakuzi se relève et s'enfuit !", 'scenarios.kabuki.texts.yakuziRun'],
			["A l'aide !!!!", 'scenarios.kabuki.texts.kabukiDefend'],
			['Mais quel était donc cet étrange dinoz ?!?', 'scenarios.kabuki.texts.strangeDinoz']
		]) {
			expect(i18n.global.te(key)).toBe(true);
			const talk = key.endsWith('.kabukiDefend') || key.endsWith('.igorCharge');
			for (const text of [original, key]) {
				const line: FightStep = {
					action: 'fightText',
					text: talk ? { type: 'talk', speakerFid: -1, text } : { type: 'message', text }
				};
				const animation = transpileFight([], [line], translate, false);
				expect(animation).toContainEqual(
					talk
						? { action: DinoAction.TALK, fid: -1, message: translate(key) }
						: { action: DinoAction.TEXT, message: translate(key) }
				);
				expect(line.text.text).toBe(text);
			}
		}
	});
});

describe('heroic actions of a clan castle', () => {
	it.each(Object.entries({ DE, EN, ES, FR }))('are announced in %s without stopping the fight', (locale, messages) => {
		const i18n = createI18n({ legacy: false, locale, messages: { [locale]: messages }, fallbackLocale: false });
		const translate = (key: string) => i18n.global.t(key);
		for (const heroic of CLAN_HEROIC_ACTIONS) {
			const text = `fight.heroic.${heroic}`;
			expect(i18n.global.te(text)).toBe(true);
			expect(i18n.global.te(`clanWar.heroic.${heroic}`)).toBe(true);
			const line: FightStep = { action: 'fightText', text: { type: 'announce', text, announcerFid: 11 } };
			const animation = transpileFight([], [line], translate, false);
			expect(animation).toContainEqual({ action: DinoAction.ANNOUNCE, fid: 11, message: translate(text) });
			expect(animation?.some(step => step.action === DinoAction.TEXT)).toBe(false);
		}
	});
});

describe('field environments', () => {
	const prepare: FightStep = { action: 'prepare', dinozList: [{ fid: 1, statusList: [] }], monsterList: [] };

	it("St. Elmo's Fire covers the field in lightning and the field clears when it ends", () => {
		const visual = transpileFight(
			[recap()],
			[
				prepare,
				{ action: 'activateEnvironment', environment: Skill.FEU_DE_ST_ELME },
				{ action: 'expireEnvironment', environment: Skill.FEU_DE_ST_ELME }
			],
			t,
			true
		);
		const env = visual.filter(step => step.action === DinoAction.SKILL && step.skill === SkillVisualEffect.ENV);
		expect(env).toEqual([
			{ action: DinoAction.SKILL, skill: SkillVisualEffect.ENV, details: { type: SkillFxType.Lightning } },
			{ action: DinoAction.SKILL, skill: SkillVisualEffect.ENV, details: { remove: true } }
		]);
	});

	it('every environment has its own look', () => {
		for (const [skill, type] of [
			[Skill.PAYS_DE_CENDRE, SkillFxType.Fire],
			[Skill.AMAZONIE, SkillFxType.Wood],
			[Skill.ABYSSE, SkillFxType.Water],
			[Skill.FEU_DE_ST_ELME, SkillFxType.Lightning],
			[Skill.OURANOS, SkillFxType.Air]
		] as const) {
			const visual = transpileFight(
				[recap()],
				[prepare, { action: 'activateEnvironment', environment: skill }],
				t,
				true
			);
			expect(visual).toContainEqual({ action: DinoAction.SKILL, skill: SkillVisualEffect.ENV, details: { type } });
		}
	});
});
