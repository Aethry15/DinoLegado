import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum as P } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { beforeAll, beforeEach, expect, it } from 'vitest';

import { loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import { selectDialogLink, startDialog } from '../../src/Dialog/Service/dialog.service.js';
import { digWithDinoz } from '../../src/Dinoz/Service/dig.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

let userId: string, dinozId: number;
const papy = 'papy_joe',
	al = 'al_zaimeur_missions',
	prof = 'professor_eugene';
beforeAll(() => loadDialogs());
beforeEach(async () => {
	await cleanDatabase();
	userId = (await createTestUser({ withTutorial: false })).id;
	dinozId = (await createTestDinoz({ userId, canRename: false, placeId: P.PAPY_JOE })).id;
	await prisma.userScenario.create({ data: { userId, scenarioKey: 'alzaim', progression: 19 } });
});
const move = (placeId: number) => prisma.dinoz.update({ where: { id: dinozId }, data: { placeId } });
const key = () => ({ scenarioKey_userId: { scenarioKey: 'joujou', userId } });
const progress = async () => (await prisma.userScenario.findUnique({ where: key() }))?.progression ?? 0;
const tickets = async () =>
	(await prisma.userItems.findFirst({ where: { userId, itemId: Item.TICTAC_TICKET } }))?.quantity ?? 0;
const gold = async () => (await prisma.userWallet.findFirstOrThrow({ where: { userId, type: 'GOLD' } })).amount;
const wait = async (hours: number) =>
	prisma.userScenario.update({ where: key(), data: { updatedAt: new Date(Date.now() - hours * 3600000) } });
const setStep = (progression: number) =>
	prisma.userScenario.create({ data: { userId, scenarioKey: 'joujou', progression } });
const finishAl = () => prisma.dinozMissions.create({ data: { dinozId, missionKey: 'magne', isCompleted: true } });
async function talk(dialogId: string, n: number, route: string) {
	const ctx = { userId, dinozId, dialogId };
	let phase = await startDialog(ctx);
	const ids = route.split(' ').map(id => (dialogId.startsWith('joujou_') ? id : 'joujou_' + n + '_' + id));
	if (dialogId === prof) ids.unshift('talk');
	for (const linkId of ids) {
		expect(
			phase.links.map(l => l.id),
			phase.phaseId
		).toContain(linkId);
		phase = await selectDialogLink({ ...ctx, phaseId: phase.phaseId, linkId });
	}
	return phase;
}
async function nextDay(n: number, link: string) {
	const at = { userId, dinozId, dialogId: [7, 17, 20].includes(n) ? al : papy };
	const visible = async () => (await startDialog(at)).links.map(l => l.id);
	await wait(23.99);
	expect(await visible()).not.toContain('joujou_' + n + '_' + link);
	await wait(24);
	expect(await visible()).toContain('joujou_' + n + '_' + link);
}
it('requires the end of Mahamuti and magne on the starting Dino', async () => {
	const offered = async () => (await startDialog({ userId, dinozId, dialogId: papy })).links.map(l => l.id);
	expect(await offered()).not.toContain('joujou_0_jouetPerdu');
	await finishAl();
	expect(await offered()).toContain('joujou_0_jouetPerdu');
	await prisma.userScenario.updateMany({ where: { userId, scenarioKey: 'alzaim' }, data: { progression: 18 } });
	expect(await offered()).not.toContain('joujou_0_jouetPerdu');
});
it('shares all six errands, honours five waits and the retry, and pays exactly twelve tickets', async () => {
	const startGold = await gold(),
		startTickets = await tickets();
	await finishAl();
	await talk(papy, 0, 'jouetPerdu questionko');
	expect(await progress()).toBe(0);
	await talk(papy, 0, 'jouetPerdu questionok gameboy');
	dinozId = (await createTestDinoz({ userId, canRename: false, placeId: P.BAO_BOB })).id;
	await talk('bao_fan', 1, 'gameboy1');
	await talk('bao_bob', 2, 'gameboy ahbon');
	await talk('bao_fan', 3, 'gameboy2 gameboy2_2 gameboy2_3 gameboy2_4 gameboy2_5');
	await move(P.REPAIRE_DU_VENERABLE);
	await talk('joujou_4', 4, 'fanbao photo belle allons demande demande2 ramasser merci');
	await move(P.BAO_BOB);
	await talk('bao_fan', 5, 'gameboy3 gameboy3_1 gameboy3_2');
	await move(P.PAPY_JOE);
	await talk(papy, 6, 'merci tickets cadeau');
	expect(await tickets()).toBe(startTickets + 3);
	await nextDay(7, 'hochet');
	await talk(al, 7, 'hochet hochet_1 hochet_3');
	await move(P.CAMP_KORGON);
	await talk('dian_korgsey', 8, 'hochet_4 hochet_5 hochet_6 hochet_7');
	await move(P.PAPY_JOE);
	await talk(al, 9, 'hochet_9 hochet_10 hochet_11');
	expect(await tickets()).toBe(startTickets + 4);
	await nextDay(10, 'robot');
	await talk(papy, 10, 'robot anorak go');
	await move(P.DINOVILLE);
	await expect(digWithDinoz(userId, dinozId)).rejects.toThrow('cannot dig');
	expect(await progress()).toBe(11);
	await prisma.dinozStatus.create({ data: { dinozId, statusId: DinozStatusId.SHOVEL } });
	expect((await digWithDinoz(userId, dinozId)).treasureId).toBe('joujou_robot');
	expect(await progress()).toBe(12);
	expect(await prisma.dinozStatus.count({ where: { dinozId, statusId: DinozStatusId.BROKEN_SHOVEL } })).toBe(1);
	await move(P.PAPY_JOE);
	await talk(papy, 12, 'trouve youpi end');
	expect(await tickets()).toBe(startTickets + 6);
	await nextDay(13, 'walk');
	await talk(papy, 13, 'walk end');
	await move(P.CONFINS_DES_STEPPES);
	for (const offer of ['use1', 'use3']) await talk('joujou_15', 15, 'affaire troc ' + offer);
	expect(await gold()).toBe(startGold);
	await talk('joujou_15', 15, 'affaire troc use2 end');
	expect(await gold()).toBe(startGold - 1000);
	await move(P.PAPY_JOE);
	await talk(al, 16, 'hi walk joie bof end');
	expect(await tickets()).toBe(startTickets + 7);
	await nextDay(17, 'pink');
	await talk(al, 17, 'pink honte end');
	await move(P.AVANT_POSTE_ROCKY);
	await talk('request_office', 18, 'rose grill vu end');
	await move(P.PAPY_JOE);
	await talk(al, 19, 'ours tx suite end');
	expect(await tickets()).toBe(startTickets + 9);
	await nextDay(20, 'diplome');
	await talk(al, 20, 'diplome diplome_2');
	await move(P.UNIVERSITE);
	await talk(
		prof,
		21,
		'diplome diplome_1 diplome_3 diplome_4 diplome_5 diplome_6 diplome_9 diplome_10_suite diplome_11'
	);
	expect(await progress()).toBe(22);
	await wait(19.99);
	await talk(prof, 21, 'diplome2');
	await expect(
		selectDialogLink({
			userId,
			dinozId,
			dialogId: prof,
			phaseId: 'joujou_21_diplome_10_suite',
			linkId: 'joujou_21_diplome_18'
		})
	).rejects.toThrow();
	await wait(20);
	await talk(prof, 21, 'diplome1 diplome_10 diplome_10_suite diplome_18 success2');
	await move(P.PAPY_JOE);
	await talk(al, 23, 'diplome diplome_2 diplome_3 end');
	expect(await progress()).toBe(24);
	expect(await tickets()).toBe(startTickets + 12);
	expect((await startDialog({ userId, dinozId, dialogId: papy })).links.some(l => l.id.startsWith('joujou_'))).toBe(
		false
	);
});
it('rolls back the Walkman when the account lacks gold', async () => {
	await setStep(15);
	await move(P.CONFINS_DES_STEPPES);
	await prisma.userWallet.updateMany({ where: { userId, type: 'GOLD' }, data: { amount: 999 } });
	await talk('joujou_15', 15, 'affaire troc use2');
	await expect(
		selectDialogLink({ userId, dinozId, dialogId: 'joujou_15', phaseId: 'use2', linkId: 'end' })
	).rejects.toThrow('notEnoughGold');
	expect(await progress()).toBe(15);
	expect(await gold()).toBe(999);
});
it('two Dinos cannot claim the same delivery twice', async () => {
	const other = await createTestDinoz({ userId, canRename: false, placeId: P.PAPY_JOE });
	await setStep(6);
	const initial = await tickets();
	const results = await Promise.allSettled(
		[dinozId, other.id].map(id =>
			selectDialogLink({ userId, dinozId: id, dialogId: papy, phaseId: 'joujou_6_merci', linkId: 'joujou_6_tickets' })
		)
	);
	expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
	expect(await tickets()).toBe(initial + 3);
	expect(await progress()).toBe(7);
});

it('keeps other dig objectives ahead of Anorak and accepts an enhanced shovel', async () => {
	await setStep(11);
	await move(P.PENTES_DE_BASALTE);
	await prisma.dinozStatus.create({ data: { dinozId, statusId: DinozStatusId.SHOVEL } });
	expect((await digWithDinoz(userId, dinozId)).treasureId).toBe('basalt');
	expect(await progress()).toBe(11);
	await prisma.dinozStatus.deleteMany({ where: { dinozId, statusId: DinozStatusId.BROKEN_SHOVEL } });
	await prisma.dinozStatus.create({ data: { dinozId, statusId: DinozStatusId.ENHANCED_SHOVEL } });
	expect((await digWithDinoz(userId, dinozId)).treasureId).toBe('joujou_robot');
	expect(await progress()).toBe(12);
});
it('refuses a stale delivery after leaving Papy Joe', async () => {
	await setStep(6);
	await talk(papy, 6, 'merci');
	await move(P.DINOVILLE);
	await expect(
		selectDialogLink({ userId, dinozId, dialogId: papy, phaseId: 'joujou_6_merci', linkId: 'joujou_6_tickets' })
	).rejects.toThrow('dialogNotAvailable');
	expect(await progress()).toBe(6);
});
