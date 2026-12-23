import type { Face, Move, MoveName, Pose, TailShape } from './moves.ts';
import { MOVES, POSE_KEYS, REST } from './moves.ts';

const { sin, cos, atan2, hypot, acos, min, max, sqrt, abs, PI } = Math;

type Point = readonly [x: number, y: number];
type Joints = readonly [from: Point, middle: Point, to: Point];

/** Units of the drawing per pixel of the fight, and the point of it that stands on the ground. */
const UNIT = 17;
const ORIGIN: Point = [385, 655];
const HIPS: Point = [440, 550];
/** Lowest the ankle, the fist and the tail may go before they sink in the ground. */
const GROUND = 658;

const TAIL_PARTS = 36;
const ARM_PARTS = 7;
const LEG_PARTS = 7;
const BANDAGE_PARTS = 5;
const FACES: readonly Face[] = ['normal', 'parpadeo', 'rugido', 'golpe', 'vencido', 'dormido'];

const radians = (degrees: number) => (degrees * PI) / 180;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (value: number, limit: number) => max(-limit, min(limit, value));
const rotate = (x: number, y: number, angle: number): Point => [
	x * cos(angle) - y * sin(angle),
	x * sin(angle) + y * cos(angle)
];

/* ---------------------------------- Parts ---------------------------------- */

/**
 * A limb is a row of short rounded segments, drawn in layers: outline, colour, shade and light. Each family of
 * segments has its own drawing, whose half width is the number here: the segment is stretched to fit the limb.
 */
type Layer = 'l' | 'b' | 's' | 'z';
type Family = 'c' | 'p' | 'b' | 'v' | 't' | 'u';
type Limb = 'cola' | 'plej' | 'pcer' | 'blej' | 'bcer' | 'vlej' | 'vcer';
const HALF_WIDTH: Record<Family, number> = { c: 25, p: 100, b: 57, v: 90, t: 62, u: 42 };
const LIMB_FAMILY: Record<Exclude<Limb, 'cola'>, Family> = {
	plej: 'p',
	pcer: 'p',
	blej: 'b',
	bcer: 'b',
	vlej: 'v',
	vcer: 'v'
};
const FUR: readonly [Layer, string][] = [
	['l', 'linea'],
	['b', 'pelo'],
	['s', 'sombra'],
	['z', 'luz']
];
const CLOTH: readonly [Layer, string][] = [
	['l', 'roja_l'],
	['b', 'roja']
];

function familyOf(limb: Limb, layer: Layer): Family {
	if (layer === 'z' || layer === 's') return 'c';
	if (limb === 'cola') return layer === 'l' ? 't' : 'u';
	return LIMB_FAMILY[limb];
}

function segments(limb: Limb, count: number, layers: readonly [Layer, string | ((i: number) => string)][], far = '') {
	return layers.flatMap(([layer, drawing]) =>
		Array.from({ length: count }, (_, i): [string, string] => [
			`${limb}_${layer}${i}`,
			`c${familyOf(limb, layer)}_${typeof drawing === 'string' ? drawing : drawing(i)}${far}`
		])
	);
}

const tailColour = (i: number) => (i >= TAIL_PARTS - 2 ? 'punta' : i > 3 && i % 6 < 2 ? 'anillo' : 'pelo');
const tailShade = (i: number) => (i >= TAIL_PARTS - 2 ? 'punta_s' : i > 3 && i % 6 < 2 ? 'anillo_s' : 'sombra');

