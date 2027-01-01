/**
 * The duel of the wands: the bands of Korgons, who hits twice as hard, what each fight takes off the shield, the
 * Dinoz changed into Pistache, the conversation with the Elemental Master and the news.
 */
import { dialogDefinitions } from '@dinorpg/core/models/dialogs/data/index.js';
import type { RuntimeDialog } from '@dinorpg/core/models/dialogs/dialogRuntime.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { missionList } from '@dinorpg/core/models/missions/data/index.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import {
	korgonType,
	standingParts,
	type Wand,
	WAND_DUEL_DURATION_MS,
	WAND_DUEL_START_AT,
	wandDuelLife,
	wandDuelPartHp,
	wandDuelStatus,
	WANDS
} from '@dinorpg/core/models/wandDuel/wandDuel.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { applyDialogInjections } from '../../src/Dialog/Controller/dialog.injection.js';
import { normalizeDialogs } from '../../src/Dialog/Controller/dialog.normalize.js';
import { validateDialogs } from '../../src/Dialog/Controller/dialog.validation.js';
import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';
import {
	forgetWandDuel,
	type KnownWandDuel,
	knownWandDuel,
	readWandDuelShield,
	refreshWandDuel,
	wandDuelMasks
} from '../../src/WandDuel/Service/wandDuelEvent.service.js';
import {
	enchantDinoz,
	enterWandDuel,
	isOnAKillingMission,
	korgonBand,
	leaveWandDuel,
	type WandDuelEncounter
} from '../../src/WandDuel/Service/wandDuelFight.service.js';
import {
	wandDuelEndCopy,
	wandDuelStartCopy,
	wandDuelTeaserCopy
} from '../../src/WandDuel/Service/wandDuelNews.service.js';

const db = vi.hoisted(() => ({
	wandDuelEvent: { findFirst: vi.fn() },
	wandDuelHit: { groupBy: vi.fn(), create: vi.fn() },
	wandDuelPlayer: { findUnique: vi.fn() },
	wandDuelPistache: { findMany: vi.fn(), createMany: vi.fn() }
}));
vi.mock('../../src/prisma.js', () => ({ prisma: db }));

const NONE = { fire: 0, water: 0, lightning: 0, wood: 0, air: 0 };
const HOUR = 3_600_000;

/** A duel that is on, with what was taken off each part of its shield. */
async function open({ taken = {}, wand = 'fire', pistaches = [] as number[], brokenAt = null as Date | null } = {}) {
	const startAt = new Date(Date.now() - HOUR);
	const event = { id: 7, startAt, endAt: new Date(startAt.getTime() + WAND_DUEL_DURATION_MS), partHp: 100, brokenAt };
	db.wandDuelEvent.findFirst.mockResolvedValue(event);
	db.wandDuelHit.groupBy.mockResolvedValue(Object.entries(taken).map(([mask, damage]) => ({ mask, _sum: { damage } })));
	db.wandDuelPlayer.findUnique.mockResolvedValue(wand && { wand });
	db.wandDuelPistache.findMany.mockResolvedValue(pistaches.map(dinozId => ({ dinozId })));
	forgetWandDuel();
	return refreshWandDuel();
}

const clients = db as unknown as Parameters<typeof enterWandDuel>[0] & Parameters<typeof leaveWandDuel>[0];
const team = [
	{ id: 1, display: 'one', missions: [] },
	{ id: 2, display: 'two', missions: [] }
];
const HERE = PlaceEnum.COLLINES_ESCARPEES;
const goupignon = monsterList[Monster.GOUPIGNON];
const wolf = monsterList[Monster.WOLF];
/** The first number decides whether a band turns up; the second one, its mask. */
const dice = (...rolls: number[]) => {
	let i = 0;
	return () => rolls[Math.min(i++, rolls.length - 1)];
};
const meet = (monsters: MonsterFiche[], random: () => number, who: Parameters<typeof enterWandDuel>[2] = team) =>
	enterWandDuel(clients, 'me', who, monsters, HERE, random);

beforeEach(() => forgetWandDuel());
afterEach(() => vi.useRealTimers());

