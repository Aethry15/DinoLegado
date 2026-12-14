import type { DialogPhaseResponse } from '@dinorpg/core/models/dialogs/dialogResponse.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { INVOC_SCENARIO_KEY } from '@dinorpg/core/models/scenarios/data/invocScenario.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import { selectDialogLink, startDialog } from '../../src/Dialog/Service/dialog.service.js';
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

type Ids = { userId: string; dinozId: number };

/** Elige `firstLinkId` y después la única opción de cada fase, hasta el final de la conversación. */
async function walk(ids: Ids, dialogId: string, from: DialogPhaseResponse, firstLinkId: string) {
	let phase = await selectDialogLink({ ...ids, dialogId, phaseId: from.phaseId, linkId: firstLinkId });
	for (let step = 0; phase.links.length > 0; step++) {
		expect(step).toBeLessThan(20);
		expect(phase.links).toHaveLength(1);
		phase = await selectDialogLink({ ...ids, dialogId, phaseId: phase.phaseId, linkId: phase.links[0]!.id });
	}
	return phase;
}

async function invocProgression(userId: string) {
	const scenario = await prisma.userScenario.findUnique({
		where: { scenarioKey_userId: { userId, scenarioKey: INVOC_SCENARIO_KEY } }
	});
	return scenario?.progression ?? 0;
}

async function giveSkills(dinozId: number, skillIds: number[]) {
	await prisma.dinozSkills.createMany({ data: skillIds.map(skillId => ({ dinozId, skillId, state: true })) });
}

async function skillsOf(dinozId: number) {
	const dinoz = await prisma.dinoz.findUniqueOrThrow({
		where: { id: dinozId },
		select: { skills: { select: { skillId: true } }, unlockableSkills: { select: { skillId: true } } }
	});
	return {
		learned: dinoz.skills.map(skill => skill.skillId),
		unlockable: dinoz.unlockableSkills.map(skill => skill.skillId)
	};
}

async function awaken(userId: string) {
	const zenitDinoz = await createTestDinoz({ userId, placeId: PlaceEnum.FORCEBRUT });
	const ids = { userId, dinozId: zenitDinoz.id };
	const begin = await startDialog({ ...ids, dialogId: 'maitrZenit' });
	expect(begin.links.map(link => link.id)).toContain('invoc_zenit_suite');
	await walk(ids, 'maitrZenit', begin, 'invoc_zenit_suite');
	return zenitDinoz;
}

describe('Invocaciones', () => {
	it('el Maestro Zenit habla del despertar una sola vez por cuenta', async () => {
		const user = await createTestUser({ withTutorial: false });
		expect(await invocProgression(user.id)).toBe(0);
		const zenitDinoz = await awaken(user.id);
		expect(await invocProgression(user.id)).toBe(1);
		const again = await startDialog({ userId: user.id, dinozId: zenitDinoz.id, dialogId: 'maitrZenit' });
		expect(again.links.map(link => link.id)).not.toContain('invoc_zenit_suite');
	});

	it('el Profesor Eugenio enseña Invocador a un Pteroz y el Djinn queda disponible', async () => {
		const user = await createTestUser({ withTutorial: false });
		await awaken(user.id);
		const pteroz = await createTestDinoz({ userId: user.id, raceId: RaceEnum.PTEROZ, placeId: PlaceEnum.UNIVERSITE });
		await giveSkills(pteroz.id, [Skill.SOUFFLE_ARDENT, Skill.HALEINE_FETIVE]);
		const ids = { userId: user.id, dinozId: pteroz.id };
		const begin = await startDialog({ ...ids, dialogId: 'professor_eugene' });
		const talk = await selectDialogLink({
			...ids,
			dialogId: 'professor_eugene',
			phaseId: begin.phaseId,
			linkId: 'talk'
		});
		expect(talk.links.map(link => link.id)).toContain('invoc_pteroz_il');
		await walk(ids, 'professor_eugene', talk, 'invoc_pteroz_il');
		const { learned, unlockable } = await skillsOf(pteroz.id);
		expect(learned).toContain(Skill.INVOCATEUR);
		expect(unlockable).toContain(Skill.DJINN);
		// Ya lo tiene: la opción desaparece.
		const after = await startDialog({ ...ids, dialogId: 'professor_eugene' });
		const talkAfter = await selectDialogLink({
			...ids,
			dialogId: 'professor_eugene',
			phaseId: after.phaseId,
			linkId: 'talk'
		});
		expect(talkAfter.links.map(link => link.id)).not.toContain('invoc_pteroz_il');
	});

	it('sin el despertar, o con otra raza, el NPC no ofrece la invocación', async () => {
		const user = await createTestUser({ withTutorial: false });
		const pteroz = await createTestDinoz({ userId: user.id, raceId: RaceEnum.PTEROZ, placeId: PlaceEnum.UNIVERSITE });
		const begin = await startDialog({ userId: user.id, dinozId: pteroz.id, dialogId: 'professor_eugene' });
		const talk = await selectDialogLink({
			userId: user.id,
			dinozId: pteroz.id,
			dialogId: 'professor_eugene',
			phaseId: begin.phaseId,
			linkId: 'talk'
		});
		expect(talk.links.map(link => link.id)).not.toContain('invoc_pteroz_il');

		await awaken(user.id);
		const winks = await createTestDinoz({ userId: user.id, raceId: RaceEnum.WINKS, placeId: PlaceEnum.UNIVERSITE });
		const winksBegin = await startDialog({ userId: user.id, dinozId: winks.id, dialogId: 'professor_eugene' });
		const winksTalk = await selectDialogLink({
			userId: user.id,
			dinozId: winks.id,
			dialogId: 'professor_eugene',
			phaseId: winksBegin.phaseId,
			linkId: 'talk'
		});
		expect(winksTalk.links.map(link => link.id)).not.toContain('invoc_pteroz_il');
	});

	it('Isabella, en la Place du Marché, enseña Invocador a un Castivore', async () => {
		const user = await createTestUser({ withTutorial: false });
		await awaken(user.id);
		const casti = await createTestDinoz({
			userId: user.id,
			raceId: RaceEnum.CASTIVORE,
			placeId: PlaceEnum.PLACE_DU_MARCHE
		});
		const ids = { userId: user.id, dinozId: casti.id };
		const begin = await startDialog({ ...ids, dialogId: 'invoc_castivore' });
		expect(begin.links.map(link => link.id).sort()).toEqual(['il', 'no']);
		await walk(ids, 'invoc_castivore', begin, 'il');
		expect((await skillsOf(casti.id)).learned).toContain(Skill.INVOCATEUR);

		const moueffe = await createTestDinoz({
			userId: user.id,
			raceId: RaceEnum.MOUEFFE,
			placeId: PlaceEnum.PLACE_DU_MARCHE
		});
		await expect(startDialog({ userId: user.id, dinozId: moueffe.id, dialogId: 'invoc_castivore' })).rejects.toThrow();
	});
});
