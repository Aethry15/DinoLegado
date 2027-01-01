import type { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FighterRecap, FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { getMonsterKeyById } from '@dinorpg/core/models/monster/monsterKeyMap.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { monsterLivesAt } from '@dinorpg/core/models/monster/monsterSpawn.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import {
	korgonType,
	PISTACHE_CHANCE,
	PISTACHE_LOOK,
	type Wand,
	WAND_DUEL_BAND_CHANCE,
	WAND_DUEL_BAND_SIZE,
	WAND_DUEL_DAMAGE,
	type WandDuelFight
} from '@dinorpg/core/models/wandDuel/wandDuel.js';

import type { Prisma } from '../../../../prisma/client.js';
import { resolveCurrentMission } from '../../Mission/Service/missionCurrent.service.js';
import { type KnownWandDuel, knownWandDuel, wandDuelMasks, wandDuelShield, wandOf } from './wandDuelEvent.service.js';

type Tx = Prisma.TransactionClient;
type Fought = Pick<FightResult, 'fighters' | 'history'>;
type Duelist = { id: number; display: string; missions?: Parameters<typeof resolveCurrentMission>[0] };

/** An ordinary fight of an account that has a wand. */
export interface WandDuelEncounter {
	duel: KnownWandDuel;
	userId: string;
	wand: Wand;
	/** Who the Dinoz fight: the monsters of the place, or the band that has turned up instead. */
	foes: MonsterFiche[];
	/** Mask of the band, if it is one. */
	mask: Wand | null;
	team: Duelist[];
	/** Dinoz already changed into Pistache. */
	pistaches: Set<number>;
}

const pick = <T>(list: readonly T[], random: () => number) => list[Math.floor(random() * list.length)];

/** Monsters that the missions of the group ask for in this place. */
function missionTargets(team: readonly Pick<Duelist, 'missions'>[], placeId: PlaceEnum): Set<string> {
	const zone = placeListv2[placeId]?.map;
	return new Set(
		team.flatMap(({ missions }) => {
			const goal = missions?.length ? resolveCurrentMission(missions, placeId)?.currentGoal : null;
			if (goal?.type !== 'KILL') return [];
			const { place, zone: where, monsterKeys } = goal.kill;
			return (place == null || place === placeId) && (where == null || where === zone) ? (monsterKeys ?? []) : [];
		})
	);
}

/**
 * Whether a mission of the group still asks to kill certain monsters. No band turns up, wherever the group is, until they
 * are all down: the duel never gets in the way of a mission.
 */
export const isOnAKillingMission = (team: readonly Pick<Duelist, 'missions'>[]) =>
	team.some(({ missions }) => {
		const mission = missions?.length ? resolveCurrentMission(missions) : null;
		return !!mission?.definition.goals
			.slice(mission.state.progression)
			.some(goal => goal.type === 'KILL' && goal.kill.monsterKeys?.length);
	});

/** Size of the Korgons of a band: the more there are, the smaller, so that they all fit. */
const korgonSize = (count: number) => (count > 6 ? 60 : count > 4 ? 70 : 80);

/** The Korgons are easy to beat: what is hard is to beat enough of them. Share they have of the life and the strength. */
const BAND_LIFE = 0.7;
const BAND_STRENGTH = 0.6;

/**
 * The band that takes the place of the monsters of an encounter: of their level but weaker, and never fewer than three.
 * If they are more than the monsters, they also share out the life of each one.
 */
export function korgonBand(monsters: readonly MonsterFiche[], mask: Wand, damageTaken: number): MonsterFiche[] {
	const { id, name } = monsterList[Monster.AVENGER_KORGON];
	const each = Math.ceil(WAND_DUEL_BAND_SIZE / monsters.length);
	const size = korgonSize(each * monsters.length);
	return monsters.flatMap(({ level, hp, elements, resilience, bonus_attack, bonus_defense }) =>
		Array.from({ length: each }, () => ({
			id,
			name,
			level,
			hp: Math.ceil((hp * BAND_LIFE) / each),
			elements: {
				fire: Math.round(elements.fire * BAND_STRENGTH),
				water: Math.round(elements.water * BAND_STRENGTH),
				lightning: Math.round(elements.lightning * BAND_STRENGTH),
				wood: Math.round(elements.wood * BAND_STRENGTH),
				air: Math.round(elements.air * BAND_STRENGTH)
			},
			resilience,
			bonus_attack,
			bonus_defense,
			odds: 0,
			zones: [],
			skills: [],
			canBeCaptured: false,
			display: korgonType(mask),
			size,
			...(damageTaken > 1 && { damageTaken })
		}))
	);
}

/**
 * Whether a band turns up, and how hard the Dinoz hit. In the ordinary fights the wand doubles their damage on every
 * monster but the ones that only show up for a mission; on a band, only if its mask is of the element of the wand.
 * They never turn up in a mission that asks to kill certain monsters, nor replace the monsters of other events.
 */
export async function enterWandDuel(
	db: Pick<Tx, 'wandDuelPlayer' | 'wandDuelPistache'>,
	userId: string,
	team: readonly Duelist[],
	monsters: readonly MonsterFiche[],
	placeId: PlaceEnum,
	random: () => number = Math.random
): Promise<WandDuelEncounter | null> {
	const duel = knownWandDuel();
	const place = placeListv2[placeId];
	if (!duel || !place || !monsters.length) return null;
	const wand = await wandOf(db, duel.id, userId);
	if (!wand) return null;
	const changed = await db.wandDuelPistache.findMany({
		where: { eventId: duel.id, dinozId: { in: team.map(({ id }) => id) } },
		select: { dinozId: true }
	});

	const targets = missionTargets(team, placeId);
	const isTarget = ({ id }: MonsterFiche) => targets.has(getMonsterKeyById(id) ?? '');
	const livesHere = (monster: MonsterFiche) => monster.odds > 0 && monsterLivesAt(monster, place);
	const masks = wandDuelMasks(duel);
	const replaceable =
		!isOnAKillingMission(team) &&
		monsters.every(monster => livesHere(monster) && !monster.boss && !monster.special && !monster.events?.length);
	const mask = masks.length && replaceable && random() < WAND_DUEL_BAND_CHANCE ? pick(masks, random) : null;
	return {
		duel,
		userId,
		wand,
		mask,
		foes: mask
			? korgonBand(monsters, mask, mask === wand ? WAND_DUEL_DAMAGE : 1)
			: monsters.map(monster =>
					monster.boss || (isTarget(monster) && !livesHere(monster))
						? monster
						: { ...monster, damageTaken: (monster.damageTaken ?? 1) * WAND_DUEL_DAMAGE }
				),
		team: [...team],
		pistaches: new Set(changed.map(({ dinozId }) => dinozId))
	};
}

/**
 * Each Dinoz that the rays hit may come out of it as Pistache. The first ray it withstands is the one that changes it,
 * and the history tells it right after.
 */
export function enchantDinoz(
	history: readonly FightStep[],
	korgons: ReadonlySet<number>,
	dinoz: ReadonlySet<number>,
	random: () => number = Math.random
): { history: FightStep[]; changed: number[] } {
	const changedAt = new Map<number, FightStep>();
	const seen = new Set<number>();
	for (const [i, step] of history.entries()) {
		if (step.action !== 'hit' || step.skill || !step.damage || !korgons.has(step.fighter.id)) continue;
		const { target } = step;
		if (!dinoz.has(target.id) || seen.has(target.id)) continue;
		const next = history
			.slice(i + 1)
			.find(({ action }) => action === 'death' || action === 'hit' || action === 'newTurn');
		if (next?.action === 'death' && next.fighter.id === target.id) continue;
		seen.add(target.id);
		if (random() < PISTACHE_CHANCE) changedAt.set(i, { action: 'enchant', fighter: target });
	}
	return {
		history: history.flatMap((step, i) => {
			const change = changedAt.get(i);
			return change ? [step, change] : [step];
		}),
		changed: [...changedAt.values()].flatMap(step => (step.action === 'enchant' ? [step.fighter.id] : []))
	};
}

/** Puts the wands in the fight, and wears down the shield that the whole server shares with the Korgons that fell. */
export async function leaveWandDuel<T extends Fought>(
	db: Pick<Tx, 'wandDuelHit' | 'wandDuelPistache'>,
	{ duel, userId, wand, mask, team, pistaches }: WandDuelEncounter,
	fight: T,
	random: () => number = Math.random
): Promise<T & { wandDuel?: WandDuelFight }> {
	const looks = new Set(team.filter(({ id }) => pistaches.has(id)).map(({ display }) => display));
	const korgons = new Set<number>();
	const fighters = fight.fighters.map((fighter): FighterRecap => {
		if (mask && fighter.type === FighterType.MONSTER && fighter.display === korgonType(mask)) {
			korgons.add(fighter.id);
			return { ...fighter, wand: mask };
		}
		// A clone carries the wand and the looks of its Dinoz.
		if (fighter.type !== FighterType.DINOZ && fighter.type !== FighterType.CLONE) return fighter;
		return { ...fighter, wand, ...(looks.has(fighter.display ?? '') && { look: PISTACHE_LOOK }) };
	});
	if (!mask) return { ...fight, fighters };

	const beaten = new Set(
		fight.history.flatMap(step => (step.action === 'death' && korgons.has(step.fighter.id) ? [step.fighter.id] : []))
	).size;
	const double = mask === wand;
	const damage = beaten * (double ? WAND_DUEL_DAMAGE : 1);
	if (damage > 0) await db.wandDuelHit.create({ data: { eventId: duel.id, userId, mask, damage } });
	const dinoz = new Set(team.filter(({ id }) => !pistaches.has(id)).map(({ id }) => id));
	const { history, changed } = enchantDinoz(fight.history, korgons, dinoz, random);
	if (changed.length)
		await db.wandDuelPistache.createMany({
			data: changed.map(dinozId => ({ eventId: duel.id, dinozId })),
			skipDuplicates: true
		});
	return {
		...fight,
		fighters,
		history,
		wandDuel: {
			mask,
			beaten,
			damage,
			double,
			shield: wandDuelShield({ ...duel, taken: { ...duel.taken, [mask]: duel.taken[mask] + damage } })
		}
	};
}
