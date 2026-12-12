/**
 * Infiltration ("sneak") levels of the Nimbao quest. The layout, guard routes and tile ids come
 * from the original Motion Twin XML files (dinorpg-extra, Infiltrations); the client draws them
 * with the original tileset. This module holds the rules shared by the client (which plays the
 * level) and the server (which checks the route the client reports).
 */

/** One guard route, as a list of [x, y] tiles. Looping routes are circuits; others go back and forth. */
export interface SneakPathData {
	loop: boolean;
	points: Array<[number, number]>;
}

export interface SneakLevelData {
	level: number;
	width: number;
	height: number;
	tileset: string;
	/** Low obstacles (bushes): walkable, slower, and they hide the Dino. */
	small: number[];
	/** Walls and pillars: not walkable, block the view. */
	wall: number[];
	/** Crates: pushed one tile when walked into; they block the view. */
	block: number[];
	/** Tiles that fully cover the layers below (drawing only). */
	opaque: number[];
	/** Random variants of a tile id, for drawing only. */
	shuffles: Array<{ id: number; values: number[] }>;
	start: [number, number] | null;
	paths: SneakPathData[];
	/** Comma separated tile ids, row by row; -1 is empty. */
	layers: Record<'background' | 'floor' | 'map' | 'interaction' | 'roof', string>;
}

/**
 * `water` is a background tile of the `small` kind with nothing drawn above it in the tilesets of the second
 * quest (sewer water, the void around the prison): the Dino cannot walk there, but guards see across it.
 */
export type SneakCell = 'floor' | 'small' | 'wall' | 'block' | 'water';

/**
 * Editor marks of the original tilesets: pink (125) is where the Dino starts, yellow (133) an invisible
 * wall. They keep their effect on movement but are never drawn.
 */
export const SNEAK_HIDDEN_TILES: Readonly<Record<string, readonly number[]>> = {
	'tiles_sneak.png': [125, 133],
	'tiles_sneak_2.png': [37, 45],
	'tiles_sneak_3.png': [103, 101]
};

/** Tilesets whose `small` tiles on the bare background are water or void (see `SneakCell`). */
const SNEAK_BACKGROUND_WATER_TILESETS: ReadonlySet<string> = new Set(['tiles_sneak_2.png', 'tiles_sneak_3.png']);

/** Original tile size of the tilesets, in pixels. */
export const SNEAK_TILE_SIZE = 40;
/** Ticks the Dino needs to cross one tile (and twice that in a bush). The client runs 30 ticks a second. */
export const SNEAK_TICKS_PER_TILE = 6;
export const SNEAK_TICKS_PER_SMALL_TILE = 12;
/** Ticks a guard needs to walk one tile of its route. */
export const SNEAK_GUARD_TICKS_PER_TILE = 15;
/**
 * How far a guard sees, in tiles, and how fast its cone opens: at a distance d in front of it the cone
 * is d * SNEAK_VIEW_SLOPE tiles wide on each side (about 44 degrees in all), as in the videos of the original game.
 */
export const SNEAK_VIEW_DISTANCE = 4;
export const SNEAK_VIEW_SLOPE = 0.4;

export interface SneakMap {
	data: SneakLevelData;
	width: number;
	height: number;
	layers: Record<keyof SneakLevelData['layers'], Int16Array>;
	/** Static cell kind of every tile, crates excluded (they move). */
	cells: SneakCell[];
	/** Initial crate positions, as tile indexes. */
	crates: number[];
	start: [number, number];
}

const decode = (s: string) => Int16Array.from(s.split(',').map(Number));

