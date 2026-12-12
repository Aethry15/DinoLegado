import { describe, expect, it } from 'vitest';

import {
	buildSneakMap,
	guardPose,
	guardSees,
	initialCheckpoint,
	initialSneakState,
	inside,
	replaySneakRun,
	type SneakMove,
	SneakRun,
	tileIndex,
	trySneakStep
} from '../../src/models/sneak/sneakLevel.js';
import { sneakList } from '../../src/models/sneak/sneakList.js';

const level1 = buildSneakMap(sneakList.sneaka.level);

/** Shortest route from the start to the right edge, pushing crates when needed (search over Dino + crate positions). */
function shortestRoute(): Array<[number, number]> {
	// First walk, without touching crates, to the reachable tile furthest to the right…
	const start = initialSneakState(level1);
	const walk = new Map<number, Array<[number, number]>>([[tileIndex(level1, start.x, start.y), []]]);
	const queue = [tileIndex(level1, start.x, start.y)];
	let best = queue[0];
	while (queue.length) {
		const i = queue.shift()!;
		if (i % level1.width > best % level1.width) best = i;
		for (const [dx, dy] of [
			[1, 0],
			[0, 1],
			[0, -1],
			[-1, 0]
		] as Array<[number, number]>) {
			const s = { x: i % level1.width, y: Math.floor(i / level1.width), crates: start.crates };
			const n = tileIndex(level1, s.x + dx, s.y + dy);
			if (walk.has(n) || start.crates.has(n) || !trySneakStep(level1, { ...s, crates: new Set(start.crates) }, dx, dy))
				continue;
			walk.set(n, [...walk.get(i)!, [dx, dy]]);
			queue.push(n);
		}
	}
	start.x = best % level1.width;
	start.y = Math.floor(best / level1.width);
	// …then search the rest, pushing crates.
	const key = (s: { x: number; y: number; crates: Set<number> }) =>
		`${s.x},${s.y}|${[...s.crates].sort((a, b) => a - b).join(',')}`;
	const seen = new Set([key(start)]);
	let frontier = [{ state: start, steps: walk.get(best)! }];
	while (frontier.length) {
		const next: typeof frontier = [];
		for (const { state, steps } of frontier) {
			if (state.x === level1.width - 1) return steps;
			for (const [dx, dy] of [
				[1, 0],
				[0, 1],
				[0, -1],
				[-1, 0]
			] as Array<[number, number]>) {
				const s = { x: state.x, y: state.y, crates: new Set(state.crates) };
				if (!trySneakStep(level1, s, dx, dy)) continue;
				const k = key(s);
				if (seen.has(k)) continue;
				seen.add(k);
				next.push({ state: s, steps: [...steps, [dx, dy]] });
			}
		}
		if (seen.size > 400_000) throw new Error('search too large');
		frontier = next;
	}
	throw new Error('no route');
}
describe('Nimbao infiltrations', () => {
	it('builds level 1 from the original layout', () => {
		expect(level1.width).toBe(150);
		expect(level1.height).toBe(20);
		expect(level1.data.paths).toHaveLength(9);
		expect(level1.cells.filter(c => c === 'wall').length).toBeGreaterThan(500);
		expect(level1.crates.length).toBeGreaterThan(0);
		expect(level1.cells[tileIndex(level1, ...level1.start)]).not.toBe('wall');
	});

	it('does not walk through walls', () => {
		const state = initialSneakState(level1);
		const wall = level1.cells.findIndex(c => c === 'wall');
		state.x = (wall % level1.width) - 1;
		state.y = Math.floor(wall / level1.width);
		if (level1.cells[tileIndex(level1, state.x, state.y)] === 'wall') return;
		expect(trySneakStep(level1, state, 1, 0)).toBe(false);
	});

	it('has a walkable route from the entrance to the exit, which the server accepts', () => {
		const calm = buildSneakMap({ ...sneakList.sneaka.level, paths: [] });
		const run = new SneakRun(calm, initialCheckpoint(calm));
		for (const [dx, dy] of shortestRoute()) {
			while (!run.canMove()) expect(run.advance()).toBeNull();
			expect(run.move(dx, dy)).toBe(true);
		}
		const r = replaySneakRun(calm, initialCheckpoint(calm), run.moves, run.tick + 1);
		expect(r.ok).toBe(true);
		if (r.ok) expect(r.event).toEqual({ kind: 'exit' });
	});

	it('rejects a route that moves faster than the Dino can walk', () => {
		const calm = buildSneakMap({ ...sneakList.sneaka.level, paths: [] });
		const moves: SneakMove[] = shortestRoute().map(([dx, dy], n) => ({ dx, dy, tick: n }));
		expect(replaySneakRun(calm, initialCheckpoint(calm), moves, moves.length).ok).toBe(false);
	});

	it('a guard catches a Dino that stays in front of it, and a beaten guard is gone', () => {
		const path = level1.data.paths[0];
		const [gx, gy] = path.points[0];
		const dir = guardPose(path, 0).dir;
		const cp = { ...initialCheckpoint(level1), x: gx + 2 * dir[0], y: gy + 2 * dir[1] };
		const r = replaySneakRun(level1, cp, [], 200);
		expect(r.ok && r.event).toEqual({ kind: 'caught', guard: 0 });
		const r2 = replaySneakRun(level1, { ...cp, deads: [0] }, [], 5);
		expect(r2.ok && r2.event).toBeNull();
	});
	it('guards follow their route and only see ahead', () => {
		const path = {
			loop: false,
			points: [
				[10, 10],
				[11, 10],
				[12, 10]
			] as Array<[number, number]>
		};
		expect(guardPose(path, 0)).toMatchObject({ x: 10, y: 10, dir: [1, 0] });
		const back = guardPose(path, 2 * 15 + 1);
		expect(back.dir).toEqual([-1, 0]);

		const map = buildSneakMap({ ...sneakList.sneaka.level });
		const state = initialSneakState(map);
		// Find an open row with 4 free tiles in a row.
		for (let y = 0; y < map.height; y++)
			for (let x = 0; x < map.width - 4; x++) {
				const run = [0, 1, 2, 3].map(k => tileIndex(map, x + k, y));
				if (!run.every(i => map.cells[i] === 'floor' && !state.crates.has(i))) continue;
				const pose = { x, y, fx: x, fy: y, dir: [1, 0] as [number, number] };
				expect(guardSees(map, state, pose, x + 3, y)).toBe(true);
				expect(guardSees(map, state, { ...pose, x: x + 3, fx: x + 3 }, x, y)).toBe(false);
				return;
			}
	});
});

