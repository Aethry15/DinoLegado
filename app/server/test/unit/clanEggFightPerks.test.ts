import { CLAN_EGG_RANKS, type ClanEggRank } from '@dinorpg/core/models/clan/clanEgg.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightBetweenPlayers } from '../../src/Fight/Service/fight.service.js';
import { CLAN_BATTLE_RULES, type DinozToGetFighter, STANDARD_PVP_RULES } from '../../src/utils/fight/fight.mapper.js';

const place = PlaceEnum.DINOVILLE;
const seeds = Array.from({ length: 40 }, (_, i) => `clan-egg-perks-${i}`);

const dinoz = (
	id: number,
	rank: ClanEggRank | null = null,
	life = 100,
	used?: { revive: boolean; shield: boolean }
): DinozToGetFighter => ({
	id,
	userId: `player-${id}`,
	name: `Fixture ${id}`,
	level: 20,
	life,
	maxLife: 100,
	nbrUpFire: 4,
	nbrUpWood: 4,
	nbrUpWater: 4,
	nbrUpLightning: 4,
	nbrUpAir: 4,
	display: 'st00000000000000',
	items: [],
	skills: [],
	status: [],
	catches: [],
	clanEggRank: rank,
	...(used ? { clanWarUse: used } : {})
});

const fight = (rules: typeof CLAN_BATTLE_RULES, a: DinozToGetFighter[], b: DinozToGetFighter[], seed: string) =>
	calculateFightBetweenPlayers(rules, a, false, b, false, place, undefined, seed);

const auras = (steps: FightStep[], fid: number, color: string) =>
	steps.filter(step => step.action === 'aura' && step.fid === fid && step.color === color).length;

