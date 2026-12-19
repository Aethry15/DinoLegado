import { describe, expect, it, vi } from 'vitest';

import { createSimulationThrottle } from '../../src/Dojo/Service/dojoSimulationThrottle.js';

function setup(maxPerWindow = 3) {
	let time = 0;
	let count = 0;
	const compute = vi.fn(async () => `fight-${++count}`);
	const throttle = createSimulationThrottle<string>({
		cooldownMs: 5_000,
		windowMs: 10_000,
		maxPerWindow,
		now: () => time
	});
	return { throttle, compute, advance: (ms: number) => (time += ms) };
}

describe('dojo simulation throttle', () => {
	it('replays the same simulation when the viewer reloads within the cooldown', async () => {
		const { throttle, compute, advance } = setup();
		expect(await throttle.run('viewer', 'profile', compute)).toBe('fight-1');
		advance(4_999);
		expect(await throttle.run('viewer', 'profile', compute)).toBe('fight-1');
		expect(compute).toHaveBeenCalledTimes(1);
	});

	it('gives a new simulation once the cooldown is over', async () => {
		const { throttle, compute, advance } = setup();
		await throttle.run('viewer', 'profile', compute);
		advance(5_000);
		expect(await throttle.run('viewer', 'profile', compute)).toBe('fight-2');
	});

	it('shares the simulation still being computed instead of starting another', async () => {
		const { throttle } = setup();
		let finish: (value: string) => void = () => undefined;
		const compute = vi.fn(() => new Promise<string>(resolve => (finish = resolve)));
		const first = throttle.run('viewer', 'profile', compute);
		const second = throttle.run('viewer', 'profile', compute);
		finish('fight');
		expect(await first).toBe('fight');
		expect(await second).toBe('fight');
		expect(compute).toHaveBeenCalledTimes(1);
	});

	it('makes a viewer wait before simulating another profile', async () => {
		const { throttle, compute, advance } = setup();
		await throttle.run('viewer', 'profile-a', compute);
		expect(throttle.run('viewer', 'profile-b', compute)).toBeNull();
		advance(5_000);
		expect(await throttle.run('viewer', 'profile-b', compute)).toBe('fight-2');
	});

	it('does not let one viewer slow another down', async () => {
		const { throttle, compute } = setup();
		await throttle.run('viewer-a', 'profile', compute);
		expect(await throttle.run('viewer-b', 'profile', compute)).toBe('fight-2');
	});

	it('caps the simulations of the whole server per window', async () => {
		const { throttle, compute, advance } = setup(3);
		for (const viewer of ['a', 'b', 'c']) await throttle.run(viewer, 'profile', compute);
		expect(throttle.run('d', 'profile', compute)).toBeNull();
		expect(compute).toHaveBeenCalledTimes(3);
		advance(10_000);
		expect(await throttle.run('d', 'profile', compute)).toBe('fight-4');
	});

	it('tries again after a failed simulation', async () => {
		const { throttle } = setup();
		const failing = vi.fn(async (): Promise<string> => {
			throw new Error('boom');
		});
		await expect(throttle.run('viewer', 'profile', failing)).rejects.toThrow('boom');
		await Promise.resolve();
		expect(await throttle.run('viewer', 'profile', async () => 'fight')).toBe('fight');
	});
});
