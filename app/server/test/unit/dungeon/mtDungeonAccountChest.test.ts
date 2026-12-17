import { describe, expect, it, vi } from 'vitest';

import { claimAccountChestTx } from '../../../src/Dungeon/Service/mtDungeonScenarioReward.service.js';

vi.mock('../../../src/prisma.js', () => ({ prisma: {} }));

/**
 * Cofres fuera de la Isla: el progreso de mazmorra es por Dino líder, así que sin esta marca cada Dino
 * nuevo volvía a sacar el Napodino de Oro de las Katatombes.
 */
function fakeTx(options: { tags?: string[]; saved?: unknown[]; live?: number[][] } = {}) {
	const tags = new Set(options.tags ?? []);
	return {
		tags,
		userTag: {
			createMany: vi.fn(async ({ data }: { data: { userId: string; tag: string }[] }) => {
				const tag = data[0]!.tag;
				if (tags.has(tag)) return { count: 0 };
				tags.add(tag);
				return { count: 1 };
			})
		},
		mtDungeonProgress: {
			findMany: vi.fn(async () => (options.saved ?? []).map(stageStates => ({ stageStates })))
		},
		mtDungeonRun: { findMany: vi.fn(async () => (options.live ?? []).map(flags => ({ flags }))) }
	};
}

const claim = (tx: ReturnType<typeof fakeTx>, flag: number | null = 41) =>
	claimAccountChestTx(tx as never, 'user-1', 'katak', 'katak_0', flag);

describe('claimAccountChestTx', () => {
	it('da el objeto la primera vez y marca el cofre en la cuenta', async () => {
		const tx = fakeTx();
		await expect(claim(tx)).resolves.toBe(true);
		expect([...tx.tags]).toEqual(['chest:katak_0:41']);
	});

	it('otro Dino líder de la misma cuenta ya no recibe el Napodino', async () => {
		const tx = fakeTx();
		await expect(claim(tx)).resolves.toBe(true);
		await expect(claim(tx)).resolves.toBe(false);
	});

	it('respeta los cofres abiertos antes del cambio por otro líder (progreso guardado)', async () => {
		const tx = fakeTx({ saved: [{ katak_0: { flags: [3, 41] } }] });
		await expect(claim(tx)).resolves.toBe(false);
	});

	it('respeta los cofres abiertos por otro líder que sigue dentro de la mazmorra', async () => {
		const tx = fakeTx({ live: [[], [41]] });
		await expect(claim(tx)).resolves.toBe(false);
	});

	it('cada cofre se cuenta por separado', async () => {
		const tx = fakeTx({ saved: [{ katak_0: { flags: [7] } }, { katak_1: { flags: [41] } }] });
		await expect(claim(tx)).resolves.toBe(true);
	});

	it('rechaza un evento sin casilla', async () => {
		await expect(claim(fakeTx(), null)).rejects.toThrow();
	});
});