describe('the shield', () => {
	it('is as big as the fights of the week before, never tiny', () => {
		expect([0, 1_000, 10_000, 100_000].map(wandDuelPartHp)).toEqual([50, 50, 350, 3_500]);
	});

	it.each([
		['1200', 1200],
		[' 90 ', 90],
		['0', null],
		['-5', null],
		['12.5', null],
		['a lot', null],
		['', null],
		[undefined, null]
	])('is left to the activity unless the server says a whole number: %s', (value, life) => {
		expect(readWandDuelShield(value)).toBe(life);
	});

	it('shows its bars in halves, and none is empty while it stands', () => {
		expect([0, 50, 99, 100, 130].map(taken => wandDuelLife(taken, 100))).toEqual([100, 50, 1, 0, 0]);
		expect(wandDuelLife(9_999, 10_000)).toBe(0.5);
		expect(standingParts({ ...NONE, water: 100, air: 99 }, 100)).toEqual(['fire', 'lightning', 'wood', 'air']);
	});

	it('is won whenever it falls, and lost when its two days go by', () => {
		const endAt = new Date(Date.parse(WAND_DUEL_START_AT) + WAND_DUEL_DURATION_MS);
		// Midnight to midnight in Peru, from Saturday to the end of Sunday.
		expect(endAt.toISOString()).toBe('2027-01-11T05:00:00.000Z');
		const before = new Date(endAt.getTime() - 1);
		expect(wandDuelStatus({ brokenAt: null, endAt }, before)).toBe('active');
		expect(wandDuelStatus({ brokenAt: null, endAt }, endAt)).toBe('lost');
		expect(wandDuelStatus({ brokenAt: before, endAt }, endAt)).toBe('won');
	});

	it('sends no band of a broken part, nor any once all five are', async () => {
		expect(wandDuelMasks((await open({ taken: { fire: 100, air: 250 } }))!)).toEqual(['water', 'lightning', 'wood']);
		const all = Object.fromEntries(WANDS.map(wand => [wand, 100]));
		expect(wandDuelMasks((await open({ taken: all }))!)).toEqual([]);
		expect(wandDuelMasks((await open({ brokenAt: new Date() }))!)).toEqual([]);
	});

	it('is read again only after a moment, and is forgotten when its time is over', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const duel = (await open())!;
		await refreshWandDuel();
		expect(db.wandDuelEvent.findFirst).toHaveBeenCalledTimes(1);
		vi.setSystemTime(Date.now() + 3_001);
		// However many fights ask for it at the same time.
		await Promise.all([refreshWandDuel(), refreshWandDuel(), refreshWandDuel()]);
		expect(db.wandDuelEvent.findFirst).toHaveBeenCalledTimes(2);
		expect(knownWandDuel(new Date(duel.endAt.getTime() - 1))).not.toBeNull();
		expect(knownWandDuel(duel.endAt)).toBeNull();
	});
});