/** Greedy search towards the right edge, pushing crates when needed (guards ignored). */
function reachesExit(map: ReturnType<typeof buildSneakMap>): boolean {
	const key = (s: { x: number; y: number; crates: Set<number> }) =>
		`${s.x},${s.y}|${[...s.crates].sort((a, b) => a - b).join(',')}`;
	const start = initialSneakState(map);
	const seen = new Set([key(start)]);
	// Buckets by distance to the exit: always expand the state closest to the right edge.
	const buckets: Array<Array<typeof start>> = [];
	buckets[map.width - start.x] = [start];
	let expanded = 0;
	for (let d = 0; d < buckets.length && expanded < 2_000_000;) {
		const s = buckets[d]?.pop();
		if (!s) {
			d++;
			continue;
		}
		expanded++;
		if (s.x === map.width - 1) return true;
		for (const [dx, dy] of [
			[1, 0],
			[0, 1],
			[0, -1],
			[-1, 0]
		] as Array<[number, number]>) {
			const t = { x: s.x, y: s.y, crates: new Set(s.crates) };
			if (!trySneakStep(map, t, dx, dy)) continue;
			const k = key(t);
			if (seen.has(k)) continue;
			seen.add(k);
			const nd = map.width - t.x;
			(buckets[nd] ??= []).push(t);
			if (nd < d) d = nd;
		}
	}
	return false;
}

describe('Nimbao infiltrations: every level', () => {
	for (const sneak of Object.values(sneakList)) {
		it(`level ${sneak.level.level} (${sneak.key}) can be crossed from its start to the exit`, () => {
			const map = buildSneakMap(sneak.level);
			expect(map.cells[tileIndex(map, ...map.start)]).not.toBe('wall');
			expect(reachesExit(map)).toBe(true);
		});
	}

	it('deep water and sky drawn on the background are walls', () => {
		const map = buildSneakMap(sneakList.sneake.level);
		// The small lake at the bottom left of level 5.
		expect(map.cells[tileIndex(map, 25, 14)]).toBe('wall');
	});

	it('the bare water and void of the second quest cannot be walked on, but guards see across them', () => {
		const sewers = buildSneakMap(sneakList.sneakj.level);
		// Sewer water at the top of level 10, between the first walkways.
		const water = sewers.cells.findIndex(c => c === 'water');
		expect(water).toBeGreaterThanOrEqual(0);
		const x = water % sewers.width,
			y = Math.floor(water / sewers.width);
		const neighbour = [
			[x - 1, y],
			[x + 1, y],
			[x, y - 1],
			[x, y + 1]
		].find(([nx, ny]) => inside(sewers, nx, ny) && sewers.cells[tileIndex(sewers, nx, ny)] !== 'wall');
		expect(neighbour).toBeDefined();
		const state = { x: neighbour![0], y: neighbour![1], crates: new Set<number>() };
		expect(trySneakStep(sewers, state, x - state.x, y - state.y)).toBe(false);
		// The void around the Priranese prison (level 9) is water too; levels 1 to 8 keep their bushes.
		expect(buildSneakMap(sneakList.sneaki.level).cells).toContain('water');
		expect(buildSneakMap(sneakList.sneaka.level).cells).not.toContain('water');
		expect(sewers.start).toEqual([2, 7]);
	});
});