export function buildSneakMap(data: SneakLevelData): SneakMap {
	const layers = {
		background: decode(data.layers.background),
		floor: decode(data.layers.floor),
		map: decode(data.layers.map),
		interaction: decode(data.layers.interaction),
		roof: decode(data.layers.roof)
	};
	const wall = new Set(data.wall);
	const small = new Set(data.small);
	const block = new Set(data.block);
	const backgroundWater = SNEAK_BACKGROUND_WATER_TILESETS.has(data.tileset);
	const cells: SneakCell[] = [];
	const crates: number[] = [];
	for (let i = 0; i < data.width * data.height; i++) {
		// Walls can be on any layer (deep water and sky are walls drawn on the background); crates only
		// on the layers that move.
		const ids = [layers.background[i], layers.floor[i], layers.map[i], layers.interaction[i]];
		if ([layers.map[i], layers.interaction[i]].some(id => block.has(id))) crates.push(i);
		const bare = [layers.floor[i], layers.map[i], layers.interaction[i]].every(id => id < 0);
		if (ids.some(id => wall.has(id))) cells.push('wall');
		else if (backgroundWater && bare && small.has(layers.background[i])) cells.push('water');
		else if (ids.some(id => small.has(id))) cells.push('small');
		else cells.push('floor');
	}
	const map: SneakMap = { data, width: data.width, height: data.height, layers, cells, crates, start: [0, 0] };
	map.start = data.start ?? findStart(map);
	return map;
}

export const tileIndex = (map: SneakMap, x: number, y: number) => y * map.width + x;
export const inside = (map: SneakMap, x: number, y: number) => x >= 0 && y >= 0 && x < map.width && y < map.height;

/** The Dino enters through the left edge: the open tile of column 0 closest to the middle that leads to the exit. */
function findStart(map: SneakMap): [number, number] {
	const reach = reachableFromExit(map);
	const mid = map.height / 2;
	let best: [number, number] | null = null;
	for (let y = 0; y < map.height; y++) {
		if (!reach.has(tileIndex(map, 0, y))) continue;
		if (!best || Math.abs(y - mid) < Math.abs(best[1] - mid)) best = [0, y];
	}
	if (!best) throw new Error(`Sneak level ${map.data.level}: no entrance on the left edge`);
	return best;
}

/** Tiles from which the right edge can be reached without moving crates. */
function reachableFromExit(map: SneakMap): Set<number> {
	const seen = new Set<number>();
	const queue: Array<[number, number]> = [];
	for (let y = 0; y < map.height; y++) {
		const i = tileIndex(map, map.width - 1, y);
		if (map.cells[i] !== 'wall' && map.cells[i] !== 'water') {
			seen.add(i);
			queue.push([map.width - 1, y]);
		}
	}
	while (queue.length) {
		const [x, y] = queue.shift()!;
		for (const [dx, dy] of DIRECTIONS) {
			const nx = x + dx,
				ny = y + dy;
			if (!inside(map, nx, ny)) continue;
			const i = tileIndex(map, nx, ny);
			if (seen.has(i) || map.cells[i] === 'wall' || map.cells[i] === 'water') continue;
			seen.add(i);
			queue.push([nx, ny]);
		}
	}
	return seen;
}

export const DIRECTIONS: ReadonlyArray<[number, number]> = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];

export const isExit = (map: SneakMap, x: number) => x === map.width - 1;

/** Mutable state of one run: where the Dino and the crates are. */
export interface SneakState {
	x: number;
	y: number;
	crates: Set<number>;
}

export function initialSneakState(map: SneakMap): SneakState {
	return { x: map.start[0], y: map.start[1], crates: new Set(map.crates) };
}

/**
 * Tries to move the Dino one tile. Walking into a crate pushes it if the tile behind is free.
 * Returns false (and changes nothing) when the move is not allowed.
 */
export function trySneakStep(map: SneakMap, state: SneakState, dx: number, dy: number): boolean {
	if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
	const nx = state.x + dx,
		ny = state.y + dy;
	if (!inside(map, nx, ny)) return false;
	const i = tileIndex(map, nx, ny);
	if (map.cells[i] === 'wall' || map.cells[i] === 'water') return false;
	if (state.crates.has(i)) {
		const bx = nx + dx,
			by = ny + dy;
		if (!inside(map, bx, by)) return false;
		const b = tileIndex(map, bx, by);
		if (map.cells[b] !== 'floor' || state.crates.has(b)) return false;
		state.crates.delete(i);
		state.crates.add(b);
	}
	state.x = nx;
	state.y = ny;
	return true;
}