describe('a band of Korgons', () => {
	it.each([
		[1, 3],
		[2, 4],
		[3, 3],
		[4, 4],
		[8, 8]
	])('has at least three, in place of %i monsters', (count, korgons) => {
		const band = korgonBand(
			Array.from({ length: count }, () => wolf),
			'water',
			1
		);
		expect(band).toHaveLength(korgons);
		expect(new Set(band.map(({ name }) => name))).toEqual(new Set([monsterList[Monster.AVENGER_KORGON].name]));
		expect(new Set(band.map(({ display }) => display))).toEqual(new Set(['kmask_water']));
	});

	it('is easier than the monsters it stands in for', () => {
		const life = (monsters: readonly MonsterFiche[]) => monsters.reduce((sum, { hp }) => sum + hp, 0);
		for (const monsters of [[wolf], [wolf, goupignon], [wolf, wolf, wolf, goupignon]]) {
			const band = korgonBand(monsters, 'air', 1);
			expect(life(band)).toBeLessThan(life(monsters) * 0.7 + band.length);
			for (const korgon of band) {
				expect(korgon.level).toBeLessThanOrEqual(Math.max(...monsters.map(({ level }) => level)));
				expect(korgon).toMatchObject({ skills: [], canBeCaptured: false });
				expect(korgon).not.toHaveProperty('damageTaken');
			}
		}
		const [korgon] = korgonBand([wolf], 'fire', 2);
		expect(korgon.damageTaken).toBe(2);
		for (const element of WANDS) expect(korgon.elements[element]).toBe(Math.round(wolf.elements[element] * 0.6));
	});

	it('turns up once in four fights, with the mask of any part that still stands', async () => {
		await open({ taken: { water: 100 } });
		expect((await meet([goupignon], dice(0.25)))!.mask).toBeNull();
		const masks = await Promise.all(
			[0, 0.26, 0.51, 0.76].map(async roll => (await meet([goupignon], dice(0.2499, roll)))!.mask)
		);
		expect(masks).toEqual(['fire', 'lightning', 'wood', 'air']);
	});

	it('never meets an account without a wand, nor anyone when there is no duel', async () => {
		await open({ wand: '' });
		expect(await meet([goupignon], dice(0))).toBeNull();
		db.wandDuelEvent.findFirst.mockResolvedValue(null);
		forgetWandDuel();
		await refreshWandDuel();
		expect(await meet([goupignon], dice(0))).toBeNull();
	});

	it('never takes the place of a boss, a special monster or the ones of another event', async () => {
		await open();
		const others = Object.values(monsterList).filter(({ special, events }) => special || events?.length);
		expect(others.length).toBeGreaterThan(5);
		for (const monster of [bossList[Boss.ELEMENTAIRE_FEU], ...others])
			expect((await meet([goupignon, monster], dice(0)))!.mask, monster.name).toBeNull();
	});

	it('never turns up until a mission of the group has all the monsters it asks for', async () => {
		await open();
		const maskOn = async (...missions: never[]) => {
			const hunter = { id: 3, display: 'three', missions };
			return (await meet([monsterList[Monster.GREEN_GIANT]], dice(0), [...team, hunter]))!.mask;
		};
		// Goupignons and wolves: neither on the way nor while it looks for them, even if other monsters come out.
		expect(await maskOn(mission('kilgou', 0))).toBeNull();
		expect(await maskOn(mission('kilgou', 1))).toBeNull();
		expect(await maskOn(mission('kilgou', 2))).toBe('fire');
		// Wolves in four places: not between one and the next either.
		expect(await maskOn(mission('kilwlf', 2))).toBeNull();
		expect(await maskOn(mission('kilwlf', 8))).toBe('fire');
		// Any monster will do for this one, and a band counts as the monsters it stands in for.
		expect(await maskOn(mission('bigpch', 0))).toBe('fire');
		expect(await maskOn({ ...(mission('kilgou', 1) as object), isCompleted: true } as never)).toBe('fire');
	});

	it('stays away from every mission of the game that asks for certain monsters', () => {
		const hunts = missionList.filter(({ goals }) => goals.some(g => g.type === 'KILL' && g.kill.monsterKeys?.length));
		expect(hunts.length).toBeGreaterThan(30);
		for (const { key } of hunts)
			expect(isOnAKillingMission([...team, { missions: [mission(key, 0)] }]), key).toBe(true);
		expect(isOnAKillingMission(team)).toBe(false);
	});
});

const mission = (missionKey: string, progression = 1) =>
	({ id: 1, missionKey, progression, tracking: 0, isCompleted: false }) as never;

