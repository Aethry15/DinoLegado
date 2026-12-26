import {
	BIOSHA_DAY_MS,
	BIOSHA_FIGHT_TIMEOUT,
	BIOSHA_MAX_HP,
	BIOSHA_TAUNTS,
	bioshaAttacksLeft,
	bioshaEventDay,
	bioshaPrize,
	bioshaStatus
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightStep, HitStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { readBioshaStart } from '../../src/Biosha/Service/bioshaEvent.service.js';
import { bioshaEndCopy, bioshaHackCopy } from '../../src/Biosha/Service/bioshaNews.service.js';
import { addBioshaTaunts } from '../../src/Biosha/Service/bioshaTaunts.js';
import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';

type Team = Parameters<typeof calculateFightVsMonsters>[0];
type User = Parameters<typeof calculateFightVsMonsters>[1];

/** SPRINT gives 6 points of initiative. */
const dinoz = (id: number, power: number, skills: Skill[] = []) =>
	({
		id,
		userId: 'player',
		name: `Dinoz ${id}`,
		display: '0BBBBBBBBBBB0000',
		level: 60,
		life: 200,
		maxLife: 200,
		nbrUpFire: power,
		nbrUpWood: power,
		nbrUpWater: power,
		nbrUpLightning: power,
		nbrUpAir: power,
		clanEggRank: null,
		items: [],
		skills: skills.map(skillId => ({ skillId })),
		status: [],
		catches: []
	}) as unknown as Team[number];

const fight = (team: Team, seed: string, hp = BIOSHA_MAX_HP) =>
	calculateFightVsMonsters(
		team,
		{ id: 'player', cooker: false } as unknown as User,
		PlaceEnum.FORCEBRUT,
		[{ ...bossList[Boss.BIOSHA], hp, maxHp: BIOSHA_MAX_HP }],
		seed,
		undefined,
		{ canUseCapture: false, timeout: BIOSHA_FIGHT_TIMEOUT }
	);

describe('Biosha in combat', () => {
	it('reports the life he has left, never below 0', () => {
		const healthy = fight([dinoz(1, 60)], 'left');
		expect(healthy.bioshaHpLeft).toBeGreaterThan(0);
		expect(healthy.bioshaHpLeft).toBeLessThan(BIOSHA_MAX_HP);
		expect(fight([dinoz(1, 60)], 'last', 1).bioshaHpLeft).toBe(0);
	});

	it('always acts after a Dinoz with initiative', () => {
		for (let seed = 0; seed < 300; seed++) {
			const { steps } = fight([dinoz(1, 12, [Skill.SPRINT])], `slow-${seed}`);
			const first = steps.find((step): step is HitStep => step.action === 'hit');
			expect(first?.fighter.id).toBe(1);
		}
	});

	it('hits very hard', () => {
		const blows = Array.from({ length: 40 }, (_, seed) => fight([dinoz(1, 12)], `hard-${seed}`).steps)
			.flat()
			.filter((step): step is HitStep => step.action === 'hit' && step.target.id === 1 && !!step.damage)
			.map(step => step.damage!);
		expect(blows.length).toBeGreaterThan(20);
		expect(blows.reduce((sum, damage) => sum + damage, 0) / blows.length).toBeGreaterThan(80);
	});
});

describe('the binary volley and the boasts', () => {
	it('throws binary at every Dinoz in front of him, and only he has it', () => {
		const skill = Skill.M_BIOSHA_BINARY;
		const owners = Object.values(bossList).filter(boss => boss.skills?.includes(skill));
		expect(owners.map(boss => boss.name)).toEqual(['biosha']);
		const volleys = Array.from({ length: 60 }, (_, seed) =>
			fight([dinoz(1, 25), dinoz(2, 25), dinoz(3, 25)], `binary-${seed}`).steps.filter(
				step => step.action === 'skillActivate' && step.skill === skill
			)
		).flat() as Extract<FightStep, { action: 'skillActivate' }>[];
		expect(volleys.length).toBeGreaterThan(5);
		expect(volleys.some(step => step.targets.length === 3)).toBe(true);
	});

	it('boasts up to three times, never the same, without touching the fight', () => {
		const { steps, fighters } = fight([dinoz(1, 60), dinoz(2, 60), dinoz(3, 60)], 'boasts');
		const boss = fighters.find(fighter => fighter.name === 'biosha')!;
		const said = new Set<string>();
		for (let round = 0; round < 40; round++) {
			const talked = addBioshaTaunts(steps, boss.id);
			const boasts = talked.flatMap(step => (step.action === 'fightText' ? [step.text] : []));
			expect(boasts).toHaveLength(3);
			expect(new Set(boasts.map(({ text }) => text)).size).toBe(3);
			expect(boasts.every(text => text.type === 'talk' && text.speakerFid === boss.id)).toBe(true);
			expect(talked.filter(step => step.action !== 'fightText')).toEqual(steps);
			for (const { text } of boasts) said.add(text);
		}
		expect([...said].sort()).toEqual(BIOSHA_TAUNTS.map(boast => `biosha.taunts.${boast}`).sort());
	});

	it('still boasts once when nobody lets him play', () => {
		const talked = addBioshaTaunts([{ action: 'prepare' } as FightStep], -1);
		expect(talked.map(step => step.action)).toEqual(['prepare', 'fightText']);
	});
});

describe('the prizes of the ranking', () => {
	it('are those of the players at Christmas, without the Golden Napodinos', () => {
		const tickets = [1, 5, 6, 20, 21, 50, 51, 100].map(position => bioshaPrize(position, 1)?.tickets);
		expect(tickets).toEqual([100, 100, 75, 75, 50, 50, 25, 25]);
		expect(bioshaPrize(101, 19)).toBeNull();
		expect(bioshaPrize(101, 20)).toEqual({ items: [{ item: Item.CHRISTMAS_TICKET, quantity: 10 }], tickets: 0 });
		for (let position = 1; position <= 101; position++)
			expect(bioshaPrize(position, 40)!.items.map(({ item }) => item)).not.toContain(Item.GOLDEN_NAPODINO);
	});
});

describe('days and attacks of the event', () => {
	const startAt = new Date('2026-12-28T23:00:00Z');
	const event = { hp: 10, startAt, endAt: new Date(startAt.getTime() + 2 * BIOSHA_DAY_MS) };
	const at = (days: number) => new Date(startAt.getTime() + days * BIOSHA_DAY_MS);

	it('counts the days from the start, not from midnight', () => {
		expect(bioshaEventDay(startAt, new Date('2026-12-29T00:30:00Z'))).toBe(0);
		expect(bioshaEventDay(startAt, new Date('2026-12-29T23:00:00Z'))).toBe(1);
		expect(bioshaAttacksLeft(event, null, at(0.5))).toBe(20);
		expect(bioshaAttacksLeft(event, { day: 0, dayAttacks: 20 }, at(0.9))).toBe(0);
		expect(bioshaAttacksLeft(event, { day: 0, dayAttacks: 20 }, at(1))).toBe(20);
		expect(bioshaAttacksLeft(event, null, at(2))).toBe(0);
		expect(bioshaAttacksLeft({ ...event, hp: 0 }, null, at(0.5))).toBe(0);
		expect(bioshaStatus(event, at(2))).toBe('escaped');
	});

	it.each([
		['2026-12-28T18:00:00-05:00', '2026-12-28T23:00:00.000Z'],
		['2026-12-28T23:00Z', '2026-12-28T23:00:00.000Z'],
		[' 2026-12-28T23:00:00Z ', '2026-12-28T23:00:00.000Z'],
		['2026-12-28T18:00:00', null],
		['28/12/2026', null],
		['2026-13-45T10:00:00Z', null],
		['', null],
		[undefined, null]
	])('reads the start date %s', (value, expected) => {
		expect(readBioshaStart(value)?.toISOString() ?? null).toBe(expected);
	});
});

describe('news of the event', () => {
	it('names the admins and the attacks of each day in the four languages', () => {
		for (const lang of ['ES', 'EN', 'FR', 'DE'] as const) {
			const [title, content] = bioshaHackCopy(lang);
			expect(title).toBe('The Avengers, Bioshasday');
			for (const words of ['Aethry', 'Freenzy', 'Ethernal', '48', '20']) expect(content).toContain(words);
			// His life and the ranking are only seen when facing him.
			expect(content).not.toMatch(/50.?000|ranking|clasificaci|classement|rangliste/i);
			const ending = { hpLeft: 0, finisher: 'Ana', fighters: 12, top: [{ position: 1, name: 'Ana', damage: 900 }] };
			expect(bioshaEndCopy(lang, { ...ending, defeated: true })[1]).toContain('- 1. Ana: 900');
			expect(bioshaEndCopy(lang, { ...ending, defeated: false, hpLeft: 7 })[1]).not.toContain('Ana.');
		}
	});
});
