import { test, expect, vi } from 'vitest';
vi.mock('../../src/prisma.js', () => ({
	prisma: { dojoSettlement: { findFirst: vi.fn() }, user: { findUnique: vi.fn() }, dinoz: { findMany: vi.fn() } }
}));
const { prisma } = await import('../../src/prisma.js');
const { dojoSimulation } = await import('../../src/Dojo/Service/dojoSimulation.service.js');
const userId = '00000000-0000-4000-8000-000000000001';
for (const n of [1, 2, 4, 6, 8])
	test('profile ' + n, async () => {
		const champion = n === 4 || n === 8;
		prisma.dojoSettlement.findFirst.mockResolvedValue(
			n === 2 ? null : { ranking: champion ? [userId, 'other'] : ['other', userId] }
		);
		const pool = Array.from({ length: n }, (_, i) => ({ id: i + 1, state: i === 0 ? 'frozen' : null }));
		prisma.user.findUnique.mockResolvedValue({
			name: 'Test',
			cooker: false,
			dinoz: [...pool, { id: 99, state: 'sacrificed' }]
		});
		prisma.dinoz.findMany.mockImplementation(async ({ where }) =>
			where.id.in.map(id => ({
				id,
				userId,
				display: 'st00000000000000',
				name: 'Test' + id,
				level: 10,
				life: 1,
				maxLife: 100,
				clanEggRank: null,
				nbrUpFire: 3,
				nbrUpWood: 3,
				nbrUpWater: 2,
				nbrUpLightning: 2,
				nbrUpAir: 1,
				skills: [],
				items: [{ itemId: 1 }],
				status: [],
				catches: []
			}))
		);
		const simulate = () => dojoSimulation({ user: { id: 'viewer' + n }, params: { userId } }, { send: v => v });
		const { fight } = await simulate();
		expect((await simulate()).fight).toBe(fight);
		if (n === 1) return expect(fight).toBeNull();
		expect(fight.place).toBe(champion ? 997 : 996);
		expect(prisma.dojoSettlement.findFirst).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { cancelled: false, completedAt: { not: null } },
				orderBy: { completedAt: 'desc' }
			})
		);
		expect(fight.history.length).toBeGreaterThan(0);
		expect(fight.fighters.length).toBe(Math.min(n, 6));
		expect(fight.fighters.every(f => f.startingHp === 100 && f.name !== 'Test99')).toBe(true);
	});