describe('the damage of a wand', () => {
	it('is double on ordinary monsters, whatever its element, and adds to what they already took', async () => {
		for (const wand of WANDS) {
			await open({ wand });
			const { foes, mask } = (await meet([goupignon, { ...wolf, damageTaken: 3 }], dice(0.9)))!;
			expect(mask).toBeNull();
			expect(foes).toEqual([
				{ ...goupignon, damageTaken: 2 },
				{ ...wolf, damageTaken: 6 }
			]);
		}
	});

	it('is the usual one on bosses and on monsters that only show up for a mission', async () => {
		await open();
		const boss = bossList[Boss.ELEMENTAIRE_FEU];
		// Coqdurs live in Dinoland: to Dinoplaza they only come for this mission.
		const coqdur = monsterList[Monster.COQDUR];
		const foes = async (missionKey: string, placeId: PlaceEnum) => {
			const hunter = { id: 3, display: 'three', missions: [mission(missionKey, 0)] };
			const meeting = await enterWandDuel(clients, 'me', [hunter], [boss, coqdur], placeId, dice(0));
			expect(meeting!.mask).toBeNull();
			return meeting!.foes;
		};
		expect(await foes('kill2', PlaceEnum.DINOPLAZA)).toEqual([boss, coqdur]);
		// Where they live they are like any other, even if a mission asks for them.
		expect(await foes('kilcoq', PlaceEnum.DINOVILLE)).toEqual([boss, { ...coqdur, damageTaken: 2 }]);
	});

	it('is double on the Korgons only if the mask is of its element', async () => {
		for (const wand of WANDS) {
			await open({ wand });
			for (const [i, mask] of WANDS.entries()) {
				const { foes } = (await meet([goupignon], dice(0, i / 5)))!;
				expect(new Set(foes.map(({ display }) => display))).toEqual(new Set([korgonType(mask)]));
				expect(new Set(foes.map(({ damageTaken }) => damageTaken))).toEqual(new Set([mask === wand ? 2 : undefined]));
			}
		}
	});

	it('takes twice the life in the fight, and it is what the fight shows', () => {
		const dinoz = {
			id: 1,
			userId: 'me',
			name: 'Dinoz',
			display: '0BBBBBBBBBBB0000',
			level: 20,
			life: 500,
			maxLife: 500,
			nbrUpFire: 9,
			nbrUpWood: 9,
			nbrUpWater: 9,
			nbrUpLightning: 9,
			nbrUpAir: 9,
			clanEggRank: null,
			items: [],
			skills: [],
			status: [],
			catches: []
		} as unknown as Parameters<typeof calculateFightVsMonsters>[0][number];
		const user = { id: 'me', cooker: false } as unknown as Parameters<typeof calculateFightVsMonsters>[1];
		// So much life that none falls and both fights last the same.
		const blows = (damageTaken?: number) =>
			calculateFightVsMonsters([dinoz], user, HERE, [{ ...wolf, hp: 1_000_000, damageTaken }], 'same').steps.flatMap(
				step => (step.action === 'hit' && step.target.id < 0 && step.damage ? [step.damage] : [])
			);
		const [usual, doubled] = [blows(), blows(2)];
		expect(usual.length).toBeGreaterThan(5);
		expect(doubled).toEqual(usual.map(damage => damage * 2));
	});
});

const fighter = (id: number, extra: Partial<FighterRecap> = {}) =>
	({
		id,
		type: id < 0 ? FighterType.MONSTER : FighterType.DINOZ,
		display: id < 0 ? korgonType('water') : team[id - 1].display,
		...extra
	}) as FighterRecap;
const hit = (from: number, to: number, extra: object = {}) =>
	({ action: 'hit', fighter: { id: from }, target: { id: to }, damage: 5, ...extra }) as unknown as FightStep;
const death = (id: number) => ({ action: 'death', fighter: { id } }) as unknown as FightStep;
const turn = { action: 'newTurn' } as unknown as FightStep;

