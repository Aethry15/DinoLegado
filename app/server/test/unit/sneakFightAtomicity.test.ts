import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { sneakList } from '@dinorpg/core/models/sneak/sneakList.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caughtInSneak, readSneak } from '../../src/Sneak/Service/sneak.service.js';

const mocks = vi.hoisted(() => ({
	replay: vi.fn(),
	readProgress: vi.fn(),
	writeProgress: vi.fn(),
	loadFighter: vi.fn(),
	calculate: vi.fn(),
	reward: vi.fn(),
	transaction: {
		dinoz: { findFirst: vi.fn(), update: vi.fn() }
	}
}));

vi.mock('@dinorpg/core/models/sneak/sneakLevel.js', async importOriginal => ({
	...(await importOriginal<typeof import('@dinorpg/core/models/sneak/sneakLevel.js')>()),
	replaySneakRun: mocks.replay
}));
vi.mock('../../src/prisma.js', () => ({ prisma: {} }));
vi.mock('../../src/config/game.config.js', () => ({ default: { world: { activeFeatures: ['nimbao'] } } }));
vi.mock('../../src/utils/database/userGameplayLock.js', () => ({
	withUserGameplayTransaction: (_: string, callback: (tx: typeof mocks.transaction) => Promise<unknown>) =>
		callback(mocks.transaction)
}));
vi.mock('../../src/Dungeon/mtDungeonMembership.js', () => ({ assertNoActiveMtDungeon: vi.fn() }));
vi.mock('../../src/Dinoz/Controller/getDinozFight.controller.js', () => ({
	getDinozFightDataRequest: mocks.loadFighter
}));
vi.mock('../../src/Dinoz/Controller/updateDinoz.controller.js', () => ({ useStoredAction: vi.fn() }));
vi.mock('../../src/utils/dinoz/dinozFiche.mapper.js', () => ({ isAlive: (dinoz: { life: number }) => dinoz.life > 0 }));
vi.mock('../../src/Scenario/Controller/scenarioProgress.controller.js', () => ({
	getUserScenarioProgression: mocks.readProgress,
	setUserScenarioProgression: mocks.writeProgress
}));
vi.mock('../../src/Fight/Service/fight.service.js', () => ({
	calculateFightVsMonsters: mocks.calculate,
	rewardSpecialFightVsMonstersTx: mocks.reward
}));

const sneak = sneakList.sneaka;
const userId = 'sneak-qa-account';
const dinozId = 4;
const attempt = { tick: 0, moves: [] };
const fighter = { id: dinozId, placeId: sneak.enter, life: 25, state: null };
const progress = { progression: sneak.step, state: { sneak: { dinozId, key: sneak.key, checkpoint: {} } } };

beforeEach(() => {
	vi.resetAllMocks();
	mocks.transaction.dinoz.findFirst.mockImplementation(async ({ where }) =>
		where.AND?.some((condition: { clanBattles?: unknown }) => condition.clanBattles)
			? null
			: { ...fighter, leaderId: null, canRename: false }
	);
	mocks.loadFighter.mockResolvedValue({ id: userId, dinoz: [fighter] });
	mocks.readProgress.mockResolvedValue(progress);
	mocks.replay.mockReturnValue({
		ok: true,
		event: { kind: 'caught', guard: 2 },
		run: { checkpoint: () => ({ deads: [1] }) }
	});
	mocks.calculate.mockReturnValue({ outcome: FightOutcome.AttackerWin });
	mocks.reward.mockResolvedValue({});
});

describe('Nimbao guard fight settlement', () => {
	it('settles the fight and persists the checkpoint through the same locked transaction', async () => {
		await expect(caughtInSneak(userId, dinozId, attempt)).resolves.toMatchObject({
			sneakReturn: { dinozId, sneak: sneak.key, won: true }
		});
		expect(mocks.loadFighter).toHaveBeenCalledWith(dinozId, userId, mocks.transaction);
		expect(mocks.reward.mock.calls[0][0]).toBe(mocks.transaction);
		expect(mocks.writeProgress).toHaveBeenCalledWith(mocks.transaction, {
			userId,
			scenarioKey: sneak.scenario,
			progression: sneak.step,
			state: { sneak: { dinozId, key: sneak.key, checkpoint: { deads: [1, 2] } } }
		});
	});

	it('propagates a failed checkpoint write out of the transaction', async () => {
		mocks.writeProgress.mockRejectedValueOnce(new Error('checkpoint write failed'));
		await expect(caughtInSneak(userId, dinozId, attempt)).rejects.toThrow('checkpoint write failed');
		expect(mocks.reward.mock.calls[0][0]).toBe(mocks.transaction);
	});

	it('rejects an outdated infiltration before settling combat rewards', async () => {
		mocks.readProgress.mockResolvedValue({ ...progress, progression: sneak.step + 1 });
		await expect(caughtInSneak(userId, dinozId, attempt)).rejects.toThrow('No infiltration in progress');
		expect(mocks.reward).not.toHaveBeenCalled();
	});

	it('only resumes the saved infiltration for the current story step', async () => {
		await expect(readSneak(userId, dinozId)).resolves.toEqual({ sneak: sneak.key, checkpoint: {} });
		mocks.readProgress.mockResolvedValue({ ...progress, progression: sneak.step + 1 });
		await expect(readSneak(userId, dinozId)).resolves.toBeNull();
	});
});
