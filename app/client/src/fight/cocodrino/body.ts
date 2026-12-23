import { clamp, mix, radians, Spring } from '../motion.ts';
import type { Eye, Move, MoveName, Pose, TailShape } from './moves.ts';
import { MOVES, POSE_KEYS, REST } from './moves.ts';

const { sin, cos, tan, atan2, hypot, acos, min, max, sqrt, abs, exp, PI } = Math;

type Point = readonly [x: number, y: number];
type Joints = readonly [from: Point, middle: Point, to: Point];
/** Point of the line a drawing is bent along, and the column of the drawing that falls there. */
export type Knot = readonly [x: number, y: number, column: number];

/** Units of the drawing per pixel of the fight. */
const UNIT = 10;

/* ---------------------------------- Parts ---------------------------------- */

const EYES: readonly Eye[] = ['normal', 'furia', 'parpadeo', 'golpe', 'vencido'];
const BITES = ['corte_r', 'corte_a', 'corte_b'] as const;

/** Every part of the body and the drawing it uses (`pieces.json`), from the back to the front. */
export const PARTS: readonly [part: string, piece: string][] = [
	['trasera_o', 'trasera_o'],
	['pie_tl', 'pie_o'],
	['delantera_o', 'delantera_o'],
	['pie_dl', 'pie_o'],
	['cuerpo', 'cuerpo'],
	['paladar', 'paladar'],
	['boca', 'boca'],
	['mandibula', 'mandibula'],
	['delantera', 'delantera'],
	['pie_dc', 'pie'],
	['trasera', 'trasera'],
	['pie_tc', 'pie'],
	['craneo', 'craneo'],
	['colmillo', 'colmillo'],
	...EYES.map((eye): [string, string] => [`ojo_${eye}`, `ojo_${eye}`]),
	['nenufar', 'nenufar'],
	...BITES.map((bite): [string, string] => [bite, bite])
];

/* ---------------------------------- Tail ---------------------------------- */

const TAIL_PARTS = 16;
const TAIL_LENGTH = 640;
const TAIL_STEP = TAIL_LENGTH / TAIL_PARTS;
/** Columns of the drawing of the body where the shoulders and the hips are. */
const SHOULDER_COLUMN = 95;
const HIP_COLUMN = 300;

/** Turn of each part from the previous one, in degrees: with all of them at 0 the tail goes straight back. */
const TAIL: Record<TailShape, readonly number[]> = {
	calma: [7, 7, 7, 5, 3, 1, -1, -3, -5, -6, -7, -8, -8, -8, -7, -6],
	paso: [12, 11, 9, 6, 2, -2, -6, -9, -11, -12, -12, -11, -9, -7, -5, -3],
	carrera: [0, 0, -1, -2, -2, -2, -2, -1, 0, 1, 2, 2, 2, 2, 2, 2],
	alta: [-22, -20, -16, -10, -4, 3, 8, 11, 12, 12, 11, 9, 7, 5, 4, 3],
	suelo: [16, 8, 3, -2, -6, -7, -5, -3, -2, -2, -3, -4, -5, -6, -7, -8]
};
/** How wide and how fast it waves, and how soon it takes the shape. */
const TAIL_LIFE: Record<TailShape, { sway: number; speed: number; settle: number }> = {
	calma: { sway: 4.2, speed: 3.4, settle: 6 },
	paso: { sway: 4.6, speed: 6.5, settle: 6 },
	carrera: { sway: 5.2, speed: 13, settle: 6 },
	alta: { sway: 4.2, speed: 3.4, settle: 6 },
	suelo: { sway: 0.4, speed: 3.4, settle: 12 }
};
const TAIL_TOP_SPEED = 2600;

/* ---------------------------------- Bones ---------------------------------- */

export const rotate = (x: number, y: number, angle: number): Point => [
	x * cos(angle) - y * sin(angle),
	x * sin(angle) + y * cos(angle)
];
export const distance = (a: readonly number[], b: readonly number[]) => hypot(b[0]! - a[0]!, b[1]! - a[1]!);

