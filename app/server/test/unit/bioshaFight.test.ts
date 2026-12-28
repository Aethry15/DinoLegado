import {
	BIOSHA_DURATION_MS,
	BIOSHA_FIGHT_TIMEOUT,
	BIOSHA_MAX_HP,
	BIOSHA_TAUNTS,
	bioshaNextAttack,
	bioshaStatus
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { readBioshaStart } from '../../src/Biosha/Service/bioshaEvent.service.js';
import { bioshaEndCopy, bioshaHackCopy } from '../../src/Biosha/Service/bioshaNews.service.js';
import { addBioshaTaunts } from '../../src/Biosha/Service/bioshaTaunts.js';
import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';

type Team = Parameters<typeof calculateFightVsMonsters>[0];
type User = Parameters<typeof calculateFightVsMonsters>[1];

const dinoz = (id: number, power: number) =>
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
		skills: [],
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

	it('has the stats of the Venerable, with more life and some more defence', () => {
		const stats = ({ level, elements, bonus_attack, bonus_defense, resilience, noMove }: MonsterFiche) => ({
			level,
			elements,
			bonus_attack,
			bonus_defense,
			resilience,
			noMove
		});
		expect(stats(bossList[Boss.BIOSHA])).toEqual({ ...stats(bossList[Boss.VENERABLE]), bonus_defense: 80 });
		expect(bossList[Boss.BIOSHA].hp).toBe(100_000);
		const [his, venerable] = [Skill.M_BIOSHA_BINARY, Skill.M_VENERABLE].map(skill => skillList[skill]);
		for (const key of ['energy', 'element', 'priority', 'probability', 'type'] as const)
			expect(his[key]).toEqual(venerable[key]);
	});

	it('hits as hard as the Venerable', () => {
		const blows = (boss: Boss) =>
			calculateFightVsMonsters(
				[dinoz(1, 25)],
				{ id: 'player', cooker: false } as unknown as User,
				PlaceEnum.FORCEBRUT,
				[{ ...bossList[boss], hp: BIOSHA_MAX_HP, maxHp: BIOSHA_MAX_HP }],
				'same',
				undefined,
				{ canUseCapture: false, timeout: BIOSHA_FIGHT_TIMEOUT }
			).steps.flatMap(step => (step.action === 'skillActivate' && step.fid < 0 ? step.targets : []));
		expect(blows(Boss.BIOSHA).length).toBeGreaterThan(0);
		expect(blows(Boss.BIOSHA)).toEqual(blows(Boss.VENERABLE));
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

describe('the time of the event', () => {
	it('lets a player attack again five minutes later', () => {
		const attackedAt = new Date('2026-12-28T23:00:00Z');
		expect(bioshaNextAttack(null, attackedAt)).toBeNull();
		expect(bioshaNextAttack(attackedAt, new Date('2026-12-28T23:04:59.999Z'))?.toISOString()).toBe(
			'2026-12-28T23:05:00.000Z'
		);
		expect(bioshaNextAttack(attackedAt, new Date('2026-12-28T23:05:00Z'))).toBeNull();
	});

	it('ends when his life or the 48 hours do', () => {
		const startAt = new Date('2026-12-28T23:00:00Z');
		const event = { hp: 10, endAt: new Date(startAt.getTime() + BIOSHA_DURATION_MS) };
		expect(event.endAt.toISOString()).toBe('2026-12-30T23:00:00.000Z');
		expect(bioshaStatus(event, startAt)).toBe('active');
		expect(bioshaStatus(event, event.endAt)).toBe('escaped');
		expect(bioshaStatus({ ...event, hp: 0 }, event.endAt)).toBe('defeated');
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
	it('names the admins in the four languages, and the prize for everyone only if he falls', () => {
		for (const lang of ['ES', 'EN', 'FR', 'DE'] as const) {
			const [title, content] = bioshaHackCopy(lang);
			expect(title).toBe('The Avengers, Bioshasday');
			for (const words of ['Aethry', 'Freenzy', 'Ethernal', '48']) expect(content).toContain(words);
			// His life and the ranking are only seen when facing him.
			expect(content).not.toMatch(/50.?000|ranking|clasificaci|classement|rangliste/i);
			const ending = { hpLeft: 0, finisher: 'Ana', fighters: 12, top: [{ position: 1, name: 'Ana', damage: 900 }] };
			const prize = /servidor y llega|whole server|tout le serveur|ganzen Server/;
			expect(bioshaEndCopy(lang, { ...ending, defeated: true })[1]).toContain('- 1. Ana: 900');
			expect(bioshaEndCopy(lang, { ...ending, defeated: true })[1]).toMatch(prize);
			expect(bioshaEndCopy(lang, { ...ending, defeated: false, hpLeft: 7 })[1]).not.toMatch(prize);
			expect(bioshaEndCopy(lang, { ...ending, defeated: false, hpLeft: 7 })[1]).not.toContain('Ana.');
		}
	});
});
