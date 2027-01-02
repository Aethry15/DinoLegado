import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { NpcMissionList } from '@dinorpg/core/models/missions/npcMissionRewards.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import type { Dinoz, DinozConcentrationState } from '../../../../prisma/index.js';
import { isBioshaActive } from '../../Biosha/Service/bioshaEvent.service.js';
import { dinozInChampionshipBattle, isInChampionshipBattle } from '../../Clan/Service/clanBattle.service.js';
import { clanWarDinozActions } from '../../Clan/Service/clanWar.service.js';
import { buildDialogAccountContext, buildDialogDinozContext } from '../../Dialog/Controller/dialog.context.js';
import {
	type AvailableDialogSummary,
	dialogListingBase,
	hasDialogsAt,
	listAvailableDialogs,
	listContextDialogs
} from '../../Dialog/Service/dialog.service.js';
import { readMonislFinalMapId } from '../../Dialog/Service/monislDialogReads.service.js';
import {
	assertMtDungeonEntry,
	findMtDungeonAtPlace,
	getMtDungeonArchive,
	mtDungeonEntryReads,
	mtDungeonsAtPlace
} from '../../Dungeon/Service/mtDungeonRuntime.service.js';
import { npcMissionChestsAt } from '../../Mission/Service/npcMissionRewards.service.js';
import { prisma } from '../../prisma.js';
import { readMonislScenarioState } from '../../Scenario/Service/monislScenarioState.service.js';
import { readWand } from '../../WandDuel/Service/wandDuelEvent.service.js';
import { getDinozGroupsFightDataRequest } from '../Controller/getDinozFight.controller.js';

/** What getAvailableActions has to read from the database, apart from the Dinoz and account it is given. */
export interface DinozActionReads {
	isInDungeon(leaderId: number): Promise<boolean>;
	concentration(dinozId: number): Promise<{ state: DinozConcentrationState; scopeKey: string } | null>;
	defendedControl(dinozId: number): Promise<{ userId: string } | null>;
	isBioshaActive(): Promise<boolean>;
	npcMissionChests(placeId: PlaceEnum): Promise<NpcMissionList[]>;
	isInChampionshipBattle(dinozId: number): Promise<boolean>;
	/** What a Dinoz can do about the castles of the clan war where it stands. */
	castles: ReturnType<typeof clanWarDinozActions>;
	dialogs(dinozId: number): Promise<AvailableDialogSummary[]>;
	devourerControl(placeId: number): Promise<{ userId: string } | null>;
	devourerAttacksLeft(): Promise<number>;
	/** Throws MtDungeonEntryError when this leader cannot enter a dungeon where it stands. */
	assertDungeonEntry(leader: Pick<Dinoz, 'id' | 'placeId'>): Promise<void>;
}

/** Each read on its own: for the page of a single Dinoz. */
export function singleDinozReads(userId: string): DinozActionReads {
	return {
		isInDungeon: async leaderId =>
			(await prisma.mtDungeonRun.findFirst({
				where: { userId, leaderDinozId: leaderId },
				select: { leaderDinozId: true }
			})) !== null,
		concentration: async dinozId =>
			(
				await prisma.dinozConcentration.findUnique({
					where: { dinozId },
					select: { session: { select: { state: true, scopeKey: true } } }
				})
			)?.session ?? null,
		defendedControl: dinozId =>
			prisma.devourerControl.findFirst({ where: { dinozs: { some: { id: dinozId } } }, select: { userId: true } }),
		isBioshaActive: () => isBioshaActive(),
		npcMissionChests: placeId => npcMissionChestsAt(prisma, userId, placeId),
		isInChampionshipBattle: dinozId => isInChampionshipBattle(dinozId),
		castles: clanWarDinozActions(
			userId,
			async dinozId =>
				(await prisma.clanWarGuard.findUnique({ where: { dinozId }, select: { dinozId: true } })) !== null
		),
		dialogs: dinozId => listAvailableDialogs({ userId, dinozId }),
		devourerControl: placeId => prisma.devourerControl.findUnique({ where: { placeId }, select: { userId: true } }),
		devourerAttacksLeft: () => readDevourerAttacksLeft(userId),
		assertDungeonEntry: leader => assertDungeonEntry(userId, leader)
	};
}

type AccountDinoz = Pick<Dinoz, 'id' | 'placeId' | 'leaderId' | 'state' | 'life' | 'canRename'> &
	Omit<Parameters<typeof buildDialogDinozContext>[0], 'userId'> & {
		missions: Parameters<typeof buildDialogDinozContext>[1];
	};

/**
 * The same reads for every Dinoz of the account: what is known to be needed is read for all of them in one
 * query, and the rest once, when the first Dinoz asks for it. It lives only as long as the request that
 * creates it and must never be kept: the next request has to see what changed.
 */