describe('what a fight leaves behind', () => {
	const encounter = async (wand: Wand, extra: Partial<WandDuelEncounter> = {}) => {
		const duel = (await open({ wand, taken: { water: 40 } })) as KnownWandDuel;
		return { duel, userId: 'me', wand, mask: 'water', foes: [], team, pistaches: new Set<number>(), ...extra } as const;
	};
	const fight = (history: FightStep[], fighters = [fighter(1), fighter(2), fighter(-1), fighter(-2), fighter(-3)]) => ({
		fighters,
		history
	});

	it('wears the part of the mask down by one for each Korgon that falls', async () => {
		const result = await leaveWandDuel(clients, await encounter('fire'), fight([death(-1), death(-3)]), () => 1);
		expect(db.wandDuelHit.create).toHaveBeenCalledWith({
			data: { eventId: 7, userId: 'me', mask: 'water', damage: 2 }
		});
		expect(result.wandDuel).toMatchObject({ mask: 'water', beaten: 2, damage: 2, double: false });
		expect(result.wandDuel!.shield).toEqual(WANDS.map(wand => ({ wand, life: wand === 'water' ? 58 : 100 })));
	});

	it('by two if the wand is of their element, and the same Korgon never counts twice', async () => {
		const history = [death(-1), death(-1), death(-2), death(1)];
		const result = await leaveWandDuel(clients, await encounter('water'), fight(history), () => 1);
		expect(result.wandDuel).toMatchObject({ beaten: 2, damage: 4, double: true });
		expect(result.wandDuel!.shield.find(({ wand }) => wand === 'water')).toEqual({ wand: 'water', life: 56 });
	});

	it('writes nothing when none falls, nor when the fight was with other monsters', async () => {
		const none = await leaveWandDuel(clients, await encounter('fire'), fight([turn]), () => 1);
		expect(none.wandDuel).toMatchObject({ beaten: 0, damage: 0 });
		const ordinary = await leaveWandDuel(clients, await encounter('fire', { mask: null }), fight([death(-1)]), () => 0);
		expect(ordinary.wandDuel).toBeUndefined();
		expect(ordinary.history).toEqual([death(-1)]);
		expect(db.wandDuelHit.create).not.toHaveBeenCalled();
		expect(db.wandDuelPistache.createMany).not.toHaveBeenCalled();
	});

	it('puts the wand of the account in all its Dinoz and clones, and the one of their mask in the Korgons', async () => {
		const clone = fighter(-9, { type: FighterType.CLONE, display: 'two' });
		const stray = fighter(-8, { display: undefined });
		const fighters = [fighter(1), fighter(2), clone, fighter(-1), stray];
		const result = await leaveWandDuel(
			clients,
			await encounter('air', { pistaches: new Set([2]) }),
			fight([], fighters),
			() => 1
		);
		expect(result.fighters.map(({ wand, look }) => [wand, look])).toEqual([
			['air', undefined],
			['air', 'pistache'],
			['air', 'pistache'],
			['water', undefined],
			[undefined, undefined]
		]);
	});

	it('keeps who was changed into Pistache, and tells it right after the ray', async () => {
		const history = [hit(-1, 1), turn, hit(-2, 2), turn];
		const result = await leaveWandDuel(clients, await encounter('fire'), fight(history), dice(0.0999, 0.1));
		expect(result.history).toEqual([hit(-1, 1), { action: 'enchant', fighter: { id: 1 } }, turn, hit(-2, 2), turn]);
		expect(db.wandDuelPistache.createMany).toHaveBeenCalledWith({
			data: [{ eventId: 7, dinozId: 1 }],
			skipDuplicates: true
		});
		// Until the end of this fight it looks as it did.
		expect(result.fighters[0].look).toBeUndefined();
	});
});

describe('the green rays', () => {
	const korgons = new Set([-1, -2]);
	const changed = (history: FightStep[], dinoz = [1, 2], random = () => 0) =>
		enchantDinoz(history, korgons, new Set(dinoz), random).changed;

	it('change each Dinoz at most once, with the first one it withstands', () => {
		const roll = vi.fn(() => 0);
		expect(changed([hit(-1, 1), hit(-2, 1), hit(-1, 2)], [1, 2], roll)).toEqual([1, 2]);
		expect(roll).toHaveBeenCalledTimes(2);
		// The one that fells it does not count.
		expect(changed([hit(-1, 1), death(1)])).toEqual([]);
		expect(changed([hit(-1, 1), hit(-2, 1), death(1)])).toEqual([1]);
	});

	it('are only the blows of the Korgons that do hurt', () => {
		expect(changed([hit(-1, 1, { damage: 0 }), hit(-1, 1, { skill: 5 }), hit(-7, 1), hit(1, -1)])).toEqual([]);
		// Whoever already is Pistache is not in the draw.
		expect(changed([hit(-1, 1)], [2])).toEqual([]);
	});

	it('change one Dinoz out of ten', () => {
		const count = Array.from({ length: 20_000 }, () => changed([hit(-1, 1)], [1], Math.random)).flat().length;
		expect(count / 20_000).toBeGreaterThan(0.085);
		expect(count / 20_000).toBeLessThan(0.115);
	});
});

