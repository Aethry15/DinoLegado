import type { BendPart, Knot, PutPart } from '../cocodrino/body.ts';
import { distance, rotate, spread } from '../cocodrino/body.ts';
import { clamp, mix, radians, Spring } from '../motion.ts';
import type { Move, MoveName, Pose } from './moves.ts';
import { MOVES, POSE_KEYS, REST } from './moves.ts';

const { sin, cos, min, max, abs, sqrt, hypot, PI } = Math;

type Point = readonly [x: number, y: number];

/** Units of the drawing per pixel of the fight. */
const UNIT = 10;

/* ---------------------------------- Petals ---------------------------------- */

/** Around the back of the mouth: angle when open (0 goes back, negative goes up), where it grows, its size and how much it curls, in radians. */
const PETALS = [
	{ part: 'petalo_o1', piece: 'petalo_o', angle: -116, root: [-6, -20], size: 0.92, curl: 0.75 },
	{ part: 'petalo_o2', piece: 'petalo_o', angle: -80, root: [0, -20], size: 1.02, curl: 0.5 },
	{ part: 'petalo_o3', piece: 'petalo_o', angle: -44, root: [8, -10], size: 0.95, curl: 0.95 },
	{ part: 'petalo_o4', piece: 'petalo_o', angle: 58, root: [4, 14], size: 0.98, curl: -0.7 },
	{ part: 'petalo_o5', piece: 'petalo_o', angle: 96, root: [-6, 18], size: 0.86, curl: -0.45 },
	{ part: 'petalo_1', piece: 'petalo', angle: -64, root: [18, -34], size: 1, curl: 0.62 },
	{ part: 'petalo_2', piece: 'petalo_b', angle: -31, root: [28, -14], size: 0.98, curl: 0.85 },
	{ part: 'petalo_3', piece: 'petalo', angle: 2, root: [32, 4], size: 1.05, curl: 0.3 },
	{ part: 'petalo_4', piece: 'petalo_b', angle: 37, root: [26, 24], size: 0.94, curl: -0.72 },
	{ part: 'petalo_5', piece: 'petalo', angle: 74, root: [12, 36], size: 0.97, curl: -0.95 }
] as const;
/** Petals that fly off when it dies: which one, when (in seconds) and how it drifts. */
const SHED = [
	{ part: 'suelto_1', from: 'petalo_1', at: 0, drift: 74, sway: 2.6 },
	{ part: 'suelto_2', from: 'petalo_o2', at: 0.09, drift: 150, sway: 3.3 },
	{ part: 'suelto_3', from: 'petalo_4', at: 0.62, drift: -40, sway: 2.9 }
] as const;

/* ---------------------------------- Roots ---------------------------------- */

/** Where each root leaves the bulb, where it holds the ground, when it steps and whether it is behind. */
const ROOTS = [
	{ part: 'raiz_o1', piece: 'raiz_o', hip: [-46, -52], foot: [-262, -30], step: 0.2 },
	{ part: 'raiz_o2', piece: 'raiz_o', hip: [48, -52], foot: [212, -34], step: 0.7 },
	{ part: 'raiz_1', piece: 'raiz', hip: [-66, -44], foot: [-318, 6], step: 0.55 },
	{ part: 'raiz_2', piece: 'raiz', hip: [64, -44], foot: [336, 2], step: 0.05 },
	{ part: 'raiz_3', piece: 'raiz', hip: [-34, -26], foot: [-148, 36], step: 0.85 },
	{ part: 'raiz_4', piece: 'raiz', hip: [40, -26], foot: [204, 32], step: 0.38 }
] as const;
const ROOT_COLUMNS = 330;
const STRIDE = 92;
const STEP_RATE = 3.1;

/* ---------------------------------- Leaves ---------------------------------- */