export async function accountDinozReads(
	userId: string,
	dinozList: readonly AccountDinoz[],
	championshipOccupied: ReadonlySet<number>
): Promise<DinozActionReads> {
	const dinozIds = dinozList.map(dinoz => dinoz.id);
	const dinozById = new Map(dinozList.map(dinoz => [dinoz.id, dinoz]));
	const runs = await prisma.mtDungeonRun.findMany({ where: { userId }, select: { leaderDinozId: true } });
	const leadersInDungeon = new Set(runs.map(run => run.leaderDinozId));
	const concentrations = await prisma.dinozConcentration.findMany({
		where: { dinozId: { in: dinozIds } },
		select: { dinozId: true, session: { select: { state: true, scopeKey: true } } }
	});
	const sessionByDinoz = new Map(concentrations.map(({ dinozId, session }) => [dinozId, session]));
	const controls = await prisma.devourerControl.findMany({
		where: { dinozs: { some: { id: { in: dinozIds } } } },
		select: { userId: true, dinozs: { select: { id: true } } }
	});
	const controlByDefender = new Map(controls.flatMap(control => control.dinozs.map(({ id }) => [id, control])));

	const engaged = once(() => dinozInChampionshipBattle(dinozIds));
	const castleGuards = once(async () => {
		const guards = await prisma.clanWarGuard.findMany({
			where: { dinozId: { in: dinozIds } },
			select: { dinozId: true }
		});
		return new Set(guards.map(guard => guard.dinozId));
	});
	const dialogAccount = once(() => buildDialogAccountContext(prisma, { userId, dialog: dialogListingBase() }));
	const wandDuel = once(() => readWand(prisma, userId, new Date()));
	const monislScenario = once(() => readMonislScenarioState(prisma, userId));
	const monislFinalMapId = once((dungeonId: string) =>
		readMonislFinalMapId(prisma, { user: { id: userId } }, dungeonId)
	);
	const entryReads = accountDungeonEntryReads(userId, dinozList, championshipOccupied);

	return {
		isInDungeon: async leaderId => leadersInDungeon.has(leaderId),
		concentration: async dinozId => sessionByDinoz.get(dinozId) ?? null,
		defendedControl: async dinozId => controlByDefender.get(dinozId) ?? null,
		isBioshaActive: once(() => isBioshaActive()),
		npcMissionChests: once((placeId: PlaceEnum) => npcMissionChestsAt(prisma, userId, placeId)),
		isInChampionshipBattle: async dinozId => (await engaged()).has(dinozId),
		castles: clanWarDinozActions(userId, async dinozId => (await castleGuards()).has(dinozId)),
		dialogs: async dinozId => {
			const dinoz = dinozById.get(dinozId);
			if (!dinoz) throw new ExpectedError('dinozNotFound', { params: { dinozId } });
			if (!hasDialogsAt(dinoz.placeId)) return [];
			const context = {
				...(await dialogAccount()),
				dinoz: buildDialogDinozContext({ ...dinoz, userId }, dinoz.missions),
				monisl: {
					isDinozFree: dinoz.state === null && !sessionByDinoz.has(dinozId),
					isDinozNamed: !dinoz.canRename,
					scenario: monislScenario,
					finalMapId: monislFinalMapId
				},
				wandDuel
			};
			return listContextDialogs(context, prisma, check => prisma.$transaction(check));
		},
		devourerControl: once((placeId: number) =>
			prisma.devourerControl.findUnique({ where: { placeId }, select: { userId: true } })
		),
		devourerAttacksLeft: once(() => readDevourerAttacksLeft(userId)),
		assertDungeonEntry: leader => assertDungeonEntry(userId, leader, entryReads)
	};
}

async function assertDungeonEntry(
	userId: string,
	leader: Pick<Dinoz, 'id' | 'placeId'>,
	entryReads = mtDungeonEntryReads
): Promise<void> {
	const archive = getMtDungeonArchive();
	const dungeonId = findMtDungeonAtPlace(archive, leader.placeId);
	await assertMtDungeonEntry(archive, { userId, leaderDinozId: leader.id }, `${dungeonId}_0`, entryReads);
}

/** The groups standing at a dungeon are loaded together; what depends on the account, once. */
function accountDungeonEntryReads(
	userId: string,
	dinozList: readonly AccountDinoz[],
	championshipOccupied: ReadonlySet<number>
): typeof mtDungeonEntryReads {
	const leadersAtEntrance = dinozList
		.filter(dinoz => dinoz.leaderId === null && dinoz.life > 0 && dinoz.state === null)
		.filter(dinoz => mtDungeonsAtPlace(getMtDungeonArchive(), dinoz.placeId).length > 0)
		.map(dinoz => dinoz.id);
	const groups = once(() => getDinozGroupsFightDataRequest(leadersAtEntrance, userId));
	const uncertainRelease = once((dungeonId: string) => mtDungeonEntryReads.hasUncertainRelease(userId, dungeonId));
	return {
		group: async ({ leaderDinozId }) => {
			const account = await groups();
			if (!account) return null;
			const members = account.dinoz.filter(member => member.id === leaderDinozId || member.leaderId === leaderDinozId);
			if (members.some(member => championshipOccupied.has(member.id))) {
				throw new ExpectedError('clanBattle.occupied', { statusCode: 409 });
			}
			return { ...account, dinoz: members };
		},
		hasUncertainRelease: (_userId, dungeonId) => uncertainRelease(dungeonId),
		hasCompletedMbegin: once(() => mtDungeonEntryReads.hasCompletedMbegin(userId)),
		hasCompletedQuetzaco: once(() => mtDungeonEntryReads.hasCompletedQuetzaco(userId))
	};
}

async function readDevourerAttacksLeft(userId: string): Promise<number> {
	const user = await prisma.user.findUnique({ where: { id: userId }, select: { devourerAttacksLeft: true } });
	return user?.devourerAttacksLeft ?? 0;
}

/** Makes each read the first time it is asked for, and gives that answer to whoever asks again. */
function once<Key extends string | number | void, Answer>(read: (key: Key) => Promise<Answer>) {
	const answers = new Map<Key, Promise<Answer>>();
	return (key: Key): Promise<Answer> => {
		let answer = answers.get(key);
		if (!answer) {
			answer = read(key);
			answers.set(key, answer);
		}
		return answer;
	};
}
