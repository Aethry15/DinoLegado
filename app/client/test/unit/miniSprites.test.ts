import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MiniSpriteOptions } from '../../src/utils/miniSprites.js';

type Drawing = {
	display: string;
	still: boolean;
	options: { autoUpdate?: boolean };
	done: (ok?: boolean) => void;
	fail: () => void;
	destroyed: boolean;
};
const drawings = vi.hoisted(() => [] as Drawing[]);

vi.mock('@eternaltwin/dinorpg_animations/sdino', () => ({
	sdino: class {
		drawing: Partial<Drawing> = {};
		onExtractError?: (error: unknown) => void;
		constructor(options: { data: string; autoUpdate?: boolean }) {
			this.drawing = { display: options.data, options, destroyed: false };
		}
		toRawImage(callback: (frame: string) => void) {
			this.start(true, ok => callback(ok ? 'data:image/png;base64,QQ==' : ''));
		}
		toRawAnimation(callback: (frames: string[]) => void) {
			this.start(false, ok => callback(ok ? ['data:image/png;base64,QQ==', 'data:image/png;base64,Qg=='] : []));
		}
		start(still: boolean, finish: (ok: boolean) => void) {
			Object.assign(this.drawing, {
				still,
				done: (ok = true) => finish(ok),
				fail: () => this.onExtractError?.(new Error('lost'))
			});
			drawings.push(this.drawing as Drawing);
		}
		destroy() {
			this.drawing.destroyed = true;
		}
	}
}));

const sprite = (display: string, still = true): MiniSpriteOptions => ({
	display,
	still,
	width: 55,
	height: 55,
	flip: false,
	scale: 1
});
const settle = async () => {
	await vi.dynamicImportSettled();
	for (let i = 0; i < 20; i++) await Promise.resolve();
};
const names = () => drawings.map(drawing => drawing.display);

describe('Small Dinoz drawings', () => {
	let miniSprite: typeof import('../../src/utils/miniSprites.js').miniSprite;
	beforeEach(async () => {
		vi.useRealTimers();
		vi.resetModules();
		drawings.length = 0;
		({ miniSprite } = await import('../../src/utils/miniSprites.js'));
	});

	it('draws a few at a time, the stills before the animations', async () => {
		void miniSprite(sprite('menu1', false));
		void miniSprite(sprite('menu2', false));
		for (let i = 0; i < 5; i++) void miniSprite(sprite(`board${i}`));
		await settle();
		// One animation at most, so the stills always have room.
		expect(drawings).toHaveLength(3);
		expect(drawings.filter(drawing => !drawing.still)).toHaveLength(1);
		for (let i = 0; i < drawings.length; i++) {
			if (drawings[i]!.still) drawings[i]!.done();
			await settle();
		}
		expect(names().filter(name => name.startsWith('board'))).toHaveLength(5);
		expect(names()).not.toContain('menu2');
		drawings.find(drawing => !drawing.still)!.done();
		await settle();
		expect(names()).toContain('menu2');
	});

	it('neither keeps a drawn Dinoz moving nor holds it in memory', async () => {
		const drawn = miniSprite(sprite('free'));
		await settle();
		expect(drawings[0]!.options.autoUpdate).toBe(false);
		drawings[0]!.done();
		await expect(drawn).resolves.toHaveLength(1);
		expect(drawings[0]!.destroyed).toBe(true);
	});

	it('goes on with the others when some fail, and draws those again when asked', async () => {
		const failed = ['a', 'b', 'c'].map(name => miniSprite(sprite(name)).catch(() => 'failed'));
		const last = miniSprite(sprite('last'));
		await settle();
		drawings[0]!.fail();
		drawings[1]!.done(false);
		drawings[2]!.fail();
		await settle();
		drawings[3]!.done();
		await settle();
		// Whichever went first, the queue emptied: four drawings for four Dinoz.
		expect(drawings).toHaveLength(4);
		const results = await Promise.all([...failed, last.catch(() => 'failed')]);
		expect(results.filter(result => result === 'failed')).toHaveLength(3);
		void miniSprite(sprite(drawings[0]!.display));
		await settle();
		expect(drawings).toHaveLength(5);
	});

	it('gives up a drawing that never ends, so that it does not hold the queue', async () => {
		vi.useFakeTimers();
		const stuck = ['x', 'y', 'z'].map(name => miniSprite(sprite(name)).catch(() => 'timed out'));
		await settle();
		void miniSprite(sprite('next'));
		await settle();
		expect(names()).not.toContain('next');
		await vi.advanceTimersByTimeAsync(30_000);
		await expect(Promise.all(stuck)).resolves.toEqual(['timed out', 'timed out', 'timed out']);
		expect(names()).toContain('next');
	});

	it('shows an animated Dinoz standing first, and draws a failed one again', async () => {
		vi.useFakeTimers();
		const { default: DinozMini } = await import('../../src/components/dinoz/DinozMini.vue');
		const animated = mount(DinozMini, { props: { display: 'moving' } });
		await settle();
		drawings.find(drawing => drawing.still)!.done();
		await settle();
		expect(animated.findAll('img')).toHaveLength(1);
		drawings.find(drawing => !drawing.still)!.done();
		await settle();
		expect(animated.findAll('img')).toHaveLength(2);

		const before = drawings.length;
		const still = mount(DinozMini, { props: { display: 'again', still: true } });
		await settle();
		drawings[before]!.fail();
		await settle();
		expect(still.findAll('img')).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(2_000);
		await settle();
		drawings[before + 1]!.done();
		await settle();
		expect(still.findAll('img')).toHaveLength(1);
	});
});