/** Every part of the body and the drawing it uses (`pieces.json`), from the back to the front. */
export const PARTS: readonly [part: string, piece: string][] = [
	...segments('cola', TAIL_PARTS, [
		['l', 'linea'],
		['b', tailColour],
		['s', tailShade],
		['z', 'luz']
	]),
	...segments('plej', LEG_PARTS, FUR, '_o'),
	['pie_l', 'pie_o'],
	...segments('blej', ARM_PARTS, FUR, '_o'),
	...segments('vlej', BANDAGE_PARTS, CLOTH, '_o'),
	['venda_l', 'venda_o'],
	['puno_l', 'puno_o'],
	['tronco', 'tronco'],
	['pie_c', 'pie'],
	...segments('pcer', LEG_PARTS, FUR),
	['oreja_l', 'oreja_l'],
	['oreja_c', 'oreja_c'],
	['mechon_l', 'mechon_l'],
	...FACES.map((face): [string, string] => [`cabeza_${face}`, `cabeza_${face}`]),
	['mechon', 'mechon'],
	...segments('bcer', ARM_PARTS, FUR),
	...segments('vcer', BANDAGE_PARTS, CLOTH),
	['estela', 'estela'],
	['venda_c', 'venda'],
	['puno_c', 'puno']
];

/* ---------------------------------- Tail ---------------------------------- */