describe('Clan Championship egg ranks in fights', () => {
	it('work outside clan battles too', () => {
		let compared = 0;
		for (const seed of seeds) {
			const firstHit = (rank: ClanEggRank | null) =>
				fight(STANDARD_PVP_RULES, [dinoz(1)], [dinoz(2, rank)], seed).steps.find(
					step => step.action === 'hit' && step.target.id === 2 && step.damage
				);
			const plain = firstHit(null);
			const armored = firstHit('F');
			if (plain?.action !== 'hit' || armored?.action !== 'hit' || !plain.damage || plain.damage < 2) continue;
			expect(armored.damage).toBe(plain.damage - 1);
			compared++;
		}
		expect(compared).toBeGreaterThan(5);
		// The once-per-fight revive of rank A works in an ordinary fight as well.
		const revived = seeds.some(
			seed =>
				fight(STANDARD_PVP_RULES, [dinoz(1, 'A', 30)], [dinoz(2), dinoz(3)], seed).attackers[0].clanPerksUsed?.revive
		);
		expect(revived).toBe(true);
	});

	it('never break a fight, whatever the ranks on both sides', () => {
		for (const seed of seeds) {
			const ranks = [...CLAN_EGG_RANKS];
			const a = ranks.slice(0, 5).map((rank, i) => dinoz(10 + i, rank, 60 + i * 10));
			const b = ranks.slice(4).map((rank, i) => dinoz(20 + i, rank, 60 + i * 10));
			const result = fight(CLAN_BATTLE_RULES, a, b, seed);
			for (const fighter of [...result.attackers, ...result.defenders]) {
				expect(fighter.hpLost).toBeGreaterThanOrEqual(0);
			}
		}
	});

	it('F takes 1 less damage from the first hit it receives', () => {
		let compared = 0;
		for (const seed of seeds) {
			const firstHit = (rank: ClanEggRank | null) =>
				fight(CLAN_BATTLE_RULES, [dinoz(1)], [dinoz(2, rank)], seed).steps.find(
					step => step.action === 'hit' && step.target.id === 2 && step.damage
				);
			const plain = firstHit(null);
			const armored = firstHit('F');
			if (plain?.action !== 'hit' || armored?.action !== 'hit' || !plain.damage || plain.damage < 2) continue;
			expect(armored.damage).toBe(plain.damage - 1);
			compared++;
		}
		expect(compared).toBeGreaterThan(5);
	});

	it('D, C and S trigger now and then', () => {
		const count = (rank: ClanEggRank, test: (steps: FightStep[]) => number) =>
			seeds.reduce(
				(sum, seed) => sum + test(fight(CLAN_BATTLE_RULES, [dinoz(1, rank)], [dinoz(2), dinoz(3)], seed).steps),
				0
			);
		expect(count('D', steps => auras(steps, 1, '0xFF7A1A'))).toBeGreaterThan(0);
		expect(count('C', steps => auras(steps, 1, '0xD0243C'))).toBeGreaterThan(0);
		expect(
			count('S', steps => steps.filter(s => s.action === 'addStatus' && s.status === FightStatus.STUNNED).length)
		).toBeGreaterThan(0);
		// Without the rank, never
		expect(count('F', steps => auras(steps, 1, '0xFF7A1A') + auras(steps, 1, '0xD0243C'))).toBe(0);
	});

	it('D sends one shockwave, like Crush, that hits every other opponent with the damage of the first blow', () => {
		let waves = 0;
		for (const seed of Array.from({ length: 120 }, (_, i) => `clan-egg-shockwave-${i}`)) {
			const steps = fight(CLAN_BATTLE_RULES, [dinoz(1, 'D')], [dinoz(2), dinoz(3), dinoz(4)], seed).steps;
			let firstBlow: { target: number; damage: number } | null = null;
			for (let i = 0; i < steps.length; i++) {
				const step = steps[i];
				if (step.action === 'moveTo' || step.action === 'counter' || step.action === 'newTurn') firstBlow = null;
				if (step.action === 'hit' && step.fighter.id === 1 && firstBlow === null && step.damage !== null)
					firstBlow = { target: step.target.id, damage: step.damage };
				if (step.action !== 'aura' || step.fid !== 1 || step.color !== '0xFF7A1A') continue;
				const wave = steps.slice(i + 1).find(s => s.action === 'skillActivate');
				expect(wave?.action).toBe('skillActivate');
				if (wave?.action !== 'skillActivate') continue;
				waves++;
				expect(wave.skill).toBe(Skill.ECRASEMENT);
				expect(firstBlow).not.toBeNull();
				// Every other opponent, never the target of the assault, all with the damage of its first blow
				expect(wave.targets.some(t => t.tid === firstBlow!.target)).toBe(false);
				expect(wave.targets.length).toBeGreaterThan(0);
				for (const t of wave.targets) expect(t.damages).toBe(firstBlow!.damage);
			}
		}
		expect(waves).toBeGreaterThan(0);
	});

	it('C steals life at most once per assault, even with several blows', () => {
		let multiBlowAssaults = 0;
		for (const seed of Array.from({ length: 200 }, (_, i) => `clan-egg-steal-${i}`)) {
			// Fièvre brûlante raises the combo chance to 30 %: several blows in one assault.
			const striker = { ...dinoz(1, 'C'), skills: [{ skillId: Skill.FIEVRE_BRULANTE }] };
			const steps = fight(CLAN_BATTLE_RULES, [striker], [dinoz(2)], seed).steps;
			let blows = 0;
			let steals = 0;
			const close = () => {
				if (blows > 1) multiBlowAssaults++;
				expect(steals).toBeLessThanOrEqual(1);
				blows = 0;
				steals = 0;
			};
			for (const step of steps) {
				if (step.action === 'moveTo' || step.action === 'counter' || step.action === 'newTurn') close();
				if (step.action === 'hit' && step.fighter.id === 1) blows++;
				if (step.action === 'aura' && step.fid === 1 && step.color === '0xD0243C') steals++;
			}
			close();
		}
		expect(multiBlowAssaults).toBeGreaterThan(0);
	});

	it('S can also immobilize with a counter', () => {
		let fromCounters = 0;
		for (const seed of Array.from({ length: 300 }, (_, i) => `clan-egg-counter-${i}`)) {
			// Vendetta raises its counter chance to 20 %: the fixtures do not counter otherwise.
			const countering = { ...dinoz(1, 'S'), skills: [{ skillId: Skill.VENDETTA }] };
			const steps = fight(CLAN_BATTLE_RULES, [countering], [dinoz(2)], seed).steps;
			let fromCounter = false;
			for (const step of steps) {
				if (step.action === 'counter') fromCounter = step.fighter.id === 1;
				else if (step.action === 'newTurn') fromCounter = false;
				else if (
					fromCounter &&
					step.action === 'addStatus' &&
					step.status === FightStatus.STUNNED &&
					step.fighter.id === 2
				) {
					fromCounters++;
				}
			}
		}
		expect(fromCounters).toBeGreaterThan(0);
	});

	it('A comes back once per war', () => {
		let revived = 0;
		for (const seed of seeds) {
			const result = fight(CLAN_BATTLE_RULES, [dinoz(1, 'A', 30)], [dinoz(2), dinoz(3)], seed);
			if (result.attackers[0].clanPerksUsed?.revive) {
				revived++;
				expect(auras(result.steps, 1, '0xFFD24A')).toBe(1);
			}
			const spent = fight(
				CLAN_BATTLE_RULES,
				[dinoz(1, 'A', 30, { revive: true, shield: false })],
				[dinoz(2), dinoz(3)],
				seed
			);
			expect(spent.attackers[0].clanPerksUsed).toBeUndefined();
		}
		expect(revived).toBeGreaterThan(0);
	});

	it('SS calls 3 gorilloz spirits that fight, and casts Vignes, Etat primal and Printemps précoce as they fall', () => {
		let shielded = 0;
		let allFell = 0;
		let attacked = 0;
		let survivedHit = 0;
		for (const seed of seeds) {
			// Sturdy enough to see its spirits fall
			const caller = { ...dinoz(1, 'SS', 300), maxLife: 500 };
			const result = fight(CLAN_BATTLE_RULES, [caller], [dinoz(2), dinoz(3), dinoz(4), dinoz(5)], seed);
			const spirits = result.fighters.filter(f => f.name === 'egrllz').map(f => f.id);
			expect(result.fighters.some(f => f.name === 'rkrgns')).toBe(false);
			if (result.attackers[0].clanPerksUsed?.shield) {
				shielded++;
				expect(spirits).toHaveLength(3);
				// Reinforcements like any other: they attack, and anybody can hit them
				expect(
					result.steps.some(
						s => s.action === 'addStatus' && spirits.includes(s.fighter.id) && s.status === FightStatus.INTANGIBLE
					)
				).toBe(false);
				if (result.steps.some(s => s.action === 'hit' && spirits.includes(s.fighter.id))) attacked++;
				const fallen = result.steps.filter(s => s.action === 'death' && spirits.includes(s.fighter.id)).length;
				const hitsTaken = result.steps.filter(
					s => s.action === 'hit' && spirits.includes(s.target.id) && s.damage
				).length;
				if (hitsTaken > fallen) survivedHit++;
				// One skill per fallen spirit, in this order, cast by the Dinoz while it stands
				const cast = result.steps
					.filter(s => s.action === 'skillAnnounce' && s.fid === 1)
					.map(s => (s.action === 'skillAnnounce' ? s.skill : null));
				const all = [Skill.VIGNES, Skill.ETAT_PRIMAL, Skill.PRINTEMPS_PRECOCE];
				const spiritCasts = cast.filter(skill => all.includes(skill as Skill));
				expect(spiritCasts).toEqual(all.slice(0, spiritCasts.length));
				expect(spiritCasts.length).toBeLessThanOrEqual(fallen);
				if (spiritCasts.length === 3) allFell++;
			} else {
				expect(spirits).toHaveLength(0);
			}
			const spent = fight(
				CLAN_BATTLE_RULES,
				[dinoz(1, 'SS', 100, { revive: false, shield: true })],
				[dinoz(2), dinoz(3)],
				seed
			);
			expect(spent.fighters.some(f => f.name === 'egrllz')).toBe(false);
		}
		expect(shielded).toBeGreaterThan(0);
		expect(attacked).toBeGreaterThan(0);
		expect(survivedHit).toBeGreaterThan(0);
		expect(allFell).toBeGreaterThan(0);
	});
});
