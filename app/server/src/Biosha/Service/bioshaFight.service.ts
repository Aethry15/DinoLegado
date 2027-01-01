import {
	BIOSHA_FIGHT_TIMEOUT,
	BIOSHA_GOLD_JACKPOT,
	BIOSHA_REWARD_LEVEL,
	type BioshaAttackResult,
	bioshaFinalPhase,
	bioshaNextAttack,
	bioshaStatus,
	rollBioshaEgg
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { CLAN_EGG_ITEM_IDS } from '@dinorpg/core/models/clan/clanEgg.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightOutcome, type FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { getDinozFightDataRequest } from '../../Dinoz/Controller/getDinozFight.controller.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { calculateFightVsMonsters, rewardSpecialFightVsMonstersTx } from '../../Fight/Service/fight.service.js';
import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { bioshaPosition, closeBioshaEvent, currentBioshaEvent } from './bioshaEvent.service.js';
import { bioshaNow } from './bioshaPhase.js';
import { bioshaTurns } from './bioshaQueue.js';
import { payBioshaAttack } from './bioshaRewards.service.js';
import { addBioshaTaunts } from './bioshaTaunts.js';

type FightData = NonNullable<Awaited<ReturnType<typeof getDinozFightDataRequest>>>;

const isFree = (dinoz: FightData['dinoz'][number]) =>
	dinoz.placeId === PlaceEnum.FORCEBRUT &&
	dinoz.life > 0 &&
	dinoz.state === null &&
	!dinoz.concentration &&
	!dinoz.canRename;

/**
 * One attack of a player on Biosha, with the group of the Dinoz, when its turn comes. The life he loses comes off the bar the
 * whole server shares. The Dinoz keep the life they came with, but each one spends an action or a potion of
 * the Bruja Lola, and the attack pays three times the XP of an ordinary fight that was won, and somewhat more gold.
 * It may also bring a rank egg. In his final phase the XP and the gold go up, and in the last days he takes
 * twice the damage.
 */
export function attackBiosha(
	userId: string,
	dinozId: number,
	acceptedPotions: number
): Promise<FightResult & { biosha: BioshaAttackResult }> {
	return bioshaTurns(userId, () => fightBiosha(userId, dinozId, acceptedPotions));
}

function fightBiosha(
	userId: string,
	dinozId: number,
	acceptedPotions: number
): Promise<FightResult & { biosha: BioshaAttackResult }> {
	return withUserGameplayTransaction(userId, async tx => {
		const startedAt = new Date();
		const event = await currentBioshaEvent(tx, startedAt);
		if (!event || bioshaStatus(event, new Date()) === 'escaped')
			throw new ExpectedError('biosha.notActive', { statusCode: 409 });
		if (event.hp <= 0) throw new ExpectedError('biosha.defeated', { statusCode: 409 });
		const fighterKey = { eventId_userId: { eventId: event.id, userId } };
		const record = await tx.bioshaFighter.findUnique({ where: fighterKey });
		if (bioshaNextAttack(record?.attackedAt, new Date()))
			throw new ExpectedError('biosha.tooSoon', { statusCode: 409 });

		const user = await getDinozFightDataRequest(dinozId, userId, tx);
		const leader = user?.dinoz.find(dinoz => dinoz.id === dinozId && dinoz.userId === userId);
		if (!user || !leader) throw new ExpectedError('dinozNotFound', { statusCode: 404 });
		if (leader.placeId !== PlaceEnum.FORCEBRUT) throw new ExpectedError('biosha.wrongPlace', { statusCode: 400 });
		if (leader.leaderId) throw new ExpectedError('biosha.followsLeader', { statusCode: 400 });
		if (leader.life <= 0) throw new ExpectedError('dead', { statusCode: 400 });
		if (!isFree(leader)) throw new ExpectedError('biosha.unavailableDinoz', { statusCode: 400 });
		// Captured monsters stay out: this fight does not settle what happens to them.
		const team = [
			leader,
			...user.dinoz.filter(dinoz => dinoz.leaderId === leader.id && dinoz.userId === userId && isFree(dinoz))
		].map(dinoz => ({ ...dinoz, catches: [] }));
		await assertNoActiveMtDungeon(
			userId,
			team.map(dinoz => dinoz.id),
			tx
		);

		await payBioshaAttack(
			tx,
			userId,
			team.map(dinoz => dinoz.id),
			acceptedPotions
		);

		const { boss: biosha, xpMultiplier } = bioshaNow(event, startedAt);
		const fight = calculateFightVsMonsters(team, user, PlaceEnum.FORCEBRUT, [biosha], undefined, undefined, {
			canUseCapture: false,
			timeout: BIOSHA_FIGHT_TIMEOUT
		});
		const reward = await rewardSpecialFightVsMonstersTx(
			tx,
			team,
			[{ ...biosha, level: BIOSHA_REWARD_LEVEL }],
			{
				...fight,
				outcome: FightOutcome.AttackerWin,
				attackers: fight.attackers.map(attacker => ({ ...attacker, hpLost: 0, goldLost: 0, statusGained: [] })),
				catches: []
			},
			PlaceEnum.FORCEBRUT,
			user,
			{
				disableMonsterHuntReward: true,
				mapProgression: true,
				goldJackpotPercent: BIOSHA_GOLD_JACKPOT,
				xpMultiplier
			}
		);

		// The queue already sends the attacks one by one. The lock also covers a second server process.
		const [locked] = await tx.$queryRaw<{ hp: number; endAt: Date }[]>`
			SELECT hp, "endAt" FROM biosha_event WHERE id = ${event.id} FOR UPDATE`;
		const now = new Date();
		if (bioshaStatus(locked, now) === 'defeated') throw new ExpectedError('biosha.defeated', { statusCode: 409 });
		if (bioshaStatus(locked, now) === 'escaped') throw new ExpectedError('biosha.notActive', { statusCode: 409 });

		const boss = fight.fighters.find(fighter => fighter.name === bossList[Boss.BIOSHA].name);
		const damage = Math.min(Math.max(0, event.hp - (fight.bioshaHpLeft ?? event.hp)), locked.hp);
		const hp = locked.hp - damage;
		const defeated = hp === 0;
		await tx.bioshaEvent.update({
			where: { id: event.id },
			data: { hp, ...(defeated ? { defeatedAt: now, finisherId: userId } : {}) }
		});
		const eggRank = rollBioshaEgg(record?.eggs ?? 0);
		if (eggRank) await addItemToInventory(userId, CLAN_EGG_ITEM_IDS[eggRank], 1, tx);
		const eggs = eggRank ? 1 : 0;
		const saved = await tx.bioshaFighter.upsert({
			where: fighterKey,
			create: {
				eventId: event.id,
				userId,
				damage,
				attacks: 1,
				bestAttack: damage,
				eggs,
				attackedAt: now,
				damageAt: now
			},
			update: {
				damage: { increment: damage },
				attacks: { increment: 1 },
				eggs: { increment: eggs },
				attackedAt: now,
				bestAttack: Math.max(record?.bestAttack ?? 0, damage),
				...(damage ? { damageAt: now } : {})
			}
		});
		if (defeated) await closeBioshaEvent(tx, event.id, now);

		return {
			fighters: fight.fighters,
			history: boss ? addBioshaTaunts(fight.steps, boss.id, bioshaFinalPhase(event)) : fight.steps,
			goldEarned: reward.goldEarned,
			xpEarned: reward.xpEarned,
			levelUp: reward.levelUp,
			totalHpLost: 0,
			hpLost: [],
			itemsUsed: fight.attackers.map(({ dinozId: id, itemsUsed }) => ({ id, itemsUsed })),
			result: defeated,
			place: PlaceEnum.FORCEBRUT,
			biosha: {
				damage,
				totalDamage: saved.damage,
				position: await bioshaPosition(tx, event.id, userId),
				defeated,
				eggRank,
				eggs: saved.eggs
			}
		};
	});
}