const LEAVES = [
	{ part: 'hoja_o', piece: 'hoja_o', at: [26, -84], angle: -58, curl: 1.15, side: 1 },
	{ part: 'hoja_1', piece: 'hoja', at: [44, -78], angle: -30, curl: 0.72, side: 1 },
	{ part: 'hoja_2', piece: 'hoja', at: [-44, -78], angle: 219, curl: -0.95, side: -1 }
] as const;

const PETAL_COLUMNS = 312;
const LEAF_COLUMNS = 360;

/** Threads that curl on themselves: height on the stem, angle, turns of the tip and size. */
const TENDRILS = [
	{ part: 'zarcillo_1', at: 0.7, side: 1, angle: -64, curl: 7.4, size: 0.8 },
	{ part: 'zarcillo_2', at: 0.3, side: -1, angle: 228, curl: -8.2, size: 0.92 },
	{ part: 'zarcillo_3', at: 0.2, side: 1, angle: -28, curl: -7, size: 0.66 }
] as const;
const TENDRIL_COLUMNS = 300;

/* ---------------------------------- Vines ---------------------------------- */

const VINE_JOINTS = 16;
const VINE_COLUMNS = 660;
const VINE_STEP = VINE_COLUMNS / VINE_JOINTS;
/** Height on the stem where they are tied and side to which they fall. */
const VINES = [
	{ part: 'liana_o', at: 0.6, side: 1, ground: -34, delay: 0.4 },
	{ part: 'liana', at: 0.5, side: -1, ground: -14, delay: 0 }
] as const;

const CRACKS = ['chasquido_r', 'chasquido_a', 'chasquido_b'] as const;

/** Every part of the body and the drawing it uses (`pieces.json`), from the back to the front. */
export const PARTS: readonly [part: string, piece: string][] = [
	['liana_o', 'liana_o'],
	['hoja_o', 'hoja_o'],
	...ROOTS.map(({ part, piece }): [string, string] => [part, piece]),
	['hoja_1', 'hoja'],
	['hoja_2', 'hoja'],
	['zarcillo_1', 'zarcillo'],
	['zarcillo_3', 'zarcillo'],
	['tallo', 'tallo'],
	['zarcillo_2', 'zarcillo'],
	['bulbo', 'bulbo'],
	...PETALS.slice(0, 5).map(({ part, piece }): [string, string] => [part, piece]),
	['garganta', 'garganta'],
	['paladar', 'paladar'],
	['suelo', 'suelo'],
	['lengua', 'lengua'],
	['quijada_i', 'quijada_i'],
	['quijada_s', 'quijada_s'],
	...PETALS.slice(5).map(({ part, piece }): [string, string] => [part, piece]),
	['caliz', 'caliz'],
	['liana', 'liana'],
	...SHED.map(({ part }): [string, string] => [part, 'petalo_suelto']),
	...CRACKS.map((crack): [string, string] => [crack, crack])
];

/* ---------------------------------- Stem ---------------------------------- */

const STEM_LENGTH = 640;
const STEM_FOOT = -92;
const STEM_KNOTS = 26;
/** The flower is a bit smaller than drawn. */
const FLOWER = 0.88;
/** Where the stem enters the flower, from the hinge of the mouth. */
const NAPE: Point = [58, 16];

/* ---------------------------------- Life ---------------------------------- */

/** Seconds it takes to leave the previous pose. */
const BLEND: Partial<Record<MoveName, number>> = { hit: 0.07, dead: 0.08, bite: 0.2, whip: 0.2, big: 0.2, jump: 0.14 };
const DEFAULT_BLEND = 0.34;
const PHYSICS_STEP = 0.006;

const smooth = (t: number) => {
	const u = max(0, min(1, t));
	return u * u * (3 - 2 * u);
};