/** Shoulder, elbow and hand (or hip, knee and foot) for a hand at `to`; `side` is where the elbow points. */
function limb(from: Point, to: Point, upper: number, lower: number, side: 1 | -1): Joints {
	const reach = hypot(to[0] - from[0], to[1] - from[1]);
	const needed = reach / (upper + lower - 1);
	if (needed > 1) {
		const stretch = min(1.22, needed);
		upper *= stretch;
		lower *= stretch;
	}
	const d = max(abs(upper - lower) + 3, min(upper + lower - 1, reach));
	const straight = atan2(to[1] - from[1], to[0] - from[0]);
	const angle = straight + side * acos(max(-1, min(1, (upper * upper + d * d - lower * lower) / (2 * upper * d))));
	return [
		from,
		[from[0] + upper * cos(angle), from[1] + upper * sin(angle)],
		[from[0] + d * cos(straight), from[1] + d * sin(straight)]
	];
}

function skeleton(pose: Pose) {
	const whole = radians(pose.gr);
	const place = (x: number, y: number): Point => {
		const [dx, dy] = rotate(x - 50, y + 150, whole);
		return [50 + dx + pose.gx, -150 + dy + pose.gy];
	};
	const back = atan2(pose.hy - pose.sy, pose.hx - pose.sx);
	const from = (x: number, y: number, dx: number, dy: number): Point => {
		const [rx, ry] = rotate(dx, dy, back);
		return [x + rx, y + ry];
	};
	const joints = (start: Point, x: number, y: number, upper: number, lower: number, side: 1 | -1) => {
		const [a, b, c] = limb(start, [x, y], upper, lower, side);
		return [place(...a), place(...b), place(...c)] as const;
	};
	const { sx, sy, hx, hy } = pose;
	return {
		place,
		shoulders: place(sx, sy),
		hips: place(hx, hy),
		nape: place(pose.nx, pose.ny),
		back: back + whole,
		arch: pose.ar,
		head: radians(pose.hr) + whole,
		mouth: radians(max(0, pose.jw)),
		nearArm: joints(from(sx, sy, 0, 14), pose.ax, pose.ay, 70, 66, 1),
		farArm: joints(from(sx, sy, 24, 8), pose.bx, pose.by, 70, 66, 1),
		nearLeg: joints(from(hx, hy, 4, 4), pose.cx, pose.cy, 84, 78, -1),
		farLeg: joints(from(hx, hy, 34, 0), pose.dx, pose.dy, 84, 78, -1),
		nearHand: radians(pose.aa) + whole,
		farHand: radians(pose.ba) + whole,
		nearFoot: radians(pose.ca) + whole,
		farFoot: radians(pose.da) + whole
	};
}
type Skeleton = ReturnType<typeof skeleton>;

/* ---------------------------------- Curves ---------------------------------- */

/** Same line with `count` stretches of the same length. */
export function spread<T extends readonly number[]>(path: readonly T[], count: number): T[] {
	const reach = [0];
	for (let i = 1; i < path.length; i++) reach[i] = reach[i - 1]! + distance(path[i - 1]!, path[i]!);
	const total = reach[reach.length - 1]!;
	let i = 0;
	return Array.from({ length: count + 1 }, (_, k) => {
		const goal = (total * k) / count;
		while (i < reach.length - 2 && reach[i + 1]! < goal) i++;
		const t = (goal - reach[i]!) / (reach[i + 1]! - reach[i]! || 1);
		return path[i]!.map((value, axis) => mix(value, path[i + 1]![axis]!, t)) as unknown as T;
	});
}

