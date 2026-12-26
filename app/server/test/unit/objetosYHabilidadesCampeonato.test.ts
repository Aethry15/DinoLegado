import { ItemType } from '@dinorpg/core/models/enums/ItemType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { calculateFightBetweenPlayers } from '../../src/Fight/Service/fight.service.js';
import { CLAN_BATTLE_RULES, type DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';
import { setMaxEnergy } from '../../src/utils/fight/fightMethods.js';
import { cloneDinoz } from '../../src/utils/fight/getFighters.js';

type Extra = { skills?: Skill[]; items?: Item[]; life?: number; maxLife?: number; elements?: number[] };

const dino = (id: number, { skills = [], items = [], life = 200, maxLife = 200, elements }: Extra = {}) => {
	const [fire, wood, water, lightning, air] = elements ?? [8, 8, 8, 8, 8];
	return {
		id,
		userId: `player-${id}`,
		name: `Dino ${id}`,
		level: 40,
		life,
		maxLife,
		nbrUpFire: fire,
		nbrUpWood: wood,
		nbrUpWater: water,
		nbrUpLightning: lightning,
		nbrUpAir: air,
		display: 'st00000000000000',
		skills: skills.map(skillId => ({ skillId })),
		items: items.map(itemId => ({ itemId })),
		status: [],
		catches: [],
		clanEggRank: null
	} as unknown as DinozToGetFighter;
};

const fight = (attackers: DinozToGetFighter[], defenders: DinozToGetFighter[], seed: string) =>
	calculateFightBetweenPlayers(
		CLAN_BATTLE_RULES,
		attackers,
		false,
		defenders,
		false,
		PlaceEnum.DINOVILLE,
		undefined,
		seed
	);
type Fight = ReturnType<typeof fight>;

/** Lives long enough to see what is being tested. */
const tough = { life: 2000, maxLife: 2000 };
/** No environment affects it. */
const strong = [30, 30, 30, 30, 30];

/** The same fight, drawn again and again. */
const fights = (count: number, name: string, teams: () => [DinozToGetFighter[], DinozToGetFighter[]]) =>
	Array.from({ length: count }, (_, i) => fight(...teams(), `${name}-${i}`));

const turnsOf = (steps: FightStep[], id: number) =>
	steps.filter(step => step.action === 'newTurn' && step.fighter.id === id).length;
const announces = (step: FightStep, id: number, skill: Skill) =>
	step.action === 'skillAnnounce' && step.fid === id && step.skill === skill;
const count = (list: Fight[], test: (step: FightStep) => boolean) =>
	list.reduce((sum, { steps }) => sum + steps.filter(test).length, 0);

/** The replay cannot show a fighter that acts after falling or leaving. */
function actsWhenGone(steps: FightStep[]) {
	const standing = new Set<number>();
	const left = new Set<number>();
	for (const step of steps) {
		if (step.action === 'prepare') [...step.dinozList, ...step.monsterList].forEach(({ fid }) => standing.add(fid));
		else if (step.action === 'arrive') standing.add(step.fid);
		else if (step.action === 'death') standing.delete(step.fighter.id);
		else if (step.action === 'leave') {
			standing.delete(step.fighter.id);
			left.add(step.fighter.id);
		} else if ((step.action === 'heal' && step.hp > 0) || step.action === 'revive') {
			if (!left.has(step.fighter.id)) standing.add(step.fighter.id);
		} else {
			const actor =
				step.action === 'skillAnnounce' || step.action === 'skillActivate' || step.action === 'aura'
					? step.fid
					: step.action === 'hit' || step.action === 'gainEnergy' || step.action === 'newTurn'
						? step.fighter.id
						: undefined;
			if (actor !== undefined && !standing.has(actor)) return `${step.action} del luchador ${actor}`;
		}
	}
	return undefined;
}

/** What a clan battle needs from its fights, whatever the Dinoz carry and know. */
function faults({ steps, attackers, defenders }: Fight, team: DinozToGetFighter[]) {
	const found: string[] = [];
	const gone = actsWhenGone(steps);
	if (gone) found.push(gone);
	for (const step of steps) {
		const amounts =
			step.action === 'hit'
				? [step.damage]
				: step.action === 'heal' || step.action === 'looseHp'
					? [step.hp]
					: step.action === 'skillActivate'
						? step.targets.map(target => target.damages)
						: [];
		if (amounts.some(amount => amount != null && !Number.isInteger(amount))) found.push(`${step.action} con decimales`);
	}
	for (const { dinozId, hpLost, itemsUsed } of [...attackers, ...defenders]) {
		const { life, items } = team.find(({ id }) => id === dinozId)!;
		if (!Number.isInteger(hpLost) || hpLost < 0 || hpLost > life) found.push(`pierde ${hpLost} de ${life}`);
		const carried = items.map(({ itemId }) => itemId as Item);
		for (const item of itemsUsed as Item[]) {
			const index = carried.indexOf(item);
			if (index === -1) found.push(`gasta ${Item[item]} sin llevarlo`);
			else carried.splice(index, 1);
			if (itemList[item].itemType === ItemType.MAGICAL && item !== Item.SCALE) found.push(`gasta ${Item[item]}`);
		}
	}
	return found;
}

describe('Campeonato de Clanes: objetos y habilidades', () => {
	afterEach(() => vi.restoreAllMocks());

	const items = Object.values(itemList)
		.filter(({ canBeEquipped }) => canBeEquipped)
		.map(({ itemId }) => itemId as Item);
	// Skills of Dinoz only: monsters have their own.
	const skills = Object.values(skillList)
		.map(({ id }) => id as Skill)
		.filter(id => !Skill[id].startsWith('M_'));

	it.each([
		['objeto equipado', items.map(item => ({ name: Item[item], extra: { items: [item] } }))],
		['poder del Dino', skills.map(skill => ({ name: Skill[skill], extra: { skills: [skill] } }))]
	] as [string, { name: string; extra: Extra }[]][])(
		'ningún combate se rompe por un %s',
		(_, cases) => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const error = vi.spyOn(console, 'error').mockImplementation(() => {});
			const problems = cases.flatMap(({ name, extra }) =>
				[1, 2, 3].flatMap(size => {
					const life = size === 2 ? 60 : 200;
					const own = Array.from({ length: size }, (_, i) => dino(i + 1, i ? { life } : { ...extra, life }));
					const rivals = Array.from({ length: size }, (_, i) => dino(i + 11, { life }));
					// Attacking and defending
					return [
						[own, rivals],
						[rivals, own]
					].flatMap(([a, b], side) =>
						faults(fight(a, b, `${name}-${size}-${side}`), [...a, ...b]).map(fault => `${name}: ${fault}`)
					);
				})
			);
			expect(problems).toEqual([]);
			expect(warn.mock.calls).toEqual([]);
			expect(error.mock.calls).toEqual([]);
		},
		60_000
	);

	it.each([Skill.AMAZONIE, Skill.ABYSSE, Skill.OURANOS, Skill.FEU_DE_ST_ELME, Skill.PAYS_DE_CENDRE])(
		'el entorno %i termina en los 3 turnos siguientes de quien lo lanza',
		environment => {
			const lasted = fights(60, `entorno-${environment}`, () => [
				[dino(1, { ...tough, skills: [environment], elements: strong }), dino(2, tough), dino(3, tough)],
				[dino(11, tough), dino(12, tough), dino(13, tough)]
			]).flatMap(({ steps }) => {
				const start = steps.findIndex(step => step.action === 'activateEnvironment');
				if (start === -1) return [];
				const end = steps.findIndex((step, i) => i > start && step.action === 'expireEnvironment');
				return [
					steps
						.slice(start, end === -1 ? undefined : end)
						.filter(step => (step.action === 'newTurn' || step.action === 'tired') && step.fighter.id === 1).length
				];
			});
			expect(lasted.length).toBeGreaterThan(5);
			// It ends when the third one begins.
			expect(Math.max(...lasted)).toBeLessThanOrEqual(2);
		}
	);

	it.each([
		['País de cenizas', Item.LAND_OF_ASHES, Skill.PAYS_DE_CENDRE, 0, FightStatus.NO_SKILL],
		['Amazonía', Item.AMAZON, Skill.AMAZONIE, 1, FightStatus.ASLEEP],
		['Abismo', Item.ABYSS, Skill.ABYSSE, 2, FightStatus.WEAKENED],
		['Fuego de San Telmo', Item.ST_ELMAS_FIRE, Skill.FEU_DE_ST_ELME, 3, FightStatus.LIGHTNING_STRUCK],
		['Urano', Item.UVAVU, Skill.OURANOS, 4, FightStatus.AIR_SLOWED]
	] as const)('%s solo afecta a quien tiene menos de 10 en su elemento', (_, item, skill, element, status) => {
		// Only the element that it asks for changes: all the others are the opposite.
		const having = (points: number) => [0, 1, 2, 3, 4].map(i => (i === element ? points : points < 10 ? 30 : 3));
		for (const cast of [{ items: [item] }, { skills: [skill] }]) {
			const list = fights(60, `diez-${item}`, () => [
				[dino(1, { ...tough, ...cast, elements: having(10) }), dino(2, { ...tough, elements: having(9) })],
				[dino(11, { ...tough, elements: having(10) }), dino(12, { ...tough, elements: having(9) })]
			]).filter(({ steps }) => steps.some(step => step.action === 'activateEnvironment'));
			expect(list.length).toBeGreaterThan(5);
			for (const { steps } of list) {
				const affected = steps.flatMap(step =>
					step.action === 'addStatus' && step.status === status ? [step.fighter.id] : []
				);
				expect(new Set(affected)).toEqual(new Set([2, 12]));
				if (skill !== Skill.FEU_DE_ST_ELME) continue;
				const struck = steps.flatMap(step => (step.action === 'looseHp' && step.by === 1 ? [step.fid] : []));
				expect(new Set(struck)).toEqual(new Set([2, 12]));
			}
		}
	});

	it('el Fuego de San Telmo golpea al lanzarlo y en los 3 turnos siguientes', () => {
		const strikes = fights(60, 'rayos', () => [
			[dino(1, { ...tough, skills: [Skill.FEU_DE_ST_ELME], elements: strong }), dino(2, tough), dino(3, tough)],
			[dino(11, tough), dino(12, tough), dino(13, tough)]
		]).flatMap(({ steps }) => {
			const start = steps.findIndex(step => step.action === 'activateEnvironment');
			const end = steps.findIndex((step, i) => i > start && step.action === 'expireEnvironment');
			if (start === -1 || end === -1) return [];
			const first = steps.findIndex((step, i) => i > start && step.action === 'newTurn');
			const isStrike = (step: FightStep) => step.action === 'looseHp' && step.fid === 11 && step.by === 1;
			expect(steps.slice(start, first).filter(isStrike)).toHaveLength(1);
			return [steps.slice(start, end).filter(isStrike).length];
		});
		expect(Math.max(...strikes)).toBe(4);
	});

	it('el Detector de peligro salta con el Fuego de San Telmo si va a quitar más de 25 PV', () => {
		const list = fights(30, 'detector', () => [
			[dino(1, { ...tough, skills: [Skill.FEU_DE_ST_ELME], elements: strong })],
			[dino(2, { ...tough, items: [Item.DANGER_DETECTOR] })]
		]).filter(({ steps }) => steps.some(step => step.action === 'activateEnvironment'));
		expect(list.length).toBeGreaterThan(5);
		for (const { steps, defenders } of list) {
			const isDetector = (step: FightStep) => step.action === 'itemUse' && step.itemId === Item.DANGER_DETECTOR;
			expect(steps.filter(isDetector)).toHaveLength(1);
			// It takes the place of the first strike.
			const strike = steps.findIndex(step => step.action === 'looseHp' && step.fid === 2 && step.by === 1);
			if (strike !== -1) expect(steps.findIndex(isDetector)).toBeLessThan(strike);
			expect(defenders[0].itemsUsed).toEqual([Item.DANGER_DETECTOR]);
		}
	});

	it('el Estabilizador temporal contrarresta el Manipulador temporal y se gasta', () => {
		const event = Skill.MORSURE_DU_SOLEIL;
		const events = (mine: Item[], theirs: Item[]) => {
			const list = fights(20, 'manipulador', () => [
				[dino(1, { ...tough, skills: [event], items: mine })],
				[dino(2, { ...tough, items: theirs })]
			]);
			return { list, used: count(list, step => announces(step, 1, event)) };
		};
		expect(events([], []).used).toBeGreaterThan(0);
		expect(events([], [Item.TIME_MANIPULATOR]).used).toBe(0);
		const { list, used } = events([Item.TEMPORAL_STABILISER], [Item.TIME_MANIPULATOR]);
		expect(used).toBeGreaterThan(0);
		for (const { attackers, defenders } of list) {
			expect(attackers[0].itemsUsed).toEqual([Item.TEMPORAL_STABILISER]);
			expect(defenders[0].itemsUsed).toEqual([]);
		}
	});

	it('la Amazonía no deja a todos dormidos hasta que se acaba el tiempo', () => {
		const list = fights(30, 'amazonia', () => [
			[dino(1, { ...tough, skills: [Skill.AMAZONIE] })],
			[dino(2, tough)]
		]).filter(({ steps }) => steps.some(step => step.action === 'activateEnvironment'));
		expect(list.length).toBeGreaterThan(5);
		for (const { steps } of list) {
			const start = steps.findIndex(step => step.action === 'activateEnvironment');
			const end = steps.findIndex((step, i) => i > start && step.action === 'expireEnvironment');
			expect(end).toBeGreaterThan(start);
			expect(steps.slice(end).some(step => step.action === 'newTurn')).toBe(true);
		}
	});

	it('quien muere por su propio Fuego de San Telmo no juega ese turno', () => {
		const list = fights(300, 'san-telmo', () => [
			[dino(1, { skills: [Skill.FEU_DE_ST_ELME, Skill.MAINS_COLLANTES, Skill.BOULE_DE_FEU], life: 4 })],
			[dino(2, { life: 2000, maxLife: 2000 })]
		]);
		// It does fall by its own lightning in some of them.
		expect(
			list.some(({ steps }) =>
				steps.some(
					(step, i) =>
						step.action === 'looseHp' && step.fid === 1 && step.by === 1 && steps.slice(i, i + 8).some(isDeathOf(1))
				)
			)
		).toBe(true);
		expect(list.map(({ steps }) => actsWhenGone(steps)).filter(Boolean)).toEqual([]);
	});

	it.each([Skill.CELERITE, Skill.ADRENALINE])('la habilidad de velocidad %i da más turnos', skill => {
		const share = (known: Skill) => {
			const list = fights(40, 'velocidad', () => [
				[dino(1, { skills: [known], life: 2000, maxLife: 2000, elements: [0, 0, 0, 20, 0] })],
				[dino(2, { life: 2000, maxLife: 2000 })]
			]);
			const turns = (id: number) => list.reduce((sum, { steps }) => sum + turnsOf(steps, id), 0);
			return turns(1) / turns(2);
		};
		expect(share(skill)).toBeGreaterThan(share(Skill.PLAN_DE_CARRIERE) * 1.05);
	});

	it('un clon no comparte sus estadísticas con el original, y la Lágrima de vida le da una vida entera', () => {
		const original = {
			id: 1,
			name: 'Dino 1',
			maxHp: 125,
			skills: [],
			items: [itemList[Item.TEAR_OF_LIFE]],
			elements: [1],
			stats: { base: { 1: 5 }, assaultBonus: { 1: 5 }, defense: { 1: 5 }, special: {}, speed: { global: 1 } },
			skillElementalBonus: { 1: 5 }
		} as unknown as Parameters<typeof cloneDinoz>[0];
		const clone = cloneDinoz(original, { fighters: [original], rng: () => 0.5 } as unknown as Parameters<
			typeof cloneDinoz
		>[1]);
		expect(clone.hp).toBe(13);
		expect(clone.startingHp).toBe(13);
		for (const key of ['base', 'assaultBonus', 'defense', 'speed'] as const) {
			expect(clone.stats[key]).toEqual(original.stats[key]);
			expect(clone.stats[key]).not.toBe(original.stats[key]);
		}
		expect(clone.skillElementalBonus).not.toBe(original.skillElementalBonus);
	});

	it('el Muro de lodo aguanta varios golpes flojos', () => {
		const list = fights(20, 'muro', () => [[dino(1, { skills: [Skill.MUR_DE_BOUE] })], [dino(2)]]);
		const uses = list.map(({ steps }) => steps.filter(step => announces(step, 1, Skill.MUR_DE_BOUE)).length);
		expect(Math.max(...uses)).toBeGreaterThan(1);
	});

	it('Supervivencia y Pluma de Fénix reviven una vez, pero no si el Dino lleva cerveza', () => {
		for (const skill of [Skill.SURVIE, Skill.PLUMES_DE_PHOENIX]) {
			for (const beer of [false, true]) {
				const list = fights(40, `revivir-${skill}`, () => [
					[dino(1, { skills: [skill], items: beer ? [Item.BEER] : [], life: 20 })],
					[dino(2, tough)]
				]);
				let revived = 0;
				for (const { steps } of list) {
					const back = steps.findIndex(
						step => step.action === 'skillActivate' && step.fid === 1 && step.skill === skill
					);
					if (back === -1) continue;
					revived++;
					expect(steps.slice(back).some(step => step.action === 'heal' && step.fighter.id === 1)).toBe(!beer);
				}
				expect(revived).toBeGreaterThan(5);
				expect(list.map(({ steps }) => actsWhenGone(steps)).filter(Boolean)).toEqual([]);
			}
		}
	});

	it('el Camillero solo cura a un compañero que sigue en pie', () => {
		const list = fights(40, 'camillero', () => [
			[dino(1, { ...tough, skills: [Skill.BRANCARDIER] }), dino(2, { life: 1 }), dino(3)],
			[dino(11, { life: 60 })]
		]);
		const fallen = list.filter(({ steps }) => steps.some(isDeathOf(2)));
		expect(fallen.length).toBeGreaterThan(0);
		for (const { steps, attackers } of fallen) {
			expect(
				steps.slice(steps.findIndex(isDeathOf(2))).some(step => step.action === 'heal' && step.fighter.id === 2)
			).toBe(false);
			expect(attackers.find(({ dinozId }) => dinozId === 2)?.hpLost).toBe(1);
		}
		expect(count(list, step => step.action === 'heal' && step.fighter.id === 3)).toBeGreaterThan(0);
	});

	it('un Dino cansado recupera energía aunque todos los demás estén dormidos', () => {
		// The one that casts Amazonie falls asleep too, and its rival is too weak to wake it up.
		const list = fights(30, 'cansado', () => [
			[dino(1, { ...tough, skills: [Skill.AMAZONIE], elements: [8, 8, 8, 8, 8] })],
			[dino(2, { ...tough, elements: [2, 10, 2, 2, 2] })]
		]);
		const longestRest = list.map(({ steps }) => {
			let rest = 0;
			let longest = 0;
			for (const step of steps) {
				if (step.action === 'tired' && step.fighter.id === 2) longest = Math.max(longest, ++rest);
				else if (step.action === 'newTurn') rest = 0;
			}
			return longest;
		});
		expect(Math.max(...longestRest)).toBeGreaterThan(0);
		expect(Math.max(...longestRest)).toBeLessThan(5);
	});

	it('el Polvo dimensional se lleva a su portador el último', () => {
		const list = fights(150, 'polvo', () => [
			[dino(1, { items: [Item.DIMENSIONAL_POWDER], life: 12 }), dino(2, { life: 12 })],
			[dino(11, { life: 12 }), dino(12, { life: 12 })]
		]);
		const holes = list.flatMap(({ steps }) => {
			const gone = new Set<number>();
			return steps.flatMap(step => {
				if (step.action !== 'leave') return [];
				const late = step.attackerId !== undefined && gone.has(step.attackerId);
				gone.add(step.fighter.id);
				return step.attackerId === undefined ? [] : [late];
			});
		});
		expect(holes.length).toBeGreaterThan(0);
		expect(holes).not.toContain(true);
	});

	it('la Terapia grupal copia a veces la curación de un rival, también si la tienen los dos bandos', () => {
		const healer = (id: number) =>
			dino(id, {
				skills: [Skill.THERAPIE_DE_GROUPE],
				items: [Item.FIGHT_RATION, Item.FIGHT_RATION],
				life: 100
			});
		const list = fights(150, 'terapia', () => [[healer(1)], [healer(2)]]);
		const copies = list.flatMap(({ steps }) =>
			steps.flatMap((step, i) => {
				if (step.action !== 'skillAnnounce' || step.skill !== Skill.THERAPIE_DE_GROUPE) return [];
				const [healed, copied] = [steps[i - 1], steps[i + 1]];
				expect(healed.action).toBe('heal');
				if (healed.action === 'heal' && copied.action === 'heal') expect(copied.hp).toBeLessThanOrEqual(healed.hp);
				return [copied];
			})
		);
		expect(copies.length).toBeGreaterThan(5);
	});

	it('Big Mama golpea y aturde a los rivales, y vacía la energía de todos', () => {
		const list = fights(150, 'big-mama', () => [
			[dino(1, { ...tough, skills: [Skill.BIG_MAMA] }), dino(2, tough)],
			[dino(11, tough), dino(12, tough)]
		]);
		let used = 0;
		for (const { steps } of list) {
			const cast = steps.findIndex(step => announces(step, 1, Skill.BIG_MAMA));
			if (cast === -1) continue;
			used++;
			const hit = steps.slice(cast).find(step => step.action === 'skillActivate' && step.skill === Skill.BIG_MAMA);
			expect(hit?.action === 'skillActivate' && hit.targets.map(({ tid }) => tid).sort()).toEqual([11, 12]);
			expect(hit?.action === 'skillActivate' && hit.targets.every(({ damages }) => (damages ?? 0) > 0)).toBe(true);
			// The next one to play is of its team, without energy to do anything.
			const next = steps.slice(cast).find(step => step.action === 'newTurn' || step.action === 'tired');
			if (next?.action === 'newTurn' || next?.action === 'tired') expect(next.fighter.id).toBeLessThan(11);
		}
		expect(used).toBeGreaterThan(0);
	});

	it.each([Skill.SOURCE_DE_VIE, Skill.VIDE_ENERGETIQUE])('la habilidad %i actúa al recibir ataques', skill => {
		const list = fights(40, `defensa-${skill}`, () => [[dino(1, { skills: [skill] })], [dino(2)]]);
		expect(count(list, step => announces(step, 1, skill))).toBeGreaterThan(0);
		expect(count(list, step => announces(step, 2, skill))).toBe(0);
	});

	it('la Máscara de Cuzcús evita la hipnosis de todo el equipo', () => {
		const hypnotized = (items: Item[]) =>
			count(
				fights(80, 'mascara', () => [
					[dino(1, { skills: [Skill.HYPNOSE], elements: [8, 8, 8, 8, 20] })],
					[dino(11, { items }), dino(12)]
				]),
				step => step.action === 'skillActivate' && step.skill === Skill.HYPNOSE && step.targets.length > 0
			);
		expect(hypnotized([])).toBeGreaterThan(0);
		expect(hypnotized([Item.CUZCUSSIAN_MASK])).toBe(0);
	});

	it('el Anticromático anula el Monocromático del rival', () => {
		const list = fights(60, 'monocromatico', () => [
			[dino(1, { items: [Item.MONOCHROMATIC] })],
			[dino(2, { items: [Item.ANTICHROMATIC] })]
		]);
		const use = (step: FightStep, item: Item) => step.action === 'itemUse' && step.itemId === item;
		const used = count(list, step => use(step, Item.MONOCHROMATIC));
		expect(used).toBeGreaterThan(0);
		expect(count(list, step => use(step, Item.ANTICHROMATIC))).toBeGreaterThanOrEqual(used);
	});

	it('el Esteroide encantado no deja bajar la energía máxima por debajo de la normal', () => {
		const lowered = (item?: Item) => {
			const fighter = { energy: 100, maxEnergy: 100, items: item ? [itemList[item]] : [] } as unknown as Parameters<
				typeof setMaxEnergy
			>[0];
			setMaxEnergy(fighter, 60);
			return fighter.maxEnergy;
		};
		expect(lowered()).toBe(60);
		expect(lowered(Item.ENCHANTED_STEROID)).toBe(100);
	});

	it('el Grito de guerra prepara un ataque que se puede usar', () => {
		const list = fights(80, 'grito', () => [
			[dino(1, { skills: [Skill.CRI_DE_GUERRE, Skill.BOULE_DE_FEU, Skill.CELERITE] })],
			[dino(2, { life: 600, maxLife: 600 })]
		]);
		const after = list.flatMap(({ steps }) => {
			const cry = steps.findIndex(step => announces(step, 1, Skill.CRI_DE_GUERRE));
			if (cry === -1) return [];
			const next = steps.slice(cry + 1).find(step => step.action === 'skillAnnounce' && step.fid === 1);
			return next?.action === 'skillAnnounce' ? [next.skill] : [];
		});
		expect(after.length).toBeGreaterThan(0);
		expect(new Set(after)).toEqual(new Set([Skill.BOULE_DE_FEU]));
	});
});

function isDeathOf(id: number) {
	return (step: FightStep) => step.action === 'death' && step.fighter.id === id;
}
