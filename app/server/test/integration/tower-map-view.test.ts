import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeEach, describe, expect, it } from 'vitest';

import { getCompletedClanActionKeys } from '../../src/Clan/Service/completedClanActionKeys.service.js';
import { getDinozFicheRequest } from '../../src/Dinoz/Controller/getDinozFiche.controller.js';
import { prisma } from '../../src/prisma.js';
import { toDinozFiche } from '../../src/utils/dinoz/dinozFiche.mapper.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(async () => {
	await cleanDatabase();
});

describe('mapa del volcán con la Torre de Karinbao', () => {
	it('muestra la torre solo cuando el clan del jugador terminó la construcción', async () => {
		const alice = await createTestUser({ withTutorial: false });
		const atTower = await createTestDinoz({
			userId: alice.id,
			placeId: PlaceEnum.GO_TO_KARINBAO_TOWER,
			canRename: false
		});
		const elsewhere = await createTestDinoz({ userId: alice.id, placeId: PlaceEnum.DINOVILLE, canRename: false });
		const clan = await prisma.clan.create({ data: { name: 'TowerBuilders', leaderId: alice.id, langs: [] } });
		await prisma.clanMember.create({ data: { userId: alice.id, clanId: clan.id } });
		await prisma.user.update({ where: { id: alice.id }, data: { clanId: clan.id } });

		async function view(dinozId: number) {
			const player = await getDinozFicheRequest(dinozId, alice.id);
			if (!player) throw new Error('Missing test player');
			const completedKeys = await getCompletedClanActionKeys(prisma, alice.id);
			return toDinozFiche(player, dinozId, null, null, completedKeys);
		}

		await prisma.clanActionProgress.create({ data: { clanId: clan.id, actionKey: 'tour', progress: 499 } });
		expect((await view(atTower.id)).mapImage).toBeUndefined();

		await prisma.clanActionProgress.update({
			where: { clanId_actionKey: { clanId: clan.id, actionKey: 'tour' } },
			data: { progress: 500, completedAt: new Date() }
		});
		expect((await view(atTower.id)).mapImage).toBe('zone_tchaud2');
		expect((await view(elsewhere.id)).mapImage).toBeUndefined();
	});
});