/** A line that turns as `shape` says along it, from 0 to 1. What would go through the ground lies on it. */
function curledLine(
	from: Point,
	shape: (along: number) => number,
	size: number,
	columns: number,
	count: number,
	ground: number,
	side: number
): Knot[] {
	const step = (columns * size) / count;
	let [x, y] = from;
	const line: Knot[] = [[x, y, 0]];
	for (let i = 1; i <= count; i++) {
		const angle = shape((i - 0.5) / count);
		const [dx, dy] = [step * cos(angle), step * sin(angle)];
		const under = smooth((y + dy - ground + 40) / 40);
		const flat = max(0, min(dy, ground - y));
		const low = y + dy > ground - 40 && dy > 0 ? mix(dy, flat, under) : dy;
		// On the ground it goes on to its side; without a side, to where it was going.
		const heading = side || (dx / (abs(dx) + step * 0.2)) * 1.2;
		x += low === dy ? dx : mix(dx, heading * sqrt(max(0, step * step - low * low)), under);
		y += low;
		line.push([x, y, (columns * i) / count]);
	}
	return line;
}

/** The body at every instant: pose of the current move, blended with the previous one, plus what follows it. */
export class PacificaBody {
	frame = 0;
	private move: MoveName = 'stand';
	private pose: Pose = { ...REST };
	private speed: Pose | null = null;
	private blend: { offset: Pose; push: Pose; time: number; length: number } | null = null;
	private before: Pose = { ...REST };
	private readonly foot = { x: new Spring(46, 0.9), y: new Spring(46, 0.8) };
	private readonly flower = { x: new Spring(48, 0.74), y: new Spring(46, 0.7) };
	private readonly lean = new Spring(34, 0.6);
	private readonly neck = new Spring(38, 0.62);
	private readonly head = new Spring(42, 0.58);
	private readonly jaw = new Spring(62, 0.5);
	private readonly petals = PETALS.map((_, i) => new Spring(24 + ((i * 5) % 7), 0.34));
	private readonly tendrils = TENDRILS.map((_, i) => new Spring(13 + i * 3, 0.22));
	private readonly petalTips = PETALS.map((_, i) => new Spring(17 + ((i * 3) % 5), 0.28));
	private readonly leaves = LEAVES.map((_, i) => new Spring(17 + i * 2.3, 0.3));
	/** The tips are looser: they arrive late and faster, as a whip does. */
	private readonly vines = VINES.map(() =>
		Array.from(
			{ length: VINE_JOINTS },
			(_, i) => new Spring(mix(52, 25, (i / (VINE_JOINTS - 1)) ** 0.8), mix(0.8, 0.5, i / VINE_JOINTS))
		)
	);
	private time = 0;
	private steps = 0;
	private shedding = -1;
	private readonly fallen: ({ x: number; y: number; turn: number } | null)[] = SHED.map(() => null);
	/** Where the vine cracked: the mark stays there. */
	private cracked: Point | null = null;

	constructor() {
		// Lets the vines settle before the first drawing.
		for (let i = 0; i <= 90; i++) this.advance(0, 0.016);
	}

	change(move: MoveName) {
		if (move === this.move) return;
		const start = MOVES[move].pose(0);
		const next = MOVES[move].pose(0.4);
		const offset = { ...REST };
		const push = { ...REST };
		for (const key of POSE_KEYS) {
			offset[key] = this.pose[key] - start[key];
			push[key] = (this.speed?.[key] ?? 0) - (next[key] - start[key]) / 0.01;
		}
		this.blend = { offset, push, time: 0, length: BLEND[move] ?? DEFAULT_BLEND };
		this.move = move;
		this.shedding = -1;
		this.fallen.fill(null);
	}

	advance(frame: number, elapsed: number) {
		const dt = min(elapsed, 0.05);
		this.frame = frame;
		const pose = MOVES[this.move].pose(frame);
		this.blendInto(pose, dt);
		if (dt > 0.001) {
			const speed = { ...REST };
			for (const key of POSE_KEYS) speed[key] = (pose[key] - this.pose[key]) / dt;
			this.speed = speed;
		}
		this.pose = pose;
		const before = this.before;
		const steps = max(1, Math.ceil(dt / PHYSICS_STEP));
		for (let s = 1; s <= steps; s++) {
			const now = { ...pose };
			for (const key of POSE_KEYS) now[key] = mix(before[key], pose[key], s / steps);
			this.live(now, dt / steps);
		}
		this.before = { ...pose };
		const { shed }: Move = MOVES[this.move];
		if (shed !== undefined && frame >= shed) this.dropPetals(dt);
	}