/** Same number of points, evenly spaced, over a smooth curve through `path`. */
function resample(path: readonly Point[], count: number): Point[] {
	const dense: Point[] = [];
	for (let i = 0; i < path.length - 1; i++) {
		const [a, b, c, d] = [path[max(0, i - 1)]!, path[i]!, path[i + 1]!, path[min(path.length - 1, i + 2)]!];
		const at = (k: 0 | 1, t: number) =>
			0.5 *
			(2 * b[k] +
				(c[k] - a[k]) * t +
				(2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
				(3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
		for (let j = 0; j < 12; j++) dense.push([at(0, j / 12), at(1, j / 12)]);
	}
	dense.push(path[path.length - 1]!);
	return spread(dense, count);
}

function spread(path: readonly Point[], count: number): Point[] {
	const reach = [0];
	for (let i = 1; i < path.length; i++)
		reach[i] = reach[i - 1]! + hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]);
	const total = reach[reach.length - 1]!;
	const points: Point[] = [];
	let i = 0;
	for (let k = 0; k <= count; k++) {
		const goal = (total * k) / count;
		while (i < reach.length - 2 && reach[i + 1]! < goal) i++;
		const t = (goal - reach[i]!) / (reach[i + 1]! - reach[i]! || 1);
		points.push([mix(path[i]![0], path[i + 1]![0], t), mix(path[i]![1], path[i + 1]![1], t)]);
	}
	return points;
}

const lengthOf = (path: readonly Point[]) =>
	path.reduce((sum, p, i) => (i ? sum + hypot(p[0] - path[i - 1]![0], p[1] - path[i - 1]![1]) : 0), 0);

/** Where the tail rests, from the hips. */
// prettier-ignore
const TAIL_DRAFT: Record<TailShape, readonly Point[]> = {
	arriba: [[0, 0], [120, 58], [222, 36], [280, -70], [286, -220], [238, -374], [120, -478], [-40, -528], [-204, -524], [-328, -484], [-392, -420], [-392, -356], [-346, -336], [-318, -368], [-334, -404]],
	carrera: [[0, 0], [96, 34], [196, 20], [266, -50], [300, -150], [306, -256], [272, -350], [200, -404], [116, -402], [60, -352], [62, -296], [104, -272], [138, -296], [132, -326], [108, -322]],
	suelo: [[0, 0], [-70, 44], [-180, 58], [-300, 58], [-410, 40], [-478, -30], [-470, -116], [-396, -166], [-306, -150], [-262, -84], [-290, -22], [-352, 0], [-408, -34], [-410, -90], [-364, -110], [-334, -80]]
};

/** The tail keeps about its length in every shape; on the ground it only widens. */
function tailShape(shape: TailShape): Point[] {
	const draft = TAIL_DRAFT[shape];
	const stretch = shape === 'arriba' ? 1 : min(1.22, lengthOf(TAIL_DRAFT.arriba) / lengthOf(draft));
	return resample(
		draft.map(([x, y]): Point => [x * stretch, y * (shape === 'suelo' ? 1 : stretch)]),
		TAIL_PARTS
	);
}
const TAIL: Record<TailShape, Point[]> = {
	arriba: tailShape('arriba'),
	carrera: tailShape('carrera'),
	suelo: tailShape('suelo')
};
/** How strongly and how fast each shape is reached, and how much it sways. */
const TAIL_LIFE: Record<TailShape, { sway: number; speed: number; settle: number }> = {
	arriba: { sway: 27, speed: 3.1, settle: 8 },
	carrera: { sway: 34, speed: 9, settle: 8 },
	suelo: { sway: 0, speed: 0, settle: 14 }
};

/* -------------------------------- Skeleton -------------------------------- */

/** Middle joint and end of a limb of two bones that reaches for `to`. */
function reach([x, y]: Point, to: Point, upper: number, lower: number, bend: 1 | -1): Joints {
	const distance = max(abs(upper - lower) + 3, min(upper + lower - 1.5, hypot(to[0] - x, to[1] - y)));
	const angle = atan2(to[1] - y, to[0] - x);
	const cosine = (upper * upper + distance * distance - lower * lower) / (2 * upper * distance);
	const elbow = angle + bend * acos(clamp(cosine, 1));
	return [
		[x, y],
		[x + upper * cos(elbow), y + upper * sin(elbow)],
		[x + distance * cos(angle), y + distance * sin(angle)]
	];
}

const NEAR_HIP: Point = [8, 0];
const FAR_HIP: Point = [-22, -6];
/** The far limbs are a little smaller. */
const FAR_LEG = 0.94;
const FAR_ARM = 0.84;
/** Outline of the sole, from the ankle. */
const SOLE: readonly Point[] = [
	[-128, 40],
	[-86, 48],
	[-50, 54],
	[-18, 54],
	[24, 34]
];

/** Keeps feet, fists and knees out of the ground. */
function standOnGround(pose: Pose) {
	const sink = min(0, pose.gy);
	for (const [y, turn] of [
		['ay', 'aa'],
		['by', 'ba']
	] as const) {
		const [s, c] = [sin(radians(pose[turn])), cos(radians(pose[turn]))];
		const sole = SOLE.reduce((low, [u, v]) => max(low, u * s + v * c), 0);
		pose[y] = min(pose[y], GROUND - sole - sink);
	}
	pose.ny = min(pose.ny, 594 - sink);
	pose.fy = min(pose.fy, 594 - sink);
	for (let i = 0; i < 8; i++) {
		let excess = 0;
		for (const [hip, x, y, size] of [
			[NEAR_HIP, pose.ax, pose.ay, 1],
			[FAR_HIP, pose.bx, pose.by, FAR_LEG]
		] as const) {
			const [hx, hy] = rotate(hip[0], hip[1], radians(pose.pr));
			const from: Point = [HIPS[0] + pose.px + hx, HIPS[1] + pose.py + hy];
			const knee = reach(from, [x, y], 150 * size, 120 * size, 1)[1];
			excess = max(excess, knee[1] + 40 + pose.gy - 656);
		}
		if (excess < 1) break;
		pose.py -= excess * 0.9;
	}
}

function skeleton(from: Pose) {
	const pose = { ...from };
	if (abs(pose.gr) < 1) standOnGround(pose);
	const [hipX, hipY] = [HIPS[0] + pose.px, HIPS[1] + pose.py];
	const lean = radians(pose.pr);
	const turn = radians(pose.gr);
	const onBack = ([x, y]: Point): Point => {
		const [dx, dy] = rotate(x, y * pose.st, lean);
		return [hipX + dx, hipY + dy];
	};
	const place = (x: number, y: number): Point => {
		const [dx, dy] = rotate(x - 420, y - 600, turn);
		return [420 + dx + pose.gx, 600 + dy + pose.gy];
	};
	const placeAll = ([a, b, c]: Joints): Joints => [place(...a), place(...b), place(...c)];
	const arm = (shoulder: Point, x: number, y: number, size: number) =>
		placeAll(reach(onBack(shoulder), [x, y], 106 * size, 290 * size, -1));
	const leg = (hip: Point, x: number, y: number, size: number) =>
		placeAll(reach(onBack(hip), [x, y], 150 * size, 120 * size, 1));
	const neck = onBack([-35, -188]);
	return {
		hips: place(hipX, hipY),
		lean: lean + turn,
		stretch: pose.st,
		neck: place(neck[0] + pose.hx, neck[1] + pose.hy),
		head: radians(pose.hr) + lean * 0.45 + turn,
		nearArm: arm([6, -158], pose.nx, pose.ny, 1),
		farArm: arm([-50, -170], pose.fx, pose.fy, FAR_ARM),
		nearLeg: leg(NEAR_HIP, pose.ax, pose.ay, 1),
		farLeg: leg(FAR_HIP, pose.bx, pose.by, FAR_LEG),
		nearFoot: radians(pose.aa) + turn,
		farFoot: radians(pose.ba) + turn,
		place
	};
}
type Skeleton = ReturnType<typeof skeleton>;

/** The limb as a curve, with its joint rounded. */
function bend([a, b, c]: Joints, count: number, radius: number): Point[] {
	const upper = hypot(b[0] - a[0], b[1] - a[1]);
	const lower = hypot(c[0] - b[0], c[1] - b[1]);
	const k = min(radius, upper * 0.8, lower * 0.8);
	const p: Point = [b[0] + ((a[0] - b[0]) * k) / upper, b[1] + ((a[1] - b[1]) * k) / upper];
	const q: Point = [b[0] + ((c[0] - b[0]) * k) / lower, b[1] + ((c[1] - b[1]) * k) / lower];
	const path: Point[] = [a];
	for (let i = 0; i <= 8; i++) {
		const t = i / 8;
		const u = 1 - t;
		path.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]);
	}
	path.push(c);
	return spread(path, count);
}

