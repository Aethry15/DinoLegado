import { GRIZORG_FIRST_WIN_TAG } from '@dinorpg/core/models/dialogs/data/nimba2.dialog.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeAll, beforeEach, expect, it } from 'vitest';

import { getDialogById, getDialogs, loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import {
	dialogFightAllowsGroup,
	processDialogFightUnlocked
} from '../../src/Fight/Service/processDialogFight.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeAll(() => loadDialogs());
beforeEach(cleanDatabase);

const encounters = [
	['nimbao_villa_man', 'fight', 3, 1],
	['nimbao_vener_morg', 'fight', 12, 0],
	['nimbao_summit_morg', 'fight', 39, 3],
	['nimba2_fuego_meet', 'fight', 7, 3],
	['nimba2_fuego_caught', 'fight', 20, 3],
	['nimba2_nox', 'fight', 31, 3],
	['nimba2_grizorg', 'fight', 37, 1],
	['nimba2_morg_summit', 'fight', 46, 3],
	['nimba2_grizorg_final', 'fight', 48, 3],
	['nimba2_grizorg_final', 'combat', 48, 3],
	['nimba2_grizorg_hurt', 'fight', 49, 3]
] as const;

it('covers every Nimbao dialogue fight, including both phases of the palace duel', () => {
	const fights = getDialogs()
		.filter(dialog => /^(nimbao|nimba2)_/.test(dialog.id))
		.flatMap(dialog =>
			Object.values(dialog.phases)
				.filter(phase => phase.special.some(s => ['fightGroup', 'fight', 'startFight'].includes(s.type)))
				.map(phase => [dialog.id, phase.id])
		);
	expect(fights.sort()).toEqual(encounters.map(([id, phase]) => [id, phase]).sort());
});

async function runEncounter(
	dialogId: string,
	phaseId: string,
	progression: number,
	options: { fromFollower?: boolean; exclude?: boolean; resting?: boolean } = {}
) {
	const { fromFollower, exclude, resting } = options;
	const user = await createTestUser({ withTutorial: false });
	const placeId = getDialogById(dialogId).place;
	const data = {
		userId: user.id,
		placeId,
		level: 50,
		life: 250,
		maxLife: 250,
		canRename: false,
		nbrUpFire: 10,
		nbrUpWood: 10,
		nbrUpWater: 10,
		nbrUpLightning: 10,
		nbrUpAir: 10
	};
	const leader = await createTestDinoz(data);
	const second = await createTestDinoz({ ...data, life: exclude ? 0 : 250 });
	const third = await createTestDinoz({ ...data, placeId: exclude ? PlaceEnum.DINOVILLE : placeId });
	await prisma.dinoz.updateMany({
		where: { id: { in: [second.id, third.id] } },
		data: { leaderId: leader.id }
	});
	if (resting) await prisma.dinoz.update({ where: { id: second.id }, data: { state: 'resting' } });
	const scenarioKey = dialogId.split('_')[0];
	await prisma.userScenario.create({ data: { userId: user.id, scenarioKey, progression } });
	if (phaseId === 'combat') {
		await prisma.userTag.create({ data: { userId: user.id, tag: GRIZORG_FIRST_WIN_TAG } });
	}
	const req = {
		body: { dinozId: fromFollower ? third.id : leader.id, dialogId, phaseId },
		user: { id: user.id, name: user.name },
		log: { info: () => undefined },
		id: 'test'
	};
	const result = (await processDialogFightUnlocked(
		req as never,
		{ send: (body: unknown) => body } as never
	)) as unknown as {
		fighters: { id: number; attacker: boolean; type: string; name: string }[];
		history: { action: string; dinozList?: { fid: number }[] }[];
		result: boolean;
		hpLost: { id: number; hpLost: number }[];
		dialogReturn?: { dialogId: string; phaseId: string };
	};
	// The Venerable cutscene restores the spectator to the settlement roster.
	// Only the preparation step describes who was actually sent into battle.
	const prepared = result.history.find(s => s.action === 'prepare')?.dinozList;
	expect(prepared).toBeDefined();
	const roster = prepared!.filter(d => d.fid > 0).map(d => d.fid);
	const members = [leader.id, second.id, third.id];
	if (dialogFightAllowsGroup(dialogId, phaseId)) {
		const updated = await prisma.dinoz.findMany({ where: { id: { in: members } } });
		expect(result.hpLost.map(a => a.id).sort()).toEqual([...roster].sort());
		for (const dino of [leader, second, third]) {
			const loss = result.hpLost.find(a => a.id === dino.id)?.hpLost ?? 0;
			expect(updated.find(d => d.id === dino.id)?.life).toBe(dino.life - loss);
		}
	}
	const saved = await prisma.userScenario.findFirstOrThrow({ where: { userId: user.id, scenarioKey } });
	return { result, members, roster, saved };
}

it.each(encounters)('%s / %s at step %i has %i player fighters', async (id, phase, step, count) => {
	expect(dialogFightAllowsGroup(id, phase)).toBe(count === 3);
	const { result, members, roster, saved } = await runEncounter(id, phase, step);
	expect(roster.sort()).toEqual(members.slice(0, count).sort());
	const allyNames = result.fighters.filter(f => f.attacker && f.id < 0).map(f => f.name);
	if (phase === 'combat') expect(allyNames).toContain('mandra');
	if (step === 49) expect(allyNames).toEqual(expect.arrayContaining(['mandra', 'lucet']));
	if (count < 3) {
		expect(saved.progression).toBe(step + 1);
		expect(result.dialogReturn?.phaseId).toBe('fight_win');
		const spectators = await prisma.dinoz.findMany({ where: { id: { in: members.slice(count) } } });
		expect(spectators.map(d => d.life)).toEqual(members.slice(count).map(() => 250));
	}
	if (step === 46) expect(saved.progression).toBe(result.result ? 47 : 46);
});

it('loads the same team when a follower speaks to transformed Morg', async () => {
	const { roster, members } = await runEncounter('nimba2_morg_summit', 'fight', 46, { fromFollower: true });
	expect(roster.sort()).toEqual(members.sort());
});

it('does not bring dead or distant followers to transformed Morg', async () => {
	const { roster, members } = await runEncounter('nimba2_morg_summit', 'fight', 46, { exclude: true });
	expect(roster).toEqual([members[0]]);
});

it('keeps a resting follower out when the other follower starts the fight', async () => {
	const { roster, members } = await runEncounter('nimba2_morg_summit', 'fight', 46, {
		fromFollower: true,
		resting: true
	});
	expect(roster.sort()).toEqual([members[0], members[2]].sort());
});