	/** Leaves the previous move with the speed it had, so that nothing stops short. */
	private blendInto(pose: Pose, dt: number) {
		const { blend } = this;
		if (!blend) return;
		blend.time += dt;
		if (blend.time >= blend.length) return;
		const u = blend.time / blend.length;
		const rest = (2 * u - 3) * u * u + 1;
		const drift = blend.length * u * (1 - u) * (1 - u);
		for (const key of POSE_KEYS) {
			const limit = abs(blend.offset[key]) * 1.2;
			pose[key] += blend.offset[key] * rest + clamp(blend.push[key] * drift, limit);
		}
	}

	private live(pose: Pose, dt: number) {
		const { foot, flower, lean, neck, head, jaw } = this;
		this.time += dt;
		this.steps += dt * STEP_RATE * pose.crawl;
		foot.x.step(pose.x, dt);
		foot.y.step(pose.y, dt);
		flower.x.step(pose.flowerX, dt);
		flower.y.step(pose.flowerY, dt);
		lean.step(radians(pose.lean), dt);
		neck.step(radians(pose.neck), dt);
		head.step(radians(pose.head), dt);
		jaw.step(pose.jaw, dt);
		if (jaw.value! < 0) {
			jaw.value = 0;
			jaw.speed *= -0.25;
		}

		const turn = head.value!;
		PETALS.forEach(({ angle, curl }, i) => {
			const open = radians(angle * pose.petals);
			// They hang: each one looks for the ground, the more the lower.
			const down = sin(PI / 2 - (turn + open)) * pose.droop * 0.75;
			// The air pushes them when the flower moves.
			const world = turn + open;
			const wind = clamp(
				(flower.x.speed * sin(world) - flower.y.speed * cos(world)) * 0.00022 - head.speed * 0.045,
				0.5
			);
			const flutter = 0.025 * (1 - pose.flat) * sin(this.time * (3.1 + (i % 3) * 0.5) + i * 1.9);
			this.petals[i]!.step(open + down + wind + flutter, dt);
			// The tips turn back, and forward when the flower closes on something.
			this.petalTips[i]!.step(curl * (1.9 - pose.petals) + down * 0.9 + wind * 1.7 + flutter * 2.4, dt);
		});
		LEAVES.forEach(({ side }, i) => {
			const sway = 0.03 * (1 - pose.flat) * sin(this.time * (1.7 + i * 0.3) + i * 2);
			const push = clamp((flower.x.speed * 0.00016 + foot.x.speed * 0.0008) * -side, 0.3);
			this.leaves[i]!.step(-side * radians(pose.leaves) + push + sway, dt);
		});
		TENDRILS.forEach((_, i) => {
			const push = clamp(flower.x.speed * 0.0005 + foot.x.speed * 0.001, 0.6);
			this.tendrils[i]!.step(-push + 0.09 * (1 - pose.flat) * sin(this.time * (1.9 + i * 0.4) + i * 2), dt);
		});
		VINES.forEach(({ side, delay }, v) => {
			const [root, bend, tip] =
				side < 0 ? [pose.nearRoot, pose.nearBend, pose.nearTip] : [pose.farRoot, pose.farBend, pose.farTip];
			this.vines[v]!.forEach((joint, i) => {
				const along = i / (VINE_JOINTS - 1);
				const ripple = 3.4 * along * (1 - pose.flat) * sin(this.time * 2.3 - along * 3.4 + delay * 7);
				joint.step(radians(root + bend * smooth(along / 0.62) + tip * smooth((along - 0.45) / 0.55) + ripple), dt);
			});
		});
	}

