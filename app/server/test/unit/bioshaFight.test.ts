import {
	BIOSHA_DURATION_MS,
	BIOSHA_FIGHT_TIMEOUT,
	BIOSHA_MAX_EGGS,
	BIOSHA_MAX_HP,
	BIOSHA_START_AT,
	BIOSHA_TAUNTS,
	BIOSHA_XP_MULTIPLIER,
	bioshaFinalPhase,
	bioshaLife,
	bioshaNextAttack,
	bioshaStatus,
	bioshaWeak,
	rollBioshaEgg
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { readBioshaStart } from '../../src/Biosha/Service/bioshaEvent.service.js';
import { bioshaEndCopy, bioshaHackCopy } from '../../src/Biosha/Service/bioshaNews.service.js';
import { bioshaNow } from '../../src/Biosha/Service/bioshaPhase.js';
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
		expect(bossList[Boss.BIOSHA].hp).toBe(300_000);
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
		for (let round = 0; round < BIOSHA_TAUNTS.length; round++) {
			const talked = addBioshaTaunts(steps, boss.id, false, () => (round + 0.5) / BIOSHA_TAUNTS.length);
			const boasts = talked.flatMap(step => (step.action === 'fightText' ? [step.text] : []));
			expect(boasts).toHaveLength(3);
			expect(new Set(boasts.map(({ text }) => text)).size).toBe(3);
			expect(boasts.every(text => text.type === 'talk' && text.speakerFid === boss.id)).toBe(true);
			expect(talked.filter(step => step.action !== 'fightText')).toEqual(steps);
			for (const { text } of boasts) said.add(text);
		}
		expect([...said].sort()).toEqual(BIOSHA_TAUNTS.map(boast => `biosha.taunts.${boast}`).sort());
	});

	it('reserves the opening line for rage without adding a fourth speech', () => {
		const steps = [
			{ action: 'prepare' },
			...Array.from({ length: 4 }, () => ({ action: 'newTurn', fighter: { id: -1 } }))
		] as FightStep[];
		for (const hp of [101, 100, 1]) {
			const replay = addBioshaTaunts(steps, -1, bioshaFinalPhase({ hp, maxHp: 1000 }), () => 0);
			const lines = replay.flatMap(step => (step.action === 'fightText' ? [step.text.text] : []));
			expect(lines).toHaveLength(3);
			expect(new Set(lines).size).toBe(3);
			expect(lines.filter(t => t === 'biosha.rageOpening')).toHaveLength(hp <= 100 ? 1 : 0);
			if (hp <= 100) expect(lines[0]).toBe('biosha.rageOpening');
			expect(replay.filter(step => step.action !== 'fightText')).toEqual(steps);
		}
	});
	it('still boasts once when nobody lets him play', () => {
		const talked = addBioshaTaunts([{ action: 'prepare' } as FightStep], -1);
		expect(talked.map(step => step.action)).toEqual(['prepare', 'fightText']);
	});
});

