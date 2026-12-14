import type { MtDungeonScene } from '@dinorpg/core/models/dungeon/dungeon.scene.js';
import { expect, it } from 'vitest';

import { mtDungeonStepIsOpen } from '../../../src/components/dungeon/mtDungeonWalkable.js';

const scene = {
	viewport: { ix: 2, iy: 2, minX: 0, minY: 1, maxXExclusive: 12, maxYExclusive: 13 },
	floor: [
		{ x: 5, y: 5 },
		{ x: 6, y: 5 }
	]
} as unknown as MtDungeonScene;

it('lets the Dinoz walk onto a drawn floor tile', () => {
	expect(mtDungeonStepIsOpen(scene, 6, 5)).toBe(true);
});

it('keeps the Dinoz still in front of a wall of the drawn area (no refused 409 step)', () => {
	expect(mtDungeonStepIsOpen(scene, 5, 4)).toBe(false);
	expect(mtDungeonStepIsOpen(scene, 4, 5)).toBe(false);
});

it('leaves the cells outside the drawn area to the server', () => {
	expect(mtDungeonStepIsOpen(scene, 12, 5)).toBe(true);
	expect(mtDungeonStepIsOpen(scene, 5, 0)).toBe(true);
});