describe('the Elemental Master', () => {
	const dialogs = new Map<string, RuntimeDialog>();
	beforeEach(() => {
		const all = normalizeDialogs(dialogDefinitions);
		applyDialogInjections(all);
		validateDialogs(all);
		for (const dialog of all) dialogs.set(dialog.id, dialog);
	});

	it('comes down to the University with the wands, and gives one in one place only', () => {
		const { place, phases, pnj } = dialogs.get('wand_duel')!;
		expect(place).toBe(PlaceEnum.UNIVERSITE);
		// The same one of Lavapit, with the library behind him.
		expect(pnj).toEqual({ ...dialogs.get('elMaster')!.pnj, gfx: 'elmasterUniv' });
		// The wand is one click away, and the story is there for whoever asks.
		expect(phases.talk.next).toEqual(['plan', 'origin', 'take']);
		for (const phase of ['plan', 'origin', 'calm', 'doubt']) expect(phases[phase].next).toContain('take');
		expect(phases.take.next).toEqual([...WANDS]);
		const giving = [...dialogs.values()].flatMap(({ id, phases }) =>
			Object.values(phases).flatMap(phase => (phase.effects.some(({ type }) => type === 'giveWand') ? [id] : []))
		);
		expect(giving).toEqual(['wand_duel']);
	});

	it('keeps his own conversation in Lavapit as it was', () => {
		const { place, phases, links } = dialogs.get('elMaster')!;
		expect(place).toBe(PlaceEnum.FOSSELAVE);
		expect([...Object.keys(phases), ...Object.keys(links)].filter(id => id.startsWith('wand'))).toEqual([]);
	});
});

describe('the news', () => {
	const languages = ['ES', 'EN', 'FR', 'DE'] as const;
	const titles = [
		'El duelo de las varitas',
		'The duel of the wands',
		'Le duel des baguettes',
		'Das Duell der Zauberstäbe'
	];
	const names = ['Korgons Vengadores', 'Korgon Avengers', 'Korgons Vengeurs', 'Korgon-Rächer'];
	const ending = { top: [{ position: 1, name: 'Ana', damage: 900 }] };

	it('announces it without telling what is coming', () => {
		const spoilers =
			/korgon|varita|wand\b|baguette|zauberst|vac[ií]o|void|\bvide\b|leere|escudo|shield|bouclier|schild|\d/i;
		for (const lang of languages) {
			const [title, content] = wandDuelTeaserCopy(lang);
			expect(`${title}\n${content}`).not.toMatch(spoilers);
			// The note he left on his door.
			expect(content.match(/^## /gm)).toHaveLength(1);
			expect(content.split(/\s+/).length).toBeLessThan(110);
		}
	});

	it('is plain text with headings and lists, which is all that the official page knows', () => {
		for (const lang of languages) {
			const copies = [
				wandDuelTeaserCopy(lang),
				wandDuelStartCopy(lang),
				wandDuelEndCopy(lang, { ...ending, won: true })
			];
			for (const [, content] of copies) expect(content).not.toMatch(/\*|__|\]\(|^#(?!# )|^>/m);
		}
	});

	it('opens it in the four languages, and leaves to the players what is worth finding out', () => {
		const secrets = /pistac|pistazi|m[aá]s(k|car|que)|\bdoble|double|doppelt|mission|misión/i;
		for (const [i, lang] of languages.entries()) {
			const [title, content] = wandDuelStartCopy(lang);
			expect(title).toBe(titles[i]);
			expect(content).toContain(names[i]);
			expect(content.match(/\d+/g)).toEqual(['48', '1', '2']);
			expect(content).not.toMatch(secrets);
			expect(content).not.toMatch(/potter|hogwarts|voldemort/i);
		}
	});

	it('closes it with who did the most damage, the prize only if the shield fell, and a question left open', () => {
		const prize = /1 (Napodino de oro y|Gold Napodino and|Napodino d’or et|goldenen Napodino und) 2 /;
		for (const [i, lang] of languages.entries()) {
			const [won, lost] = [true, false].map(won => wandDuelEndCopy(lang, { ...ending, won }));
			expect(won[1]).toMatch(/^1\. Ana: 900$/m);
			// It is of all those who helped: only the prize and the ranking have numbers, not how many they were.
			expect(won[1].match(/\d+/g)).toEqual(['1', '2', '1', '900']);
			expect(won[1]).toMatch(prize);
			expect(lost[1]).toMatch(/^1\. Ana: 900$/m);
			expect(lost[1]).not.toMatch(prize);
			expect(lost[0]).toContain(names[i]);
			for (const [, content] of [won, lost]) expect(content).toMatch(/\n[^\n]+\?$/);
			// If nobody met them there is no ranking, only the question.
			expect(wandDuelEndCopy(lang, { won: false, top: [] })[1].match(/^## /gm)).toHaveLength(1);
		}
	});
});