/** A limb as a line with a round elbow, of `radius` at most. */
function bend([a, b, c]: Joints, count: number, radius: number): Point[] {
	const [first, second] = [distance(a, b), distance(b, c)];
	const k = min(radius, first * 0.85, second * 0.85);
	const p: Point = [b[0] + ((a[0] - b[0]) * k) / first, b[1] + ((a[1] - b[1]) * k) / first];
	const q: Point = [b[0] + ((c[0] - b[0]) * k) / second, b[1] + ((c[1] - b[1]) * k) / second];
	const path: Point[] = [a];
	for (let i = 0; i <= 10; i++) {
		const t = i / 10;
		const u = 1 - t;
		path.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]);
	}
	path.push(c);
	return spread(path, count);
}

/** Smooth line through the knots, also when they are at uneven distances. */
function spine(knots: readonly Knot[]): Knot[] {
	const last = knots.length - 1;
	const path: Knot[] = [];
	for (let i = 0; i < last; i++) {
		const [a, b, c, d] = [knots[max(0, i - 1)]!, knots[i]!, knots[i + 1]!, knots[min(last, i + 2)]!];
		const width = c[2] - b[2];
		const detail = i < 4 ? 7 : 3;
		for (let j = 0; j < detail; j++) {
			const t = j / detail;
			const t2 = t * t;
			const t3 = t2 * t;
			const at = (axis: 0 | 1) =>
				(2 * t3 - 3 * t2 + 1) * b[axis] +
				(((t3 - 2 * t2 + t) * (c[axis] - a[axis])) / (c[2] - a[2] || 1)) * width +
				(3 * t2 - 2 * t3) * c[axis] +
				(((t3 - t2) * (d[axis] - b[axis])) / (d[2] - b[2] || 1)) * width;
			path.push([at(0), at(1), b[2] + width * t]);
		}
	}
	path.push(knots[last]!);
	let line = spread(path, 84);
	for (let pass = 0; pass < 7; pass++) {
		line = line.map((knot, i) => {
			const [before, after] = [line[i - 1], line[i + 1]];
			if (!before || !after) return knot;
			return [0, 1, 2].map(k => (before[k]! + 2 * knot[k]! + after[k]!) / 4) as unknown as Knot;
		});
	}
	return line;
}

/* ---------------------------------- Life ---------------------------------- */

/** Seconds it takes to leave the previous pose. */
const BLEND: Partial<Record<MoveName, number>> = {
	hit: 0.08,
	dead: 0.1,
	attack: 0.13,
	big: 0.15,
	land: 0.09,
	jump: 0.14
};
const DEFAULT_BLEND = 0.26;
/** Longest the shoulders and the hips may lag behind the pose. */
const BACK_LAG = 26;
const PHYSICS_STEP = 0.006;
/** When it falls, the lily pad comes off its head at this frame and slides to the ground. */
const LILY_FALL = { frame: 23.5, length: 13, x: -52, y: 10 };

export type PutPart = (
	part: string,
	x: number,
	y: number,
	rotation: number,
	scaleX: number,
	scaleY: number,
	alpha: number
) => void;
/** Bends a drawing along a line. `thickness` is negative when the drawing goes on its other side. */
export type BendPart = (part: string, line: readonly Knot[], thickness: number) => void;

/** The body at every instant: pose of the current move, blended with the previous one, plus what follows it. */
export class CocodrinoBody {
	frame = 0;
	private move: MoveName = 'stand';
	private pose: Pose = { ...REST };
	private speed: Pose | null = null;
	private blend: { offset: Pose; push: Pose; time: number; length: number } | null = null;
	private bones: Skeleton | null = null;
	private readonly back = {
		sx: new Spring(62, 0.72),
		sy: new Spring(48, 0.5),
		hx: new Spring(62, 0.72),
		hy: new Spring(48, 0.5)
	};
	private readonly backGoal: { sx?: number; sy?: number; hx?: number; hy?: number } = {};
	private readonly head = {
		x: new Spring(40, 0.7),
		y: new Spring(38, 0.62),
		turn: new Spring(34, 0.55),
		mouth: new Spring(46, 0.6)
	};
	private readonly lily = new Spring(19, 0.24);
	/** Where the lily pad was when it came off. */
	private lilyFrom: readonly [x: number, y: number, turn: number] | null = null;
	private phase = 0;
	private waveSpeed = TAIL_LIFE.calma.speed;
	private readonly tailTurns = [...TAIL.calma];
	private tail: [x: number, y: number, vx: number, vy: number][] | null = null;