export const ticksToEnter = (map: SneakMap, x: number, y: number) =>
	map.cells[tileIndex(map, x, y)] === 'small' ? SNEAK_TICKS_PER_SMALL_TILE : SNEAK_TICKS_PER_TILE;

/** Position and facing of a guard after `tick` ticks of walking its route. */
export interface SneakGuardPose {
	x: number;
	y: number;
	/** Fractional position, for drawing. */
	fx: number;
	fy: number;
	dir: [number, number];
}

export function guardPose(path: SneakPathData, tick: number): SneakGuardPose {
	const pts = path.points;
	if (pts.length === 1) return { x: pts[0][0], y: pts[0][1], fx: pts[0][0], fy: pts[0][1], dir: [1, 0] };
	// Back-and-forth routes walk the points forward then backward.
	const seq = path.loop ? [...pts, pts[0]] : [...pts, ...pts.slice(0, -1).reverse()];
	const segments = seq.length - 1;
	const t = tick / SNEAK_GUARD_TICKS_PER_TILE;
	const k = Math.floor(t) % segments;
	const f = t - Math.floor(t);
	const [ax, ay] = seq[k];
	const [bx, by] = seq[k + 1];
	const dir: [number, number] = [Math.sign(bx - ax), Math.sign(by - ay)];
	const fx = ax + (bx - ax) * f,
		fy = ay + (by - ay) * f;
	return { x: Math.round(fx), y: Math.round(fy), fx, fy, dir: dir[0] || dir[1] ? dir : [1, 0] };
}

/**
 * Whether a guard standing at `pose` sees the Dino at (x, y): the Dino must be in front of it,
 * within SNEAK_VIEW_DISTANCE, inside its cone (SNEAK_VIEW_SLOPE), with no wall or
 * crate in between, and not hidden in a bush. Guards only look ahead, so the Dino can pass behind.
 */
export function guardSees(map: SneakMap, state: SneakState, pose: SneakGuardPose, x: number, y: number): boolean {
	if (map.cells[tileIndex(map, x, y)] === 'small') return false;
	const [dx, dy] = pose.dir;
	const rx = x - pose.x,
		ry = y - pose.y;
	const ahead = rx * dx + ry * dy;
	if (ahead < 0 || ahead > SNEAK_VIEW_DISTANCE) return false;
	const side = Math.abs(rx * dy - ry * dx);
	if (side > ahead * SNEAK_VIEW_SLOPE + 0.5) return false;
	return lineIsClear(map, state, pose.x, pose.y, x, y);
}

function lineIsClear(map: SneakMap, state: SneakState, x0: number, y0: number, x1: number, y1: number): boolean {
	const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
	for (let s = 1; s < steps; s++) {
		const x = Math.round(x0 + ((x1 - x0) * s) / steps);
		const y = Math.round(y0 + ((y1 - y0) * s) / steps);
		const i = tileIndex(map, x, y);
		if (map.cells[i] === 'wall' || state.crates.has(i)) return false;
	}
	return true;
}

/** One step of the Dino, started at `tick` (ticks counted from the start of the infiltration). */
export interface SneakMove {
	dx: number;
	dy: number;
	tick: number;
}

/** Where a run resumes: the start of the level, or the place of the last won fight. */
export interface SneakCheckpoint {
	x: number;
	y: number;
	tick: number;
	crates: number[];
	/** Guards already beaten in this run: they are gone. */
	deads: number[];
}

/** Ticks a guard must keep the Dino in sight before catching it: a short chance to run away. */
export const SNEAK_ALERT_TICKS = 18;
/** Longest run the server replays (30 minutes at 30 ticks a second). */
export const SNEAK_MAX_TICKS = 30 * 60 * 30;