	private dropPetals(dt: number) {
		if (this.shedding < 0) this.shedding = 0;
		else this.shedding += dt;
		SHED.forEach(({ from, at, drift, sway }, i) => {
			if (this.shedding < at) return;
			let petal = this.fallen[i];
			if (!petal) {
				const which = PETALS.findIndex(({ part }) => part === from);
				const [x, y] = this.onFlower(...PETALS[which]!.root);
				const angle = this.head.value! + this.petals[which]!.value!;
				petal = this.fallen[i] = { x: x + 170 * cos(angle), y: y + 170 * sin(angle), turn: angle };
			}
			const ground = -10 + i * 14;
			if (petal.y >= ground) return;
			// Falls as petals do: from side to side.
			const swing = sin(this.shedding * sway * 2 + i);
			petal.x += (drift + 210 * swing) * dt;
			petal.y = min(ground, petal.y + (330 + 130 * abs(swing)) * dt);
			const near = smooth((ground - petal.y) / 120);
			petal.turn += (mix(0, 0.65 * swing, near) - petal.turn) * min(1, dt * 7);
		});
	}

	/** Point of the flower, given from the hinge of its mouth. */
	private onFlower(x: number, y: number): Point {
		const [dx, dy] = rotate(x * FLOWER, y * FLOWER, this.head.value!);
		return [this.flower.x.value! + dx, this.flower.y.value! + dy];
	}

	/** Places every part of `PARTS`: `putPart` and `bendPart` for the ones that show, `hide` for the others. */
	draw(putPart: PutPart, bendPart: BendPart, hide: (part: string) => void) {
		const put = (part: string, [x, y]: Point, angle: number, scaleX = 1, scaleY = scaleX, alpha = 1) =>
			putPart(part, x / UNIT, y / UNIT, angle, scaleX, scaleY, alpha);
		const bendAlong = (part: string, line: readonly Knot[], thickness: number) =>
			bendPart(
				part,
				line.map(([x, y, column]): Knot => [x / UNIT, y / UNIT, column / UNIT]),
				thickness
			);

		this.drawFoot(put, bendAlong);
		const stem = this.stemLine();
		const stretch = stem.length ? this.stemLength / STEM_LENGTH : 1;
		bendAlong('tallo', stem, clamp(1 / sqrt(stretch), 1.12));
		TENDRILS.forEach(({ part, at, side, angle, curl, size }, i) => {
			const [x, y] = stem[Math.round(at * (stem.length - 1))]!;
			const sway = this.tendrils[i]!.value!;
			const limp = this.pose.flat * side * 0.7;
			const shape = (t: number) => radians(angle) + limp + sway * (0.4 + t) + (curl + sway * 2) * t ** 2.3;
			bendAlong(part, curledLine([x + side * 12, y], shape, size, TENDRIL_COLUMNS, 26, -8, side), size);
		});
		const tips = VINES.map((vine, v) => {
			const line = this.vineLine(v, stem);
			bendAlong(vine.part, line, 1);
			return line[line.length - 1]!;
		});
		this.drawFlower(put, bendAlong, hide);

		SHED.forEach(({ part }, i) => {
			const petal = this.fallen[i];
			if (petal) put(part, [petal.x, petal.y], petal.turn);
			else hide(part);
		});

		const move: Move = MOVES[this.move];
		const crack = move.crack?.(this.frame);
		if (crack == null) this.cracked = null;
		const shown = crack == null ? null : CRACKS[crack < 0.34 ? 0 : crack < 0.67 ? 1 : 2];
		for (const part of CRACKS) {
			if (crack == null || part !== shown) {
				hide(part);
				continue;
			}
			const [x, y] = tips[1]!;
			this.cracked ??= [x, y];
			put(part, this.cracked, 0, 1 + 0.4 * crack, undefined, part === 'chasquido_b' ? 1 - (crack - 0.67) * 2 : 1);
		}
	}

