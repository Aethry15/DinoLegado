import { describe, it, expect, vi } from 'vitest';
import type { Prisma } from '../../../prisma/index.js';
import { getScenarioWaits } from '../../src/Scenario/Service/scenarioWaits.js';
import { initialMonislScenarioState } from '../../src/Scenario/Service/monislScenarioState.service.js';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));
const start = new Date('2026-12-28T23:30:00Z');
const hour = 3600000;
const db = { userScenario: { findUnique: vi.fn() } };
const tx = db as unknown as Prisma.TransactionClient;
const step = (scenarioKey: string, progression: number) => ({ scenarioKey, progression, updatedAt: start });
const account = (...scenarios: ReturnType<typeof step>[]) => ({ id: 'player', role: 'PLAYER' as const, scenarios });

describe('Account quest timers', () => {
	it.each([
		['caush', 8, 1],
		['caush', 13, 24],
		['caush', 37, 24],
		['nimba2', 15, 5],
		['nimba2', 21, 1],
		['nimba2', 22, 1],
		['nimba2', 23, 5],
		['kabuki', 2, 48],
		['kabuki', 10, 35],
		['kabuki', 17, 70],
		['fmedal', 3, 1],
		['fmedal', 10, 3],
		['alzaim', 13, 2]
	] as const)('uses the dialog deadline for %s step %i', async (key, progression, hours) => {
		const player = account(step(key, progression));
		const end = start.getTime() + hours * hour;
		expect(await getScenarioWaits(tx, player, new Date(end - 1))).toEqual([
			{ key, waitUntilMs: end, serverNowMs: end - 1 }
		]);
		expect(await getScenarioWaits(tx, player, new Date(end))).toEqual([]);
		expect(db.userScenario.findUnique).not.toHaveBeenCalled();
	});
	it('orders parallel waits, excludes optional repeats and respects admin bypasses', async () => {
		const player = account(
			step('caush', 38),
			step('clinik', 9),
			step('kabuki', 17),
			step('nimba2', 21),
			step('alzaim', 13)
		);
		expect((await getScenarioWaits(tx, player, start)).map(w => w.key)).toEqual(['nimba2', 'alzaim', 'kabuki']);
		expect((await getScenarioWaits(tx, { ...player, role: 'ADMIN' }, start)).map(w => w.key)).toEqual(['nimba2']);
	});
	it.each([
		['mbegin', 5, 'mbegin', 'waitTwoHoursStartedAt', 2, 'mbegin'],
		['mbegin', 7, 'mbegin', 'waitOneHourStartedAt', 1, 'mbegin'],
		['monisl', 2, 'timers', 'mayincaStartedAt', 4, 'mayinca'],
		['monisl', 6, 'timers', 'frutoxStartedAt', 20, 'frutox'],
		['monisl', 11, 'timers', 'vegetoxStartedAt', 7, 'vegetox']
	] as const)(
		'uses the island start marker for %s step %i',
		async (scenario, progression, section, field, hours, key) => {
			const date = new Date(start.getTime() + hour);
			db.userScenario.findUnique.mockResolvedValue({
				progression: 0,
				state: {
					...initialMonislScenarioState,
					[section]: { ...initialMonislScenarioState[section], [field]: date.toISOString() }
				}
			});
			const player = account(step(scenario, progression));
			const end = date.getTime() + hours * hour;
			expect(await getScenarioWaits(tx, player, date)).toEqual([
				{ key, waitUntilMs: end + 1, serverNowMs: date.getTime() }
			]);
			expect(await getScenarioWaits(tx, player, new Date(end + 1))).toEqual([]);
		}
	);
	it('keeps other waits if island data is missing', async () => {
		db.userScenario.findUnique.mockResolvedValue(null);
		expect((await getScenarioWaits(tx, account(step('monisl', 6), step('caush', 8)), start)).map(w => w.key)).toEqual([
			'caush'
		]);
	});
});