/** The light only shows on the stretches that are almost straight. */
function isLit(path: readonly Point[], i: number, limb: Limb) {
	const count = path.length - 1;
	if (limb === 'cola') return i > count * 0.45 && i < count * 0.62;
	if (i === 0 || i >= count - 1) return false;
	const heading = (j: number) => atan2(path[j + 1]![1] - path[j]![1], path[j + 1]![0] - path[j]![0]);
	const turn = (a: number, b: number) => abs(((a - b + 3 * PI) % (2 * PI)) - PI);
	return turn(heading(i), heading(i - 1)) < 0.22 && turn(heading(i), heading(i + 1)) < 0.22;
}

/* ---------------------------------- Life ---------------------------------- */

class Spring {
	value: number | undefined;
	speed = 0;
	constructor(
		private readonly stiffness: number,
		private readonly damping: number
	) {}
	step(goal: number, dt: number): number {
		const value = this.value ?? goal;
		const { stiffness: w, damping: z } = this;
		this.speed += (w * w * (goal - value) - 2 * z * w * this.speed) * dt;
		return (this.value = value + this.speed * dt);
	}
}

/** Seconds it takes to leave the previous pose. */
const BLEND: Partial<Record<MoveName, number>> = {
	hit: 0.085,
	dead: 0.1,
	attack: 0.13,
	counter: 0.14,
	big: 0.15,
	land: 0.09,
	jump: 0.14
};
const DEFAULT_BLEND = 0.26;
/** Longest the head may lag behind the neck. */
const HEAD_LAG = 20;
const PHYSICS_STEP = 0.006;

export type PutPart = (
	part: string,
	x: number,
	y: number,
	rotation: number,
	scaleX: number,
	scaleY: number,
	alpha: number
) => void;

type Bandage = [x: number, y: number, lastX: number, lastY: number][];