export const initialCheckpoint = (map: SneakMap): SneakCheckpoint => ({
	x: map.start[0],
	y: map.start[1],
	tick: 0,
	crates: [...map.crates],
	deads: []
});

export type SneakEvent = { kind: 'caught'; guard: number } | { kind: 'exit' } | null;

/**
 * One infiltration run, tick by tick. The client plays it live; the server replays the moves the
 * client sends with the same code, so both agree on where the Dino is and on which guard saw it.
 */
export class SneakRun {
	readonly map: SneakMap;
	readonly state: SneakState;
	readonly deads: Set<number>;
	tick: number;
	/** Tick at which the Dino may start its next step. */
	readyAt: number;
	/** Per guard: how many ticks in a row it has seen the Dino. */
	readonly alert: number[];
	readonly moves: SneakMove[] = [];

	constructor(map: SneakMap, checkpoint: SneakCheckpoint) {
		this.map = map;
		this.state = { x: checkpoint.x, y: checkpoint.y, crates: new Set(checkpoint.crates) };
		this.deads = new Set(checkpoint.deads);
		this.tick = checkpoint.tick;
		this.readyAt = checkpoint.tick;
		this.alert = map.data.paths.map(() => 0);
	}

	guardPoses(): Array<SneakGuardPose | null> {
		return this.map.data.paths.map((p, g) => (this.deads.has(g) ? null : guardPose(p, this.tick)));
	}

	canMove() {
		return this.tick >= this.readyAt;
	}

	/** Starts a step now. Returns false if the Dino is still walking or the way is blocked. */
	move(dx: number, dy: number): boolean {
		if (!this.canMove()) return false;
		if (!trySneakStep(this.map, this.state, dx, dy)) return false;
		this.moves.push({ dx, dy, tick: this.tick });
		this.readyAt = this.tick + ticksToEnter(this.map, this.state.x, this.state.y);
		return true;
	}

	/** Ends the current tick: guards look around, then time moves on. */
	advance(): SneakEvent {
		if (isExit(this.map, this.state.x)) return { kind: 'exit' };
		const poses = this.guardPoses();
		for (const [g, pose] of poses.entries()) {
			if (!pose) continue;
			const close = pose.x === this.state.x && pose.y === this.state.y;
			if (close || guardSees(this.map, this.state, pose, this.state.x, this.state.y)) this.alert[g]++;
			else this.alert[g] = 0;
			if (close || this.alert[g] > SNEAK_ALERT_TICKS) return { kind: 'caught', guard: g };
		}
		this.tick++;
		return null;
	}

	checkpoint(): SneakCheckpoint {
		return {
			x: this.state.x,
			y: this.state.y,
			tick: this.tick,
			crates: [...this.state.crates],
			deads: [...this.deads]
		};
	}
}

/**
 * Replays the moves a client sent from a checkpoint. It stops at the first event (caught or exit)
 * or once every move is played. A move that is too early, blocked or out of order is refused.
 */
export function replaySneakRun(
	map: SneakMap,
	checkpoint: SneakCheckpoint,
	moves: SneakMove[],
	untilTick: number
): { ok: true; run: SneakRun; event: SneakEvent } | { ok: false; error: string } {
	const run = new SneakRun(map, checkpoint);
	if (untilTick > SNEAK_MAX_TICKS) return { ok: false, error: 'run too long' };
	let next = 0;
	while (run.tick <= untilTick) {
		while (next < moves.length && moves[next].tick === run.tick) {
			const m = moves[next];
			if (!run.move(m.dx, m.dy)) return { ok: false, error: `move ${next} refused` };
			next++;
		}
		if (next < moves.length && moves[next].tick < run.tick) return { ok: false, error: `move ${next} out of order` };
		const event = run.advance();
		if (event) return { ok: true, run, event };
	}
	if (next < moves.length) return { ok: false, error: 'moves after the end' };
	return { ok: true, run, event: null };
}
