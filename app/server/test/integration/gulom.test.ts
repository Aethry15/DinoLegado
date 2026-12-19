import { DinozStatusId as S } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import gameConfig from '../../src/config/game.config.js';
import { loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import { selectDialogLink, startDialog } from '../../src/Dialog/Service/dialog.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const configuredFeatures = gameConfig.world.activeFeatures;
beforeAll(() => {
	expect(configuredFeatures).not.toContain('gulom');
	gameConfig.world.activeFeatures = [...configuredFeatures, 'gulom'];
	loadDialogs();
});

afterAll(() => {
	gameConfig.world.activeFeatures = configuredFeatures;
});

beforeEach(async () => {
	await cleanDatabase();
});

it('requires the key and one elixir, transports only the group, then awards the orb once after lumi', async () => {
	const { id: userId } = await createTestUser({ withTutorial: false });
	const opts = { userId, placeId: PlaceEnum.CHUTES_MUTANTES };
	const { id: dinozId } = await createTestDinoz(opts);
	const follower = await createTestDinoz(opts);
	const solo = await createTestDinoz(opts);
	await prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: dinozId } });
	const travel = { userId, dinozId, dialogId: 'gulom_chutes', phaseId: 'dreadful', linkId: 'travel' };
	const itemId = Item.ELIXIR_OF_LIFE;
	await prisma.userItems.create({ data: { userId, itemId, quantity: 2 } });
	await expect(selectDialogLink(travel)).rejects.toThrow();
	await prisma.dinozStatus.create({ data: { dinozId, statusId: S.SYLVENOIRE_KEY } });
	const begin = await startDialog(travel);
	const ready = await selectDialogLink({ ...travel, phaseId: begin.phaseId, linkId: 'again' });
	expect(ready.links).toContainEqual(expect.objectContaining({ id: 'travel', confirm: true }));
	await selectDialogLink(travel);
	await expect(selectDialogLink(travel)).rejects.toThrow();
	expect((await prisma.userItems.findUniqueOrThrow({ where: { itemId_userId: { itemId, userId } } })).quantity).toBe(1);
	for (const id of [dinozId, follower.id, solo.id]) {
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id } })).placeId).toBe(
			id === solo.id ? PlaceEnum.CHUTES_MUTANTES : PlaceEnum.GOUFFRE
		);
	}
	const orb = { userId, dinozId, dialogId: 'gulom_dkchut', phaseId: 'begin', linkId: 'orb' };
	await expect(selectDialogLink(orb)).rejects.toThrow();
	await prisma.dinozMissions.create({ data: { dinozId, missionKey: 'lumi', isCompleted: true } });
	await selectDialogLink(orb);
	await expect(selectDialogLink(orb)).rejects.toThrow();
	expect(await prisma.dinozStatus.count({ where: { dinozId, statusId: S.DARK_ORB } })).toBe(1);
});

it('takes three Dinos on the last Elixir of Life with only the leader holding the key', async () => {
	const { id: userId } = await createTestUser({ withTutorial: false });
	const opts = { userId, placeId: PlaceEnum.CHUTES_MUTANTES };
	const { id: dinozId } = await createTestDinoz(opts);
	const ids = [(await createTestDinoz(opts)).id, (await createTestDinoz(opts)).id];
	await prisma.dinoz.updateMany({ where: { id: { in: ids } }, data: { leaderId: dinozId } });
	await prisma.dinozStatus.create({ data: { dinozId, statusId: S.SYLVENOIRE_KEY } });
	const args = { userId, dinozId, dialogId: 'gulom_chutes' };
	const itemId = Item.ELIXIR_OF_LIFE;
	const open = async () => selectDialogLink({ ...args, phaseId: (await startDialog(args)).phaseId, linkId: 'again' });
	expect((await open()).links.map(l => l.id)).toEqual(['noElixir']);
	await prisma.userItems.create({ data: { userId, itemId, quantity: 1 } });
	const ready = await open();
	expect(ready.links.map(l => l.id)).toEqual(['travel']);
	await selectDialogLink({ ...args, phaseId: ready.phaseId, linkId: 'travel' });
	expect(await prisma.userItems.count({ where: { userId, itemId, quantity: { gt: 0 } } })).toBe(0);
	expect(await prisma.dinoz.count({ where: { userId, placeId: PlaceEnum.GOUFFRE } })).toBe(3);
	expect(await prisma.dinoz.count({ where: { userId, leaderId: dinozId, placeId: PlaceEnum.GOUFFRE } })).toBe(2);
});

it('blocks an already opened passage without spending the elixir when Gulom is paused', async () => {
	const { id: userId } = await createTestUser({ withTutorial: false });
	const { id: dinozId } = await createTestDinoz({ userId, placeId: PlaceEnum.CHUTES_MUTANTES });
	const itemId = Item.ELIXIR_OF_LIFE;
	await prisma.userItems.create({ data: { userId, itemId, quantity: 1 } });
	await prisma.dinozStatus.create({ data: { dinozId, statusId: S.SYLVENOIRE_KEY } });
	const args = { userId, dinozId, dialogId: 'gulom_chutes' };
	const ready = await selectDialogLink({ ...args, phaseId: (await startDialog(args)).phaseId, linkId: 'again' });
	const previous = gameConfig.world.activeFeatures;
	try {
		gameConfig.world.activeFeatures = previous.filter(key => key !== 'gulom');
		await expect(startDialog(args)).rejects.toThrow();
		await expect(selectDialogLink({ ...args, phaseId: ready.phaseId, linkId: 'travel' })).rejects.toThrow();
		expect((await prisma.userItems.findUniqueOrThrow({ where: { itemId_userId: { userId, itemId } } })).quantity).toBe(
			1
		);
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: dinozId } })).placeId).toBe(PlaceEnum.CHUTES_MUTANTES);
	} finally {
		gameConfig.world.activeFeatures = previous;
	}
});