/** The body at every instant: pose of the current move, blended with the previous one, plus what hangs from it. */
export class LivingBody {
	/** Seconds since it was last hit: an attack this soon is a counter-attack. */
	sinceHit = 9;
	frame = 0;
	private move: MoveName = 'stand';
	private pose: Pose = { ...REST };
	private speed: Pose | null = null;
	private blend: { offset: Pose; push: Pose; time: number; length: number } | null = null;
	private bones: Skeleton | null = null;
	private phase = 0;
	private readonly tailRest = TAIL.arriba.map(([x, y]) => [x, y] as [number, number]);
	private tail: [x: number, y: number, vx: number, vy: number][] | null = null;
	private readonly bandages: { near?: Bandage; far?: Bandage } = {};
	private readonly head = { x: new Spring(34, 0.62), y: new Spring(34, 0.6), turn: new Spring(26, 0.5) };
	private readonly tuft = new Spring(20, 0.32);
	private readonly nearEar = new Spring(26, 0.4);
	private readonly farEar = new Spring(24, 0.4);

	constructor() {
		// Lets the tail and the bandages settle before the first drawing.
		for (let i = 0; i <= 40; i++) this.advance(0, 0.016);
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
		if (move === 'hit') this.sinceHit = 0;
	}

	advance(frame: number, elapsed: number) {
		const dt = min(elapsed, 0.05);
		this.sinceHit += dt;
		this.frame = frame;
		const move = MOVES[this.move];
		const pose = move.pose(frame);
		this.blendInto(pose, dt);
		if (dt > 0.001) {
			const speed = { ...REST };
			for (const key of POSE_KEYS) speed[key] = (pose[key] - this.pose[key]) / dt;
			this.speed = speed;
		}
		this.pose = pose;

		const bones = skeleton(pose);
		const before = this.bones ?? bones;
		this.bones = bones;
		const shape = move.tail(frame);
		const steps = max(1, Math.ceil(dt / PHYSICS_STEP));
		for (let s = 1; s <= steps; s++) {
			const u = s / steps;
			const between = (a: Point, b: Point): Point => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
			this.moveHead(between(before.neck, bones.neck), mix(before.head, bones.head, u), dt / steps);
			this.moveTail(shape, between(before.hips, bones.hips), dt / steps);
			for (const [side, arm, size] of [
				['near', 'nearArm', 1],
				['far', 'farArm', FAR_ARM]
			] as const) {
				const wrist = between(before[arm][2], bones[arm][2]);
				const elbow = between(before[arm][1], bones[arm][1]);
				this.moveBandage(side, wrist, elbow, size, dt / steps);
			}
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
			const limit = abs(blend.offset[key]) * 1.5 + (key === 'st' ? 0.05 : 12);
			pose[key] += blend.offset[key] * rest + clamp(blend.push[key] * drift, limit);
		}
	}

	private moveHead([x, y]: Point, turn: number, dt: number) {
		const { head } = this;
		const [dx, dy] = [head.x.step(x, dt) - x, head.y.step(y, dt) - y];
		const lag = hypot(dx, dy);
		if (lag > HEAD_LAG) {
			head.x.value = x + (dx * HEAD_LAG) / lag;
			head.y.value = y + (dy * HEAD_LAG) / lag;
		}
		head.turn.step(turn, dt);
		this.tuft.step(clamp(-head.x.speed * 0.00075 - head.turn.speed * 0.1, 0.55), dt);
		this.nearEar.step(clamp(-head.y.speed * 0.0005 - head.turn.speed * 0.06, 0.4), dt);
		this.farEar.step(clamp(head.y.speed * 0.0005 - head.turn.speed * 0.06, 0.4), dt);
	}

