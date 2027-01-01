import { Skill } from '@dinorpg/core/models/skills/skillList.js';

import { Prisma } from '../../../../prisma/index.js';
import { activeChampionshipSlot } from '../../Clan/Service/championshipOccupation.js';
import { assertNoMtDungeonHealing } from '../../Dungeon/mtDungeonHealingGuard.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { calculateHealInfos, calculateRegeneration, ticksFromHours } from '../../utils/dinoz/restDinoz.js';

export async function startRest(tx: Prisma.TransactionClient, dinozId: number) {
	const now = new Date();
	return tx.dinoz.update({
		where: { id: dinozId },
		data: {
			state: 'resting',
			stateTimer: now
		}
	});
}

export async function stopRest(tx: Prisma.TransactionClient, dinozId: number) {
	return tx.dinoz.update({
		where: { id: dinozId },
		data: {
			state: null,
			stateTimer: null
		}
	});
}

// IMPORTANT: le type de retour
export type RestInfos = ReturnType<typeof calculateHealInfos>;

const restSelect = {
	id: true,
	userId: true,
	life: true,
	maxLife: true,
	state: true,
	stateTimer: true,
	skills: { select: { skillId: true } },
	user: { select: { priest: true } }
} satisfies Prisma.DinozSelect;

export async function applyRestIfNeeded(tx: Prisma.TransactionClient, dinozId: number): Promise<RestInfos | null> {
	const d = await tx.dinoz.findUnique({ where: { id: dinozId }, select: restSelect });

	if (!d || d.state !== 'resting' || !d.stateTimer) return null;
	if (await tx.clanBattleDinoz.findFirst({ where: { dinozId, ...activeChampionshipSlot() }, select: { id: true } }))
		return null;
	await assertNoMtDungeonHealing(d.userId, dinozId, tx);
	return settleRest(tx, { ...d, stateTimer: d.stateTimer });
}

type RestingDinoz = Prisma.DinozGetPayload<{ select: typeof restSelect }> & { stateTimer: Date };

/** The Dinoz of the list that settleRest can be applied to, with the checks of applyRestIfNeeded made at once. */
export async function findRestingDinoz(
	tx: Prisma.TransactionClient,
	userId: string,
	dinozIds: readonly number[]
): Promise<Map<number, RestingDinoz>> {
	if (dinozIds.length === 0) return new Map();
	const inBattle = await tx.clanBattleDinoz.findMany({
		where: { dinozId: { in: [...dinozIds] }, ...activeChampionshipSlot() },
		select: { dinozId: true }
	});
	const busy = new Set(inBattle.map(slot => slot.dinozId));
	const resting = await tx.dinoz.findMany({
		where: { id: { in: dinozIds.filter(id => !busy.has(id)) }, userId, state: 'resting', stateTimer: { not: null } },
		select: restSelect
	});
	if (resting.length === 0) return new Map();
	await assertNoActiveMtDungeon(
		userId,
		resting.map(d => d.id),
		tx,
		'dungeonHealingBlocked',
		403
	);
	return new Map(resting.flatMap(d => (d.stateTimer ? [[d.id, { ...d, stateTimer: d.stateTimer }] as const] : [])));
}

/** Gives a resting Dinoz the life of the hours that went by, and returns what comes next. */
export async function settleRest(tx: Prisma.TransactionClient, d: RestingDinoz): Promise<RestInfos> {
	const skillSet = new Set(d.skills.map(s => s.skillId));

	const regen = calculateRegeneration({
		hasCocon: skillSet.has(Skill.COCON),
		hasRegen: skillSet.has(Skill.REGENERESCENCE),
		hasPhoenixHeart: skillSet.has(Skill.COEUR_DU_PHOENIX),
		isPriest: !!d.user?.priest,
		hasDivineWater: skillSet.has(Skill.EAU_DIVINE),
		hasGrosDormeur: skillSet.has(Skill.GROS_DORMEUR)
	});

	// ✅ sécurité: si timer dans le futur, on le traite comme "now"
	const safeTimer = d.stateTimer.getTime() > Date.now() ? new Date() : d.stateTimer;

	let infos = calculateHealInfos({
		life: d.life,
		maxLife: d.maxLife,
		timer: safeTimer,
		regen
	});

	const ticks = ticksFromHours(infos.hours);

	// MT: pas de tick => rien à appliquer, mais infos contient déjà next correct
	if (ticks <= 0 || infos.life <= 0) return infos;

	const newLife = d.life + infos.life;

	// MT: on avance le timer de ticks heures (pas timer = now)
	const newTimer = new Date(safeTimer.getTime() + ticks * 60 * 60 * 1000);

	// It was read a moment ago, maybe with many others: if something changed it since then, that stays.
	await tx.dinoz.updateMany({
		where: { id: d.id, state: 'resting', stateTimer: d.stateTimer, life: d.life },
		data: { life: newLife, stateTimer: newTimer }
	});

	infos = calculateHealInfos({
		life: newLife,
		maxLife: d.maxLife,
		timer: newTimer,
		regen
	});

	return infos;
}
