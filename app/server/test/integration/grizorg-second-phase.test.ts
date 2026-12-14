import { GRIZORG_FIRST_WIN_TAG } from '@dinorpg/core/models/dialogs/data/nimba2.dialog.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import { selectDialogLink, startDialog } from '../../src/Dialog/Service/dialog.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const DIALOG = 'nimba2_grizorg_final';

beforeAll(() => {
	loadDialogs();
});

beforeEach(async () => {
	await cleanDatabase();
});

async function playerAtGrizorg() {
	const user = await createTestUser({ withTutorial: false });
	const dinoz = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON });
	await prisma.userScenario.create({ data: { userId: user.id, scenarioKey: 'nimba2', progression: 48 } });
	return { user, dinoz };
}

const linkIds = (response: { links: { id: string }[] }) => response.links.map(link => link.id);

describe('Grizorg (nimba2 paso 48): la segunda fase no obliga a repetir la primera', () => {
	it('sin haber ganado la primera fase, la conversación empieza por el primer combate', async () => {
		const { user, dinoz } = await playerAtGrizorg();
		const begin = await startDialog({ userId: user.id, dinozId: dinoz.id, dialogId: DIALOG });
		expect(linkIds(begin)).toEqual(['mandra']);
	});

	it('tras ganar la primera fase y caer en la segunda, vuelve directo a Mandrágora y al segundo combate', async () => {
		const { user, dinoz } = await playerAtGrizorg();
		// Lo que deja processDialogFight al ganar el primer combate (efecto de fight_win).
		await prisma.userTag.create({ data: { userId: user.id, tag: GRIZORG_FIRST_WIN_TAG } });

		const begin = await startDialog({ userId: user.id, dinozId: dinoz.id, dialogId: DIALOG });
		expect(linkIds(begin)).toEqual(['duel2']);

		const duel2 = await selectDialogLink({
			userId: user.id,
			dinozId: dinoz.id,
			dialogId: DIALOG,
			phaseId: 'begin',
			linkId: 'duel2'
		});
		expect(duel2.phaseId).toBe('duel2');
		expect(linkIds(duel2)).toEqual(['combat']);

		const combat = await selectDialogLink({
			userId: user.id,
			dinozId: dinoz.id,
			dialogId: DIALOG,
			phaseId: 'duel2',
			linkId: 'combat'
		});
		expect(combat.phaseId).toBe('combat');
		expect(combat.actions.startFight).toBeDefined();
	});
});