	/** Each point looks for its place, more loosely towards the tip, and keeps its distance to the previous one. */
	private moveTail(shape: TailShape, [hipX, hipY]: Point, dt: number) {
		const goal = TAIL[shape];
		const { sway, speed, settle } = TAIL_LIFE[shape];
		this.phase += dt * speed;
		const change = 1 - Math.exp(-dt * settle);
		const tail = (this.tail ??= goal.map(([x, y]) => [hipX + x, hipY + y, 0, 0]));
		tail[0]![0] = hipX;
		tail[0]![1] = hipY;
		const rest = this.tailRest;
		for (let i = 1; i <= TAIL_PARTS; i++) {
			const place = rest[i]!;
			const point = tail[i]!;
			const along = i / TAIL_PARTS;
			place[0] += (goal[i]![0] - place[0]) * change;
			place[1] += (goal[i]![1] - place[1]) * change;
			const wide = sway * along ** 1.15;
			const w = mix(60, 11, along ** 0.6);
			const z = mix(1, 0.42, along);
			const x = hipX + place[0] + wide * 0.8 * cos(this.phase - along * 4.4);
			const y = hipY + place[1] + wide * sin(this.phase - along * 4.4);
			point[2] += (w * w * (x - point[0]) - 2 * z * w * point[2]) * dt;
			point[3] += (w * w * (y - point[1]) - 2 * z * w * point[3]) * dt;
			point[0] += point[2] * dt;
			point[1] += point[3] * dt;
		}
		for (let i = 1; i <= TAIL_PARTS; i++) {
			const [before, point] = [tail[i - 1]!, tail[i]!];
			const length = hypot(rest[i]![0] - rest[i - 1]![0], rest[i]![1] - rest[i - 1]![1]) || 1;
			const distance = hypot(point[0] - before[0], point[1] - before[1]) || 1;
			const pull = ((length - distance) / distance) * 0.5;
			point[0] += (point[0] - before[0]) * pull;
			point[1] += (point[1] - before[1]) * pull;
			if (point[1] > 650) {
				point[1] = 650;
				point[3] *= -0.2;
			}
		}
	}

	/** The loose ends of the bandages hang from the forearm. */
	private moveBandage(side: 'near' | 'far', wrist: Point, elbow: Point, size: number, dt: number) {
		const [dx, dy] = [elbow[0] - wrist[0], elbow[1] - wrist[1]];
		const length = hypot(dx, dy) || 1;
		const x = wrist[0] + (dx / length) * 88 * size;
		const y = wrist[1] + (dy / length) * 88 * size;
		const cloth = (this.bandages[side] ??= Array.from({ length: BANDAGE_PARTS + 1 }, (_, i) => [
			x,
			y + i * 17,
			x,
			y + i * 17
		]));
		cloth[0]![0] = x;
		cloth[0]![1] = y;
		for (let i = 1; i <= BANDAGE_PARTS; i++) {
			const point = cloth[i]!;
			const [vx, vy] = [(point[0] - point[2]) * 0.985, (point[1] - point[3]) * 0.985];
			point[2] = point[0];
			point[3] = point[1];
			point[0] += vx + (i > 1 ? sin(this.phase * 2.3 + i) * 160 * dt * dt : 0);
			point[1] += vy + 5200 * dt * dt;
		}
		for (let pass = 0; pass < 4; pass++) {
			for (let i = 1; i <= BANDAGE_PARTS; i++) {
				const [before, point] = [cloth[i - 1]!, cloth[i]!];
				const distance = hypot(point[0] - before[0], point[1] - before[1]) || 1;
				const pull = (17 * size - distance) / distance;
				point[0] += (point[0] - before[0]) * pull;
				point[1] += (point[1] - before[1]) * pull;
				if (point[1] > 652) point[1] = 652;
			}
		}
	}