	private drawFoot(
		put: (part: string, at: Point, turn: number, scaleX?: number, scaleY?: number) => void,
		bendAlong: (part: string, line: readonly Knot[], thickness: number) => void
	) {
		const { crawl, loose, flat } = this.pose;
		const [x, y] = [this.foot.x.value!, this.foot.y.value!];
		for (const { part, hip, foot, step } of ROOTS) {
			const phase = (((this.steps + step) % 1) + 1) % 1;
			// Two thirds of the time it pulls; then it lifts and goes to the front.
			const lifted = phase > 0.66;
			const go = lifted ? smooth((phase - 0.66) / 0.34) : 0;
			const stride = crawl * STRIDE * (lifted ? 0.5 - go : phase / 0.66 - 0.5);
			const lift = crawl * (lifted ? 74 * sin(PI * ((phase - 0.66) / 0.34)) : 0) + loose * 46;
			const from: Point = [x + hip[0], y + hip[1] + flat * 12];
			const to: Point = [foot[0] * (1 + 0.05 * flat) + x * 0.25 + stride, foot[1] - lift];
			const knee: Point = [
				mix(from[0], to[0], 0.52),
				min(from[1], to[1]) - 46 * (1 - 0.65 * flat) - lift * 0.55 + 6 * sin(this.time * 1.6 + step * 9) * (1 - flat)
			];
			const line: Knot[] = [];
			for (let i = 0; i <= 14; i++) {
				const t = i / 14;
				const u = 1 - t;
				const at = (k: 0 | 1) => u * u * from[k] + 2 * u * t * knee[k] + t * t * to[k];
				// Crooked, each one its own way.
				const twist = 9 * sin(t * 7 + step * 11) * sin(PI * t);
				line.push([at(0) + twist * 0.5, at(1) + twist, ROOT_COLUMNS * t]);
			}
			// The ones of the front go to the left: their back stays up.
			bendAlong(part, line, hip[0] < 0 ? -1 : 1);
		}
		LEAVES.forEach(({ part, at, angle, curl, side }, i) => {
			const lift = this.leaves[i]!.value!;
			const start = radians(angle) + lift + this.lean.value! * 0.12;
			const shape = (t: number) => start + (curl + lift * 0.8) * smooth(t * 1.1);
			bendAlong(part, curledLine([x + at[0], y + at[1]], shape, 0.94, LEAF_COLUMNS, 12, -12, side), side * 0.94);
		});
		const tilt = clamp(this.lean.value! * 0.1 + this.foot.x.speed * 0.0002, 0.16);
		put('bulbo', [x, y], tilt, 1 + 0.04 * flat, 1 - 0.07 * flat);
	}

	private stemLength = STEM_LENGTH;
	private attacks = 0;

	nextAttack(): MoveName {
		return this.attacks++ % 2 ? 'whip' : 'bite';
	}