describe('the final phase and the last two days', () => {
	const endAt = new Date('2027-01-04T00:00:00Z');
	const early = new Date('2026-12-31T12:00:00Z');
	const late = new Date('2027-01-02T00:00:00Z');
	const now = (hp: number, at = early) => bioshaNow({ hp, maxHp: 1_000_000, endAt }, at);
	const attack = (boss: MonsterFiche, seed: string, team = [dinoz(1, 18), dinoz(2, 18), dinoz(3, 18)]) =>
		calculateFightVsMonsters(
			team,
			{ id: 'player', cooker: false } as unknown as User,
			PlaceEnum.FORCEBRUT,
			[boss],
			seed,
			undefined,
			{ canUseCapture: false, timeout: BIOSHA_FIGHT_TIMEOUT }
		);
	const blows = (boss: MonsterFiche) =>
		Array.from({ length: 30 }, (_, seed) => attack(boss, `phase-${seed}`).steps)
			.flat()
			.flatMap(step => (step.action === 'skillActivate' && step.fid < 0 ? [step] : []));

	it('starts at a tenth of the life he has in the event, whatever it is, and ends when he falls', () => {
		const phase = (hp: number, maxHp: number) => bioshaFinalPhase({ hp, maxHp });
		expect([phase(100_001, 1_000_000), phase(100_000, 1_000_000), phase(1, 1_000_000)]).toEqual([false, true, true]);
		expect([phase(30_001, 300_000), phase(30_000, 300_000), phase(0, 300_000)]).toEqual([false, true, false]);
	});

	it('is the same Biosha until then', () => {
		const { boss, xpMultiplier } = now(100_001);
		expect(boss).toEqual({ ...bossList[Boss.BIOSHA], hp: 100_001, maxHp: 1_000_000 });
		expect(xpMultiplier).toBe(BIOSHA_XP_MULTIPLIER);
	});

	it('brings another look, two attacks more and 20 % more gold and XP', () => {
		const { boss, xpMultiplier } = now(100_000);
		expect(boss.display).toBe('biosha_rage');
		expect(boss.skills).toEqual([Skill.M_BIOSHA_BINARY, Skill.M_BIOSHA_REBOOT, Skill.M_BIOSHA_VIRUS]);
		expect(boss.gold! / bossList[Boss.BIOSHA].gold!).toBeCloseTo(1.2);
		expect(xpMultiplier / BIOSHA_XP_MULTIPLIER).toBeCloseTo(1.2);
		expect(boss.damageTaken).toBeUndefined();
	});

	it('uses the three attacks, and the new ones hit everybody harder', () => {
		const used = blows(now(100_000).boss);
		const mean = (skill: Skill) => {
			const damages = used.filter(step => step.skill === skill).flatMap(step => step.targets.map(t => t.damages ?? 0));
			expect(damages.length, String(skill)).toBeGreaterThan(20);
			return damages.reduce((sum, damage) => sum + damage, 0) / damages.length;
		};
		const binary = mean(Skill.M_BIOSHA_BINARY);
		expect(mean(Skill.M_BIOSHA_REBOOT)).toBeGreaterThan(binary);
		expect(mean(Skill.M_BIOSHA_VIRUS)).toBeGreaterThan(binary);
		expect(used.some(step => step.skill === Skill.M_BIOSHA_VIRUS && step.targets.length === 3)).toBe(true);
		expect(new Set(blows(now(500_000).boss).map(step => step.skill))).toEqual(new Set([Skill.M_BIOSHA_BINARY]));
	});

	it('takes exactly twice the damage in the last 48 hours, and it is what the fight shows', () => {
		expect(
			[new Date(late.getTime() - 1), late, new Date(endAt.getTime() - 1), endAt].map(at => bioshaWeak(endAt, at))
		).toEqual([false, true, true, false]);
		const [before, after] = [early, late].map(at => attack(now(500_000, at).boss, 'twice'));
		const lost = 500_000 - before.bioshaHpLeft!;
		expect(lost).toBeGreaterThan(0);
		expect(500_000 - after.bioshaHpLeft!).toBe(2 * lost);
		const shown = after.steps.flatMap(step => {
			if (step.action === 'hit' && step.target.id < 0) return [step.damage ?? 0];
			if (step.action === 'looseHp' && step.fid < 0) return [step.hp];
			if (step.action === 'skillActivate' && step.fid > 0) return step.targets.map(target => target.damages ?? 0);
			return [];
		});
		expect(shown.reduce((sum, damage) => sum + damage, 0)).toBe(2 * lost);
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

	it('goes from December 30 to the end of Sunday, January 3, or until his life ends', () => {
		const startAt = readBioshaStart(BIOSHA_START_AT)!;
		expect(startAt.toISOString()).toBe('2026-12-30T00:00:00.000Z');
		const event = { hp: 10, endAt: new Date(startAt.getTime() + BIOSHA_DURATION_MS) };
		expect(event.endAt.toISOString()).toBe('2027-01-04T00:00:00.000Z');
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
		['off', null],
		[undefined, null]
	])('reads the start date %s', (value, expected) => {
		expect(readBioshaStart(value)?.toISOString() ?? null).toBe(expected);
	});
});

describe('the bar of his life', () => {
	it('goes from full to empty, and is never empty while he stands', () => {
		const life = (hp: number) => bioshaLife({ hp, maxHp: BIOSHA_MAX_HP });
		expect([BIOSHA_MAX_HP, BIOSHA_MAX_HP / 2, 1, 0].map(life)).toEqual([100, 50, 0.5, 0]);
	});
});

describe('the rank egg of an attack', () => {
	it('comes 15 times out of 100, and never once the account has three', () => {
		expect(rollBioshaEgg(0, () => 0.1499)).toBe('F');
		expect(rollBioshaEgg(0, () => 0.15)).toBeNull();
		expect(rollBioshaEgg(BIOSHA_MAX_EGGS - 1, () => 0)).toBe('F');
		expect(rollBioshaEgg(BIOSHA_MAX_EGGS, () => 0)).toBeNull();
		const found = Array.from({ length: 20_000 }, () => rollBioshaEgg(0)).filter(Boolean).length;
		expect(found / 20_000).toBeGreaterThan(0.13);
		expect(found / 20_000).toBeLessThan(0.17);
	});
});

describe('news of the event', () => {
	it('names the admins in the four languages, and the prize for everyone only if he falls', () => {
		const lastDay = {
			ES: 'el domingo 3 de enero.',
			EN: 'on Sunday 3 January.',
			FR: 'le dimanche 3 janvier.',
			DE: 'am Sonntag, 3. Januar, zerstören.'
		};
		for (const lang of ['ES', 'EN', 'FR', 'DE'] as const) {
			const [title, content] = bioshaHackCopy(lang, new Date('2027-01-04T00:00:00Z'));
			expect(title).toBe('Biosha Attack');
			for (const words of ['Aethry', 'Freenzy', 'Ethernal', lastDay[lang]]) expect(content).toContain(words);
			// His life and the ranking are only seen when facing him.
			expect(content).not.toMatch(/[35]0.?000|ranking|clasificaci|classement|rangliste/i);
			const ending = { finisher: 'Ana', fighters: 12, top: [{ position: 1, name: 'Ana', damage: 900 }] };
			const prize = /servidor y llega|whole server|tout le serveur|ganzen Server/;
			expect(bioshaEndCopy(lang, { ...ending, defeated: true })[1]).toContain('- 1. Ana: 900');
			expect(bioshaEndCopy(lang, { ...ending, defeated: true })[1]).toMatch(prize);
			expect(bioshaEndCopy(lang, { ...ending, defeated: true })[1]).toContain('Biosha Attack');
			expect(bioshaEndCopy(lang, { ...ending, defeated: false })[1]).toContain('Biosha Attack');
			expect(bioshaEndCopy(lang, { ...ending, defeated: false })[1]).not.toMatch(prize);
			expect(bioshaEndCopy(lang, { ...ending, defeated: false })[1]).not.toContain('Ana.');
		}
	});
});
