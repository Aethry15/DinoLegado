import { beforeEach, it, expect } from 'vitest';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { leaveClanBattle, openClanBattle, joinClanBattle } from '../../src/Clan/Service/clanBattle.service.js';

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: '1' } });
});

import { getDinozFiche } from '../../src/Dinoz/Service/getDinozFiche.service.js';
import { getDinozFightDataRequest } from '../../src/Dinoz/Controller/getDinozFight.controller.js';
import { moveDinozUnlocked } from '../../src/Dinoz/Service/moveDinoz.service.js';
import { startResting } from '../../src/Dinoz/Service/restDinoz.service.js';
import { equipItem } from '../../src/Inventory/Service/equipItem.service.js';
import { useItemUnlocked } from '../../src/Inventory/Service/useItem.service.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { assertFreeForWorld } from '../../src/Clan/Service/championshipOccupation.js';

async function setup(mode = 'before') {
	const a = await createTestUser(),
		b = await createTestUser(),
		u = await createTestUser();
	const left = await prisma.clan.create({ data: { name: 'Alpha', leaderId: a.id, langs: [] } });
	const right = await prisma.clan.create({ data: { name: 'Bravo', leaderId: b.id, langs: [] } });
	const startAt = new Date(Date.now() - 5000);
	const battle = await openClanBattle(prisma, left.id, right.id, startAt);
	const userId = u.id,
		clanId = left.id;
	await prisma.user.update({ where: { id: userId }, data: { clanId } });
	await prisma.clanMember.create({
		data: { clanId, userId, dateJoin: new Date(+startAt - 1000) }
	});
	const d = await createTestDinoz({ userId, placeId: battle.placeId });
	const champ = await prisma.clanChampionship.create({
		data: { startAt, registrationAt: startAt, registrationEndAt: startAt, phase: 'groups' }
	});
	const championshipId = champ.id;
	if (mode !== 'outside')
		await prisma.clanChampionshipMatch.create({ data: { championshipId, battleId: battle.id, slot: 1, round: 1 } });
	const req = (battleId: number) =>
		({ params: { battleId }, user: { id: userId }, body: { dinozId: d.id } }) as unknown as Parameters<
			typeof joinClanBattle
		>[0];
	let view: any;
	const reply = {
		header: () => undefined,
		send: (v: unknown) => {
			view = v;
		}
	} as unknown as Parameters<typeof joinClanBattle>[1];

	await joinClanBattle(req(battle.id), reply);
	await prisma.dinoz.update({ where: { id: d.id }, data: { life: 20, maxLife: 150 } });
	const info = async () =>
		prisma.dinoz.findUniqueOrThrow({
			where: { id: d.id },
			select: { life: true, placeId: true, state: true, fight: true, items: true }
		});
	const use = (itemId: number) =>
		useItemUnlocked({ user: { id: userId }, params: { dinozId: String(d.id), itemId: String(itemId) } } as any, reply);
	const fiche = async () => {
		await getDinozFiche({ user: { id: userId }, params: { id: String(d.id) } } as any, reply);
		return view;
	};
	return { d, userId, battle, req, reply, info, use, fiche };
}
it('blocks healing, non-healing items and both equipment operations without consuming anything', async () => {
	const { d, userId, info, use, battle, req, reply } = await setup();
	const ids = [Item.MEAT_PIE, Item.HOT_BREAD, Item.POTION_IRMA, Item.BOX_LEGENDARY, Item.CLOUD_BURGER];
	await prisma.userItems.createMany({ data: ids.map(itemId => ({ userId, itemId, quantity: 1 })) });
	const before = await info();
	for (const id of ids) await expect(use(id)).rejects.toThrow('clanBattle.occupied');
	for (const equip of [true, false])
		await expect(
			equipItem({
				user: { id: userId },
				params: { dinozId: String(d.id) },
				body: { itemId: Item.CLOUD_BURGER, equip }
			} as any)
		).rejects.toThrow('clanBattle.occupied');
	await expect(startResting({ user: { id: userId }, params: { id: String(d.id) } } as any, reply)).rejects.toThrow(
		'clanBattle.occupied'
	);
	expect(await info()).toEqual(before);
	expect(await prisma.userItems.count({ where: { userId, itemId: { in: ids }, quantity: 1 } })).toBe(ids.length);
	await leaveClanBattle(req(battle.id), reply);
	await use(Item.MEAT_PIE);
	expect((await info()).life).toBe(50);
});
it('blocks external combat and travel for the participant and the team that would take it along', async () => {
	const { d, userId, battle, reply, info } = await setup();
	const leader = await createTestDinoz({ userId, placeId: battle.placeId });
	await getDinozFightDataRequest(leader.id, userId);
	await prisma.dinoz.update({ where: { id: d.id }, data: { leaderId: leader.id } });
	const before = await info();
	for (const id of [d.id, leader.id]) {
		await expect(getDinozFightDataRequest(id, userId)).rejects.toThrow('clanBattle.occupied');
		await expect(
			moveDinozUnlocked({ user: { id: userId }, body: { dinozId: id, placeId: 1 } } as any, reply)
		).rejects.toThrow('clanBattle.occupied');
	}
	expect(await info()).toEqual(before);
});
it('returns only the occupied notice while active and clears it on withdrawal', async () => {
	const { battle, req, reply, fiche } = await setup();
	expect(await fiche()).toMatchObject({ championshipOccupied: true, actions: [] });
	await leaveClanBattle(req(battle.id), reply);
	expect((await fiche()).championshipOccupied).not.toBe(true);
});
it.each(['dead', 'finished', 'expired', 'outside'])('does not lock %s', async mode => {
	const { d, battle } = await setup(mode);
	if (mode === 'dead')
		await prisma.clanBattleDinoz.updateMany({ where: { battleId: battle.id }, data: { state: 'dead' } });
	if (mode === 'finished')
		await prisma.clanBattle.update({ where: { id: battle.id }, data: { finishedAt: new Date() } });
	if (mode === 'expired')
		await prisma.clanBattle.update({ where: { id: battle.id }, data: { endAt: new Date(Date.now() - 1) } });
	await assertFreeForWorld({ id: d.id });
});
