import type { MtDungeonScene } from '@dinorpg/core/models/dungeon/dungeon.scene.js';

/** Time to walk one cell: the canvas animation and the pace of a held key share it. */
export const MT_DUNGEON_STEP_MS = 240;

/**
 * Like View.hx, the client checks the next cell before asking the server for a step.
 * The scene only lists floor tiles for walkable cells (open table cell, no blocking scenario),
 * so a cell of the drawn area without floor is a wall: the Dinoz stays still and nothing is
 * sent, instead of a refused step (HTTP 409 "blocked") and a full reload of the board.
 * Outside the drawn area the answer is unknown and the server decides.
 */
export function mtDungeonStepIsOpen(scene: Pick<MtDungeonScene, 'viewport' | 'floor'>, x: number, y: number): boolean {
	const { minX, minY, maxXExclusive, maxYExclusive } = scene.viewport;
	if (x < minX || y < minY || x >= maxXExclusive || y >= maxYExclusive) return true;
	return scene.floor.some(tile => tile.x === x && tile.y === y);
}
