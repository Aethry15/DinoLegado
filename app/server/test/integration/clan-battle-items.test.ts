import { ItemType } from '@dinorpg/core/models/enums/ItemType.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { beforeEach, expect, it } from 'vitest';

import { moveClanBattle, openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

type Placed = { life: number; items?: Item[]; skills?: Skill[] };

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: '1' } });
});

async function call(handler: unknown, userId: string, extra: object) {
	const reply = { header: () => reply, send: () => undefined };
	await (handler as (req: unknown, reply: unknown) => Promise<unknown>)({ user: { id: userId }, ...extra }, reply);
}

async function scene() {
	const [ana, rival] = [await createTestUser(), await createTestUser()];
	const left = await prisma.clan.create({ data: { name: 'Alpha', leaderId: ana.id, langs: [] } });
	const right = await prisma.clan.create({ data: { name: 'Bravo', leaderId: rival.id, langs: [] } });
	const battle = await openClanBattle(prisma, left.id, right.id, new Date(Date.now() - 5000));
	await prisma.clanBattle.update({ where: { id: battle.id }, data: { obstacles: [] } });
	for (const [user, clan] of [
		[ana, left],
		[rival, right]
	] as const) {
		await prisma.user.update({ where: { id: user.id }, data: { clanId: clan.id } });
	}
	const place = async (side: 'left' | 'right', y: number, { life, items = [], skills = [] }: Placed) => {
		const { id: dinozId } = await createTestDinoz({
			userId: side === 'left' ? ana.id : rival.id,
			placeId: battle.placeId,
			level: 40,
			life,
			maxLife: 300
		});
		await prisma.dinozItems.createMany({ data: items.map(itemId => ({ dinozId, itemId })) });
		await prisma.dinozSkills.createMany({ data: skills.map(skillId => ({ dinozId, skillId })) });
		await prisma.clanBattleDinoz.create({
			data: { battleId: battle.id, dinozId, side, x: side === 'left' ? 9 : 10, y, moves: 5, movesSince: new Date() }
		});
		return dinozId;
	};
	const attack = async (dinozId: number, y: number) => {
		await call(moveClanBattle, ana.id, { params: { battleId: battle.id }, body: { dinozId, x: 10, y } });
		const { archiveId } = await prisma.clanBattleFight.findFirstOrThrow({
			where: { battleId: battle.id },
			orderBy: { id: 'desc' }
		});
		const { steps } = await prisma.fightArchive.findUniqueOrThrow({ where: { id: archiveId } });
		return JSON.parse(steps as string) as FightStep[];
	};
	const after = async (id: number) => {
		const { life, items } = await prisma.dinoz.findUniqueOrThrow({ where: { id }, include: { items: true } });
		const { state } = await prisma.clanBattleDinoz.findFirstOrThrow({ where: { battleId: battle.id, dinozId: id } });
		return { life, state, items: items.map(({ itemId }) => itemId as Item).sort((a, b) => a - b) };
	};
	return { place, attack, after };
}

const shown = (steps: FightStep[], dinozId: number) =>
	steps.flatMap(step => (step.action === 'itemUse' && step.fighter.id === dinozId ? [step.itemId as Item] : []));

it('takes from each Dinoz the consumables its fight used, and nothing else', async () => {
	const { place, attack, after } = await scene();
	const equipped = [
		Item.FIGHT_RATION,
		Item.SURVIVING_RATION,
		Item.FUCA_PILL,
		Item.MONOCHROMATIC,
		Item.EMBER,
		Item.DANGER_DETECTOR,
		Item.CURSE_LOCKER,
		Item.ANTICHROMATIC
	];
	let spent = 0;
	for (const y of [2, 4, 6, 8]) {
		const mine = await place('left', y, { life: 90, items: equipped, skills: [Skill.BOULE_DE_FEU] });
		const theirs = await place('right', y, { life: 90, items: equipped, skills: [Skill.BRASERO] });
		const steps = await attack(mine, y);
		for (const id of [mine, theirs]) {
			const left = [...equipped];
			for (const item of shown(steps, id)) {
				if (itemList[item].itemType !== ItemType.CLASSIC) continue;
				left.splice(left.indexOf(item), 1);
				spent++;
			}
			expect((await after(id)).items).toEqual(left.sort((a, b) => a - b));
		}
	}
	expect(spent).toBeGreaterThan(0);
}, 60000);

it('discharges the scale of a Dinoz that falls, and takes both Dinoz off the board', async () => {
	const { place, attack, after } = await scene();
	const mine = await place('left', 4, { life: 300, skills: [Skill.BOULE_DE_FEU] });
	const theirs = await place('right', 4, { life: 1, items: [Item.SCALE] });
	const steps = await attack(mine, 4);

	expect(shown(steps, theirs)).toEqual([Item.SCALE]);
	expect(await after(theirs)).toEqual({ life: 0, state: 'dead', items: [Item.SCALE_DISCHARGED] });
	expect(await after(mine)).toEqual({ life: 0, state: 'dead', items: [] });
}, 60000);
