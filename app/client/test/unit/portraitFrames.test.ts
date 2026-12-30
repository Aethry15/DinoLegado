import { describe, expect, it, vi } from 'vitest';
import { miniFrame } from '../../src/utils/miniSprites';
import { loadFightModule } from '../../src/fight/loadFightModule';
import { portraitClip } from '../../portraitClip';

vi.mock('../../src/utils/animations', () => ({}));

describe('Quetzu frames', () => {
	const opts = { display: 'I000000000000000', width: 55, height: 55, scale: 1, flip: false, still: false };
	it.each([1, 2, 3])('keeps the crest in the frame at density %i', scale => {
		for (const [height, capture, offset] of [[50,59,16],[55,59,16],[69,69,12],[85,85,5]]) {
			expect(miniFrame({ ...opts, scale, height: height * scale, width: 50 * scale }))
				.toEqual({ width: 55 * scale, height: capture * scale, y: -offset * scale });
		}
	});
	it('does not change another race', () => {
		expect(miniFrame({ ...opts, display: 'A000000000000000' })).toEqual({ width: 55, height: 55, y: 0 });
	});
});

it('clips only the portrait, keeping the slot and bars outside its mask', () => {
	const transform = portraitClip().transform as unknown as (source: string, path: string) => { code: string };
	const path = '/node_modules/@eternaltwin/dinorpg_animations/src/fight/Slot.js';
	const source = 'SpriteMaskFilter, Texture; new Asset(ref.scene.slot_mask); masked.filters = [new SpriteMaskFilter(mask)];';
	expect(transform(source, path).code).toContain('masked.mask = mask;');
	expect(transform(source, path.replace('Slot.js', 'Fighter.js'))).toBeUndefined();
});

it('does not retry a replay import after leaving the page', async () => {
	const load = vi.fn().mockRejectedValue(new Error('offline'));
	await expect(loadFightModule(load, () => false)).resolves.toBeUndefined();
	expect(load).toHaveBeenCalledTimes(1);
});