	constructor() {
		// Lets the tail settle before the first drawing.
		for (let i = 0; i <= 60; i++) this.advance(0, 0.016);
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
	}

	advance(frame: number, elapsed: number) {
		const dt = min(elapsed, 0.05);
		this.frame = frame;
		const move: Move = MOVES[this.move];
		const pose = move.pose(frame);
		this.blendInto(pose, dt);
		if (dt > 0.001) {
			const speed = { ...REST };
			for (const key of POSE_KEYS) speed[key] = (pose[key] - this.pose[key]) / dt;
			this.speed = speed;
		}
		this.pose = { ...pose };

		const steps = max(1, Math.ceil(dt / PHYSICS_STEP));
		for (const key of ['sx', 'sy', 'hx', 'hy'] as const) {
			const spring = this.back[key];
			const goal = pose[key];
			const before = this.backGoal[key] ?? goal;
			for (let s = 1; s <= steps; s++) spring.step(mix(before, goal, s / steps), dt / steps);
			this.backGoal[key] = goal;
			spring.value = goal + clamp(spring.value! - goal, BACK_LAG);
			pose[key] = spring.value;
		}

		const bones = skeleton(pose);
		const before = this.bones ?? bones;
		this.bones = bones;
		const shape = move.tail(frame);
		for (let s = 1; s <= steps; s++) {
			const u = s / steps;
			const between = (a: Point, b: Point): Point => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
			this.moveHead(
				between(before.nape, bones.nape),
				mix(before.head, bones.head, u),
				mix(before.mouth, bones.mouth, u),
				dt / steps
			);
			this.moveTail(shape, between(before.hips, bones.hips), mix(before.back, bones.back, u), dt / steps);
		}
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
			const limit = abs(blend.offset[key]) * 1.2 + (key === 'ap' ? 0.02 : 6);
			pose[key] += blend.offset[key] * rest + clamp(blend.push[key] * drift, limit);
		}
	}

	private moveHead([x, y]: Point, turn: number, opening: number, dt: number) {
		const { head } = this;
		head.x.step(x, dt);
		head.y.step(y, dt);
		head.turn.step(turn, dt);
		if (head.mouth.step(opening, dt) < 0) {
			head.mouth.value = 0;
			head.mouth.speed *= -0.25;
		}
		this.lily.step(clamp(head.y.speed * 0.0004 - head.turn.speed * 0.045 + head.x.speed * 0.0002, 0.3), dt);
	}

	/** A heavy chain: each part looks for its angle, more loosely towards the tip. */
	private moveTail(shape: TailShape, [hipX, hipY]: Point, back: number, dt: number) {
		const goal = TAIL[shape];
		const { sway, speed, settle } = TAIL_LIFE[shape];
		this.waveSpeed += (speed - this.waveSpeed) * (1 - exp(-dt * 6));
		this.phase += dt * this.waveSpeed;
		const change = 1 - exp(-dt * settle);
		const tail = (this.tail ??= this.hangTail(goal, [hipX, hipY], back));
		tail[0]![0] = hipX;
		tail[0]![1] = hipY;
		let [x, y] = [hipX, hipY];
		let angle = back * 0.5;
		for (let i = 0; i < TAIL_PARTS; i++) {
			this.tailTurns[i]! += (goal[i]! - this.tailTurns[i]!) * change;
			const along = (i + 1) / TAIL_PARTS;
			angle += radians(this.tailTurns[i]! + sway * (0.35 + along) * sin(this.phase - along * 4.6));
			x += TAIL_STEP * cos(angle);
			y += TAIL_STEP * sin(angle);
			const point = tail[i + 1]!;
			const w = mix(58, 15, along ** 0.7);
			const z = mix(0.95, 0.5, along);
			point[2] += (w * w * (x - point[0]) - 2 * z * w * point[2]) * dt;
			point[3] += (w * w * (y - point[1]) - 2 * z * w * point[3]) * dt;
			point[0] += point[2] * dt;
			point[1] += point[3] * dt;
		}
		this.holdTail(tail, back, dt);
	}

	private hangTail(turns: readonly number[], [hipX, hipY]: Point, back: number) {
		let [x, y, angle] = [hipX, hipY, back];
		const tail: [number, number, number, number][] = [[x, y, 0, 0]];
		for (const turn of turns) {
			angle += radians(turn);
			x += TAIL_STEP * cos(angle);
			y += TAIL_STEP * sin(angle);
			tail.push([x, min(-14, y), 0, 0]);
		}
		return tail;
	}

	/** Keeps its length, does not let it break at a joint nor go through the ground. */
	private holdTail(tail: [number, number, number, number][], back: number, dt: number) {
		const firm = 1 - exp(-dt * 60);
		let previous = back;
		for (let i = 1; i <= TAIL_PARTS; i++) {
			const [before, point] = [tail[i - 1]!, tail[i]!];
			const turn = atan2(point[1] - before[1], point[0] - before[0]) - previous;
			const angle = previous + clamp(atan2(sin(turn), cos(turn)), i === 1 ? 0.75 : 0.36);
			let x = before[0] + TAIL_STEP * cos(angle);
			let y = before[1] + TAIL_STEP * sin(angle);
			const ground = -5 - 54 * (1 - i / TAIL_PARTS) ** 1.25;
			if (y > ground) {
				const dy = clamp(y + (ground - y) * firm - before[1], TAIL_STEP * 0.98);
				y = before[1] + dy;
				x = before[0] + sqrt(TAIL_STEP * TAIL_STEP - dy * dy) * (cos(angle) < 0 ? -1 : 1);
				point[3] *= 1 - 0.5 * firm;
			}
			point[0] = x;
			point[1] = y;
			const speed = hypot(point[2], point[3]);
			if (speed > TAIL_TOP_SPEED) {
				point[2] *= TAIL_TOP_SPEED / speed;
				point[3] *= TAIL_TOP_SPEED / speed;
			}
			previous = atan2(y - before[1], x - before[0]);
		}
	}

	/** Places every part of `PARTS`: `putPart` and `bendPart` for the ones that show, `hide` for the others. */
	draw(putPart: PutPart, bendPart: BendPart, hide: (part: string) => void) {
		const bones = this.bones!;
		const put = (part: string, [x, y]: Point, turn: number, scaleX = 1, scaleY = scaleX, alpha = 1) =>
			putPart(part, x / UNIT, y / UNIT, turn, scaleX, scaleY, alpha);
		const bendAlong = (part: string, line: readonly Knot[], thickness: number) =>
			bendPart(
				part,
				line.map(([x, y, column]): Knot => [x / UNIT, y / UNIT, column / UNIT]),
				thickness
			);
		const leg = (part: string, joints: Joints, length: number, foot: string, turn: number) => {
			const line = bend(joints, 18, 72).map(([x, y], i): Knot => [x, y, (length * i) / 18]);
			const [first, second] = [line[0]!, line[1]!];
			const step = distance(first, second) || 1;
			// The top of the drawing goes on inside the body.
			const inside = [60, 30].map((k): Knot => [
				first[0] - ((second[0] - first[0]) / step) * k,
				first[1] - ((second[1] - first[1]) / step) * k,
				-k
			]);
			bendAlong(part, [...inside, ...line], -1);
			put(foot, joints[2], turn);
		};

		leg('trasera_o', bones.farLeg, 190, 'pie_tl', bones.farFoot);
		leg('delantera_o', bones.farArm, 150, 'pie_dl', bones.farHand);
		bendAlong('cuerpo', this.backLine(bones), this.pose.ap);
		leg('trasera', bones.nearLeg, 190, 'pie_tc', bones.nearFoot);
		leg('delantera', bones.nearArm, 150, 'pie_dc', bones.nearHand);
		this.drawHead(put, hide);

		const move: Move = MOVES[this.move];
		const bite = move.bite?.(this.frame);
		const shown = bite && BITES[bite[3] < 0.36 ? 0 : bite[3] < 0.68 ? 1 : 2];
		for (const part of BITES) {
			if (!bite || part !== shown) {
				hide(part);
				continue;
			}
			const [x, y, turn, closed] = bite;
			const alpha = part === 'corte_b' ? 1 - (closed - 0.68) * 2 : 1;
			put(part, bones.place(x, y), radians(turn), 0.86 + 0.3 * closed, undefined, alpha);
		}
	}

	/** Nape, shoulders, arch, hips and tail, in a single line. */
	private backLine({ shoulders, hips, back, arch }: Skeleton) {
		const { x, y, turn } = this.head;
		const neck = turn.value! * 0.55 + back * 0.45;
		const nape: Point = [x.value! + cos(neck) * 4, y.value! + 22 + sin(neck) * 4];
		return spine([
			[nape[0] - 40 * cos(neck), nape[1] - 40 * sin(neck), -30],
			[...nape, 14],
			[...shoulders, SHOULDER_COLUMN],
			[
				mix(shoulders[0], hips[0], 0.5) + sin(back) * arch,
				mix(shoulders[1], hips[1], 0.5) - cos(back) * arch,
				(SHOULDER_COLUMN + HIP_COLUMN) / 2
			],
			[...hips, HIP_COLUMN],
			...this.tail!.slice(1).map(([px, py], i): Knot => [px, py, HIP_COLUMN + TAIL_STEP * (i + 1)])
		]);
	}

	private drawHead(
		put: (part: string, at: Point, turn: number, scaleX?: number, scaleY?: number) => void,
		hide: (part: string) => void
	) {
		const nape: Point = [this.head.x.value!, this.head.y.value!];
		const opening = this.head.mouth.value!;
		// To open the mouth the skull goes up a little and the jaw goes down.
		const skull = this.head.turn.value! + opening * 0.28;
		const onHead = (x: number, y: number): Point => {
			const [dx, dy] = rotate(x, y, skull);
			return [nape[0] + dx, nape[1] + dy];
		};
		const hinge = onHead(-34, 15);
		const jaw = skull - opening + 0.06 * max(0, 1 - opening / 0.3);
		put('paladar', nape, skull);
		if (opening > 0.07) put('boca', hinge, skull - opening / 2, 1, min(1.6, tan(opening / 2) / tan(PI / 6)));
		else hide('boca');
		put('mandibula', hinge, jaw);
		put('craneo', nape, skull);
		const [fangX, fangY] = rotate(-284, -8, jaw);
		put('colmillo', [hinge[0] + fangX, hinge[1] + fangY], jaw);
		const eye = MOVES[this.move].eye(this.frame);
		for (const each of EYES) {
			if (each === eye) put(`ojo_${each}`, nape, skull);
			else hide(`ojo_${each}`);
		}

		const [x, y] = onHead(22, -98);
		const sway = this.lily.value!;
		const turn = skull + 0.2 + sway;
		if (this.move !== 'dead' || this.frame <= LILY_FALL.frame) {
			this.lilyFrom = null;
			put('nenufar', [x, y - abs(sway) * 8], turn);
			return;
		}
		const from = (this.lilyFrom ??= [x, y, turn]);
		const u = min(1, (this.frame - LILY_FALL.frame) / LILY_FALL.length);
		const slide = 1 - (1 - u) * (1 - u);
		const fall = u * u * (3 - 2 * u) * 0.35 + u * u * 0.65;
		const hop = 34 * 4 * u * (1 - u) * (1 - u);
		put(
			'nenufar',
			[mix(from[0], LILY_FALL.x, slide), mix(from[1], LILY_FALL.y, fall) - hop],
			mix(from[2], -0.05, slide) - 0.35 * sin(u * PI) * (1 - u)
		);
	}
}