	/** From the bulb to the flower, leaving and arriving in the directions of the pose. */
	private stemLine(): Knot[] {
		const from: Point = [this.foot.x.value! + this.lean.value! * 14, this.foot.y.value! + STEM_FOOT];
		const to = this.onFlower(...NAPE);
		const [lean, neck] = [this.lean.value!, this.neck.value!];
		const pull = mix(distance(from, to), STEM_LENGTH, 0.6) * 1.3;
		const line: Point[] = [];
		for (let i = 0; i <= STEM_KNOTS * 2; i++) {
			const t = i / (STEM_KNOTS * 2);
			const [t2, t3] = [t * t, t * t * t];
			const h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2] as const;
			const x = h[0] * from[0] + h[1] * pull * sin(lean) + h[2] * to[0] + h[3] * pull * sin(neck);
			const y = h[0] * from[1] - h[1] * pull * cos(lean) + h[2] * to[1] - h[3] * pull * cos(neck);
			line.push([x, min(-34, y)]);
		}
		this.stemLength = line.reduce(
			(sum, p, i) => (i ? sum + hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) : 0),
			0
		);
		const even = spread(line, STEM_KNOTS);
		return even.map(([x, y], i): Knot => [x, y, (STEM_LENGTH * i) / (even.length - 1)]);
	}

	/** A chain from the stem: it never goes through the ground, it lies on it. */
	private vineLine(v: number, stem: readonly Knot[]): Knot[] {
		const { at, side, ground } = VINES[v]!;
		const reach = side < 0 ? this.pose.nearReach : this.pose.farReach;
		const [rootX, rootY] = stem[Math.round(at * (stem.length - 1))]!;
		const step = VINE_STEP * reach;
		let point: Point = [rootX - side * 16, min(rootY, ground - 30)];
		const knots: Knot[] = [[point[0], point[1], 0]];
		this.vines[v]!.forEach((joint, i) => {
			const angle = joint.value!;
			let [x, y] = [point[0] + step * cos(angle), point[1] + step * sin(angle)];
			if (y > ground) {
				const dy = clamp(ground - point[1], step * 0.97);
				y = point[1] + dy;
				x = point[0] + side * sqrt(step * step - dy * dy);
			}
			point = [x, y];
			knots.push([x, y, VINE_STEP * (i + 1)]);
		});
		let line = spread(knots, 36);
		for (let pass = 0; pass < 14; pass++) {
			line = line.map((knot, i) => {
				const [before, after] = [line[i - 1], line[i + 1]];
				if (!before || !after) return knot;
				return [0, 1, 2].map(k => (before[k]! + 2 * knot[k]! + after[k]!) / 4) as unknown as Knot;
			});
		}
		const [c, d] = [line[line.length - 2]!, line[line.length - 1]!];
		const end = distance(c, d) || 1;
		line.push([d[0] + ((d[0] - c[0]) / end) * 30, d[1] + ((d[1] - c[1]) / end) * 30, VINE_COLUMNS + 30]);
		return line;
	}

	private drawFlower(
		place: (part: string, at: Point, turn: number, scaleX?: number, scaleY?: number) => void,
		bendAlong: (part: string, line: readonly Knot[], thickness: number) => void,
		hide: (part: string) => void
	) {
		const put = (part: string, at: Point, angle: number, scaleX = 1, scaleY = scaleX) =>
			place(part, at, angle, scaleX * FLOWER, scaleY * FLOWER);
		const turn = this.head.value!;
		const hinge = this.onFlower(0, 0);
		const open = this.jaw.value!;
		const upper = turn + radians(3 + 15 * open);
		const lower = turn - radians(47 * open - 5);
		put('garganta', hinge, turn - radians(14 * open), 1, 0.45 + 0.6 * open);
		put('paladar', hinge, upper);
		put('suelo', hinge, lower);
		if (open > 0.2) {
			const taste = sin(this.time * 5.2);
			const out = smooth((open - 0.2) / 0.5);
			put('lengua', this.onFlower(-26, 16), lower + PI + radians(8 + 5 * taste + 6 * open), 0.35 + 0.75 * out, -0.75);
		} else hide('lengua');
		put('quijada_i', hinge, lower);
		put('quijada_s', hinge, upper);
		PETALS.forEach(({ part, root, size }, i) => {
			const gone = SHED.findIndex(({ from }) => from === part);
			if (gone >= 0 && this.fallen[gone]) hide(part);
			else {
				const start = turn + this.petals[i]!.value!;
				const tip = this.petalTips[i]!.value!;
				const shape = (t: number) => start - tip * 0.22 + tip * 1.25 * t * t;
				const scale = size * FLOWER;
				bendAlong(part, curledLine(this.onFlower(...root), shape, scale, PETAL_COLUMNS, 10, -9, 0), scale);
			}
		});
		put('caliz', hinge, turn);
	}
}