	/** Places every part of `PARTS`: `put` for the ones that show, `hide` for the others. */
	draw(putPart: PutPart, hide: (part: string) => void) {
		const bones = this.bones!;
		const put = (part: string, [x, y]: Point, turn: number, scaleX = 1, scaleY = scaleX, alpha = 1) =>
			putPart(part, (x - ORIGIN[0]) / UNIT, (y - ORIGIN[1]) / UNIT, turn, scaleX, scaleY, alpha);

		const tube = (limb: Limb, path: readonly Point[], width: (along: number) => number, outline: number) => {
			const count = path.length - 1;
			const isTail = limb === 'cola';
			const layers = limb === 'vlej' || limb === 'vcer' ? CLOTH : FUR;
			const shadeSide = isTail || limb === 'blej' || limb === 'bcer' ? -1 : 1;
			for (let i = 0; i < count; i++) {
				const [a, b] = [path[i]!, path[i + 1]!];
				const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
				const length = hypot(dx, dy) || 1;
				const full = width((i + 0.5) / count);
				for (const [layer] of layers) {
					let half = full;
					let aside = 0;
					if (layer === 'l') half = full + outline;
					if (layer === 's') {
						half = full * (isTail ? 0.5 : 0.56);
						aside = full * (isTail ? 0.5 : 0.44);
					}
					if (layer === 'z') {
						if (!isLit(path, i, limb)) {
							hide(`${limb}_z${i}`);
							continue;
						}
						half = full * 0.17;
						aside = -full * 0.46;
					}
					put(
						`${limb}_${layer}${i}`,
						[a[0] - (dy / length) * aside * shadeSide, a[1] + (dx / length) * aside * shadeSide],
						atan2(dy, dx),
						length / 100,
						half / HALF_WIDTH[familyOf(limb, layer)]
					);
				}
			}
		};
		const leg = (limb: Limb, joints: Joints, size: number, foot: string, turn: number) => {
			const width = (t: number) => size * (t < 0.55 ? mix(54, 38, t / 0.55) : mix(38, 25, (t - 0.55) / 0.45));
			tube(limb, bend(joints, LEG_PARTS, 70), width, 9);
			put(foot, joints[2], turn, size);
		};
		const arm = (side: 'near' | 'far', joints: Joints, size: number) => {
			const [limb, cloth, wrap, fist] =
				side === 'near'
					? (['bcer', 'vcer', 'venda_c', 'puno_c'] as const)
					: (['blej', 'vlej', 'venda_l', 'puno_l'] as const);
			const [, elbow, wrist] = joints;
			tube(limb, bend(joints, ARM_PARTS, 52), t => size * mix(38, 27, min(1, t * 1.6)), 9);
			const turn = atan2(elbow[1] - wrist[1], elbow[0] - wrist[0]);
			put(wrap, [wrist[0] + cos(turn) * 92 * size, wrist[1] + sin(turn) * 92 * size], turn, size);
			put(fist, wrist, turn - 0.07, size);
			const hanging = this.bandages[side]!.map(([x, y]): Point => [x, y]);
			tube(cloth, hanging, t => size * mix(12, 17, t), 8);
		};

		const tail = this.tail!.map(([x, y]): Point => [x, y]);
		tube('cola', tail, t => 9 + 8 * min(1, t * 1.15), 9);
		leg('plej', bones.farLeg, FAR_LEG, 'pie_l', bones.farFoot);
		arm('far', bones.farArm, FAR_ARM);
		put('tronco', bones.hips, bones.lean, 1 / sqrt(bones.stretch), bones.stretch);
		leg('pcer', bones.nearLeg, 1, 'pie_c', bones.nearFoot);

		const headX = this.head.x.value!;
		const headY = this.head.y.value!;
		const turn = this.head.turn.value!;
		const onHead = (x: number, y: number): Point => {
			const [dx, dy] = rotate(x - 405, y - 360, turn);
			return [headX + dx, headY + dy];
		};
		put('oreja_l', onHead(196, 196), turn + this.farEar.value!);
		put('oreja_c', onHead(486, 212), turn + this.nearEar.value!);
		put('mechon_l', onHead(370, 92), turn + this.tuft.value!);
		put('mechon', onHead(370, 92), turn + this.tuft.value!);
		const current: Move = MOVES[this.move];
		for (const face of FACES) {
			if (face === current.face(this.frame)) put(`cabeza_${face}`, [headX, headY], turn);
			else hide(`cabeza_${face}`);
		}
		arm('near', bones.nearArm, 1);

		const trail = current.trail?.(this.frame);
		if (trail) {
			const [x, y, degrees, alpha] = trail;
			put('estela', bones.place(x, y), radians(degrees), 1, 1, max(0.05, alpha));
		} else hide('estela');
	}
}
