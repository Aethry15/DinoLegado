import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import {
	dialogFightAllowsGroup,
	processDialogFightUnlocked
} from '../../src/Fight/Service/processDialogFight.service.js';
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

const log = { info: () => undefined, warn: () => undefined, error: () => undefined };

async function fightAtGate(withFollowerElsewhere = false) {
	const user = await createTestUser({ withTutorial: false });
	const stats = { level: 60, life: 300, maxLife: 300, canRename: false };
	const leader = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.PORTES_DE_CAUSHEMESH, ...stats });
	const follower = await createTestDinoz({
		userId: user.id,
		placeId: withFollowerElsewhere ? PlaceEnum.DINOVILLE : PlaceEnum.PORTES_DE_CAUSHEMESH,
		...stats
	});
	await prisma.dinoz.update({ where: { id: follower.id }, data: { leader: { connect: { id: leader.id } } } });
	await prisma.userScenario.create({ data: { userId: user.id, scenarioKey: 'caush', progression: 6 } });

	const req = {
		body: { dinozId: leader.id, dialogId: 'caush_prowler_fight', phaseId: 'fight' },
		user: { id: user.id, name: user.name },
		log,
		id: 'test'
	} as unknown as FastifyRequest<{ Body: { dinozId: number; dialogId: string; phaseId: string } }>;
	const reply = { send: (body: unknown) => body } as unknown as FastifyReply;
	const result = (await processDialogFightUnlocked(req as never, reply)) as unknown as {
		fighters: { id: number; attacker: boolean; type: string }[];
	};
	const dinozIds = result.fighters.filter(f => f.attacker && f.type === 'dinoz').map(f => f.id);
	return { leader, follower, dinozIds };
}

describe('combates de conversación en grupo', () => {
	it('el Merodeador de las puertas de Caushemesh se pelea con el grupo del Dino', async () => {
		const { leader, follower, dinozIds } = await fightAtGate();
		expect(dinozIds.sort()).toEqual([leader.id, follower.id].sort());
	});

	it('un acompañante que está en otro lugar no entra al combate', async () => {
		const { leader, dinozIds } = await fightAtGate(true);
		expect(dinozIds).toEqual([leader.id]);
	});

	it('los combates guionizados de Caushemesh siguen siendo de un solo Dino', () => {
		expect(dialogFightAllowsGroup('caush_prowler_fight', 'fight')).toBe(true);
		expect(dialogFightAllowsGroup('caush_sofia', 'fight')).toBe(false);
		expect(dialogFightAllowsGroup('caush_agathe_found', 'fight')).toBe(false);
		expect(dialogFightAllowsGroup('caush_fallen_master', 'fight')).toBe(false);
	});
});
