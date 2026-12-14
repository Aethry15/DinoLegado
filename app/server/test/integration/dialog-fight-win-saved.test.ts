import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import { resumeDialogPhase, selectDialogLink, startDialog } from '../../src/Dialog/Service/dialog.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeAll(() => {
	loadDialogs();
});

beforeEach(async () => {
	await cleanDatabase();
});

/** Estado que deja processDialogFight al ganar: el efecto de fight_win ya está aplicado. */
const CASES = [
	{ dialogId: 'nimba2_fuego_meet', place: PlaceEnum.DINOVILLE, scenario: 'nimba2', after: 8 },
	{
		dialogId: 'nimba2_fuego_caught',
		place: PlaceEnum.GORGES_PROFONDES,
		scenario: 'nimba2',
		after: 21,
		collection: 'dicarb'
	},
	{ dialogId: 'nimba2_morg_summit', place: PlaceEnum.CHEMIN_VERS_PALAIS, scenario: 'nimba2', after: 47 },
	{ dialogId: 'caush_king_recharge', place: PlaceEnum.CITADELLE_DU_ROI, scenario: 'caush', after: 11 },
	{ dialogId: 'caush_agathe_found', place: PlaceEnum.CPUITS, scenario: 'caush', after: 19 },
	{ dialogId: 'caush_belius', place: PlaceEnum.CEXTRA, scenario: 'caush', after: 41 }
] as const;

describe('tras ganar un combate de conversación, el avance ya está guardado', () => {
	it.each(CASES)('$dialogId: no vuelve a empezar el combate y la conversación se puede terminar', async testCase => {
		const user = await createTestUser({ withTutorial: false });
		const dinoz = await createTestDinoz({ userId: user.id, placeId: testCase.place });
		await prisma.userScenario.create({
			data: { userId: user.id, scenarioKey: testCase.scenario, progression: testCase.after }
		});
		if ('collection' in testCase) {
			await prisma.userRewards.create({ data: { userId: user.id, rewardId: await rewardId(testCase.collection) } });
		}
		const ids = { userId: user.id, dinozId: dinoz.id, dialogId: testCase.dialogId };

		// La conversación ya no vuelve a empezar por el combate...
		await expect(startDialog(ids)).rejects.toMatchObject({ code: 'dialogNotAvailable' });

		// ...pero el resto se puede seguir desde la victoria hasta el final, sin otro combate.
		let phase = await resumeDialogPhase({ ...ids, phaseId: 'fight_win' });
		for (let step = 0; step < 10 && phase.links.length > 0; step++) {
			expect(phase.actions.startFight).toBeUndefined();
			phase = await selectDialogLink({ ...ids, phaseId: phase.phaseId, linkId: phase.links[0].id });
		}
		expect(phase.links).toEqual([]);
		expect(phase.actions.startFight).toBeUndefined();
		const saved = await prisma.userScenario.findUnique({
			where: { scenarioKey_userId: { scenarioKey: testCase.scenario, userId: user.id } }
		});
		expect(saved?.progression).toBe(testCase.after);
	});
});

async function rewardId(key: string): Promise<number> {
	const { rewardIdByKey } = await import('@dinorpg/core/models/rewards/rewardsKeyMap.js');
	const id = rewardIdByKey[key as keyof typeof rewardIdByKey];
	if (id == null) throw new Error(`Unknown reward ${key}`);
	return id;
}
