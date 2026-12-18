import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

const { DOJO_SIMULATION_RULES, pickSimulationTeams } = await import('../../src/Dojo/Service/dojoSimulation.service.js');

describe('dojo simulation from the profile', () => {
	it('plays 3 vs 3 with six different Dinoz when the player has enough', () => {
		const [left, right] = pickSimulationTeams([1, 2, 3, 4, 5, 6, 7, 8, 9]);
		expect(left).toHaveLength(3);
		expect(right).toHaveLength(3);
		expect(new Set([...left, ...right]).size).toBe(6);
	});

	it('shrinks the teams evenly when the player has fewer than six Dinoz', () => {
		expect(pickSimulationTeams([1, 2, 3, 4, 5]).map(t => t.length)).toEqual([2, 2]);
		expect(pickSimulationTeams([1, 2]).map(t => t.length)).toEqual([1, 1]);
	});

	it('has no fight with a single Dinoz', () => {
		expect(pickSimulationTeams([1])).toEqual([[], []]);
	});

	it('changes the match with the randomness', () => {
		const ids = [1, 2, 3, 4, 5, 6, 7, 8];
		expect(pickSimulationTeams(ids, () => 0)).not.toEqual(pickSimulationTeams(ids, () => 0.99));
	});

	it('leaves every piece of equipment out', () => {
		expect(DOJO_SIMULATION_RULES.canUseEquipment).toBe(false);
		expect(DOJO_SIMULATION_RULES.canUsePermanentEquipmentOnly).toBe(false);
	});
});
