import type { BendPart, Knot, PutPart } from '../cocodrino/body.ts';
import { distance, rotate, spread } from '../cocodrino/body.ts';
import { clamp, mix, radians, Spring } from '../motion.ts';
import type { Eye, Move, MoveName, Pose } from './moves.ts';
import { MOVES, POSE_KEYS, REST } from './moves.ts';

const { sin, cos, atan2, hypot, min, max, abs, exp, sqrt, PI } = Math;

type Point = readonly [x: number, y: number];

/** Units of the drawing per pixel of the fight. */
const UNIT = 10;

/* ---------------------------------- Parts ---------------------------------- */

const EYES: readonly Eye[] = ['normal', 'furia', 'golpe', 'vencido'];
const STINGS = ['punzada_r', 'punzada_a', 'punzada_b'] as const;

/** Every part of the body and the drawing it uses (`pieces.json`), from the back to the front. */
export const PARTS: readonly [part: string, piece: string][] = [
	['ala_ao_e', 'ala_ao'],
	['ala_bo_e', 'ala_bo'],
	['ala_ao', 'ala_ao'],
	['ala_bo', 'ala_bo'],
	['pata_3o', 'pata_o'],
	['pata_2o', 'pata_o'],
	['pata_1o', 'pata_o'],
	['antena_o', 'antena_o'],
	['abdomen', 'abdomen'],
	['trompa', 'trompa'],
	['torax', 'torax'],
	['cabeza', 'cabeza'],
	...EYES.map((eye): [string, string] => [`ojo_${eye}`, `ojo_${eye}`]),
	['antena', 'antena'],
	['pata_3', 'pata'],
	['pata_2', 'pata'],
	['pata_1', 'pata'],
	['ala_b_e', 'ala_b'],
	['ala_a_e', 'ala_a'],
	['ala_b', 'ala_b'],
	['ala_a', 'ala_a'],
	...STINGS.map((sting): [string, string] => [sting, sting])
];

/* ---------------------------------- Legs ---------------------------------- */

/** Angles of thigh, shin and foot, in degrees: 90 hangs straight down, 180 goes to the front. */
type Bends = readonly [thigh: number, shin: number, foot: number];
type LegShape = 'hang' | 'tuck' | 'grab' | 'splay' | 'stand' | 'lie';

const LEG = [120, 142, 110] as const;
const LEG_LENGTH = LEG[0] + LEG[1] + LEG[2];
/** Front, middle and hind leg. */
const LEG_SHAPES: Record<LegShape, readonly [Bends, Bends, Bends]> = {
	hang: [
		[146, 98, 72],
		[108, 80, 58],
		[28, 82, 36]
	],
	tuck: [
		[92, 36, 16],
		[62, 24, 8],
		[24, 10, -4]
	],
	grab: [
		[186, 122, 156],
		[150, 106, 134],
		[62, 102, 80]
	],
	splay: [
		[204, 146, 196],
		[126, 58, 112],
		[-14, 34, -12]
	],
	stand: [
		[218, 112, 132],
		[242, 104, 116],
		[-52, 68, 40]
	],
	lie: [
		[198, 164, 175],
		[222, 146, 176],
		[-26, 24, 6]
	]
};
const LEGS = [
	{ part: 'pata_1', hip: [-54, 58], leg: 0, far: false },
	{ part: 'pata_2', hip: [-6, 68], leg: 1, far: false },
	{ part: 'pata_3', hip: [44, 60], leg: 2, far: false },
	{ part: 'pata_1o', hip: [-34, 52], leg: 0, far: true },
	{ part: 'pata_2o', hip: [18, 60], leg: 1, far: true },
	{ part: 'pata_3o', hip: [62, 50], leg: 2, far: true }
] as const;
/** What the far legs differ from the near ones, so that they never move as one. */
const FAR_LEG: Bends = [-9, 7, 10];

/* ---------------------------------- Wings ---------------------------------- */

/** Root on the thorax, angle in the middle of the beat, angle once fallen and delay of its beat. */
const WINGS = [
	{ part: 'ala_a', root: [2, -78], angle: -30, fallen: 13, delay: 0 },
	{ part: 'ala_b', root: [34, -66], angle: -5, fallen: 17, delay: 1.1 },
	{ part: 'ala_ao', root: [16, -74], angle: -52, fallen: -13, delay: 0.35 },
	{ part: 'ala_bo', root: [44, -62], angle: -24, fallen: 3, delay: 1.45 }
] as const;
/** Radians per second of the beat. The trace is where the wing was a little before. */
const BEAT_SPEED = 46;
const TRACE = { delay: 0.75, alpha: 0.3 };

/* ---------------------------------- Lance ---------------------------------- */

/** Where the lance leaves the head. */
const LANCE_ROOT: Point = [-104, 26];
const LANCE_LENGTH = 230;
/** How much bigger than drawn the head is. */
const HEAD_SIZE = 1.22;

/* ---------------------------------- Belly ---------------------------------- */

const BELLY_PARTS = 7;
const BELLY_LENGTH = 384;
const BELLY_STEP = BELLY_LENGTH / BELLY_PARTS;
const BELLY_ROOT: Point = [86, 6];
/** Seconds until the blood it drank is used up. */
const DIGESTION = 5;

/** The joints of a leg as a line with short round bends. */
function legLine(joints: readonly Point[]): Point[] {
	const path: Point[] = [joints[0]!];
	for (let i = 1; i < joints.length - 1; i++) {
		const [a, b, c] = [joints[i - 1]!, joints[i]!, joints[i + 1]!];
		const p = [0, 1].map(k => mix(b[k]!, a[k]!, 0.2));
		const q = [0, 1].map(k => mix(b[k]!, c[k]!, 0.2));
		for (let j = 0; j <= 5; j++) {
			const t = j / 5;
			const u = 1 - t;
			const at = (k: 0 | 1) => u * u * p[k]! + 2 * u * t * b[k] + t * t * q[k]!;
			path.push([at(0), at(1)]);
		}
	}
	path.push(joints[joints.length - 1]!);
	return spread(path, 26);
}

/* ---------------------------------- Life ---------------------------------- */

/** Seconds it takes to leave the previous pose. */
const BLEND: Partial<Record<MoveName, number>> = {
	hit: 0.07,
	dead: 0.08,
	attack: 0.16,
	big: 0.16,
	land: 0.1,
	jump: 0.15
};
const DEFAULT_BLEND = 0.32;
const PHYSICS_STEP = 0.006;

/** The body at every instant: pose of the current move, blended with the previous one, plus what follows it. */
export class MosquitoBody {
	frame = 0;
	private move: MoveName = 'stand';
	private pose: Pose = { ...REST };
	private speed: Pose | null = null;
	private blend: { offset: Pose; push: Pose; time: number; length: number } | null = null;
	private before: Pose = { ...REST };
	private readonly thorax = { x: new Spring(44, 0.8), y: new Spring(40, 0.72), turn: new Spring(34, 0.66) };
	private readonly head = new Spring(40, 0.6);
	private readonly lance = new Spring(60, 0.5);
	private readonly antennae = [new Spring(23, 0.26), new Spring(19, 0.24)] as const;
	/** Three joints for each leg: the tips are looser. */
	private readonly legs = LEGS.map(() => [new Spring(30, 0.6), new Spring(22, 0.42), new Spring(17, 0.36)] as const);
	private readonly belly: [x: number, y: number, vx: number, vy: number][] = [];
	private readonly wingFall = new Spring(24, 0.5);
	private phase = 0;
	private blood = 0;
	/** Where the lance went in: the mark stays there. */
	private stung: readonly [at: Point, turn: number] | null = null;

	constructor() {
		// Lets the legs and the belly settle before the first drawing.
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
		const { thorax, head, lance } = this;
		thorax.x.step(pose.x, dt);
		thorax.y.step(pose.y, dt);
		thorax.turn.step(radians(pose.turn), dt);
		head.step(thorax.turn.value! + radians(pose.head), dt);
		lance.step(head.value! + radians(pose.lance), dt);
		const pull = clamp(head.speed * -0.05 + thorax.x.speed * -0.00035 + thorax.y.speed * 0.0003, 0.55);
		const droop = pose.lie * -0.3;
		for (const antenna of this.antennae) antenna.step(pull + droop, dt);

		this.phase += dt * BEAT_SPEED * pose.rate;
		this.wingFall.step(pose.fallen, dt);
		const drunk = this.move === 'attack' || this.move === 'big' ? pose.drink : 0;
		this.blood = max(drunk, this.blood * exp(-dt / DIGESTION));

		this.moveLegs(pose, dt);
		this.moveBelly(pose, dt);
	}

	private moveLegs(pose: Pose, dt: number) {
		const { x, y, turn } = this.thorax;
		// The air holds them back: they trail behind when it moves.
		const drag = clamp(x.speed * 0.022, 34);
		const lift = clamp(y.speed * 0.012, 20);
		const shapes = ['tuck', 'grab', 'splay', 'stand', 'lie'] as const;
		const loose = 1 - max(pose.stand, pose.lie);
		LEGS.forEach(({ leg, far }, i) => {
			const hang = LEG_SHAPES.hang[leg];
			for (const joint of [0, 1, 2] as const) {
				let goal = hang[joint] + (far ? FAR_LEG[joint] : 0);
				for (const shape of shapes) goal += pose[shape] * (LEG_SHAPES[shape][leg][joint] - hang[joint]);
				const sway = 3.5 * (joint + 0.6) * sin(this.phase * 0.055 + i * 1.7 - joint * 0.8);
				goal += loose * (sway + (drag + (leg === 2 ? -lift : lift)) * (0.5 + joint * 0.35));
				this.legs[i]![joint].step(radians(goal) + turn.value! * loose * (0.75 - joint * 0.2), dt);
			}
		});
	}

	/** Point of the body, given from the middle of the thorax. */
	private place(x: number, y: number): Point {
		const { thorax } = this;
		const [dx, dy] = rotate(x, y, thorax.turn.value!);
		return [thorax.x.value! + dx, thorax.y.value! + dy];
	}

	/** A soft chain: each part looks for its angle, more loosely towards the tip, and never goes through the ground. */
	private moveBelly(pose: Pose, dt: number) {
		const { belly } = this;
		const root = this.place(...BELLY_ROOT);
		const first = !belly.length;
		let [x, y] = root;
		let angle = this.thorax.turn.value! + radians(pose.belly) + 0.12 * this.blood;
		belly[0] = [x, y, 0, 0];
		for (let i = 1; i <= BELLY_PARTS; i++) {
			const along = i / BELLY_PARTS;
			x += BELLY_STEP * cos(angle);
			y += BELLY_STEP * sin(angle);
			angle += radians(pose.curl) / BELLY_PARTS;
			if (first) {
				belly[i] = [x, y, 0, 0];
				continue;
			}
			const point = belly[i]!;
			const w = mix(52, 19, along ** 0.7);
			const z = mix(0.9, 0.42, along);
			point[2] += (w * w * (x - point[0]) - 2 * z * w * point[2]) * dt;
			point[3] += (w * w * (y - point[1]) - 2 * z * w * point[3]) * dt;
			point[0] += point[2] * dt;
			point[1] += point[3] * dt;
		}
		let previous = this.thorax.turn.value! + 0.3;
		for (let i = 1; i <= BELLY_PARTS; i++) {
			const [from, point] = [belly[i - 1]!, belly[i]!];
			const turn = atan2(point[1] - from[1], point[0] - from[0]) - previous;
			previous += clamp(atan2(sin(turn), cos(turn)), i === 1 ? 0.95 : 0.4);
			point[0] = from[0] + BELLY_STEP * cos(previous);
			point[1] = from[1] + BELLY_STEP * sin(previous);
			const ground = -10 - 72 * this.fatness * sin(PI * min(1, 0.22 + (i / BELLY_PARTS) * 0.78));
			if (point[1] > ground) {
				const dy = clamp(ground - from[1], BELLY_STEP * 0.96);
				point[1] = from[1] + dy;
				point[0] = from[0] + sqrt(BELLY_STEP ** 2 - dy * dy);
				if (point[3] > 0) point[3] *= -0.2;
				previous = atan2(dy, point[0] - from[0]);
			}
		}
	}

	/** Places every part of `PARTS`: `putPart` and `bendPart` for the ones that show, `hide` for the others. */
	draw(putPart: PutPart, bendPart: BendPart, hide: (part: string) => void) {
		const { thorax } = this;
		const turn = thorax.turn.value!;
		const put = (part: string, [x, y]: Point, angle: number, scaleX = 1, scaleY = scaleX, alpha = 1) =>
			putPart(part, x / UNIT, y / UNIT, angle, scaleX, scaleY, alpha);
		const bendAlong = (part: string, line: readonly Knot[], thickness: number) =>
			bendPart(
				part,
				line.map(([x, y, column]): Knot => [x / UNIT, y / UNIT, column / UNIT]),
				thickness
			);

		this.drawWings(put, hide);
		LEGS.forEach(({ part, hip }, i) => {
			const joints: Point[] = [this.place(...hip)];
			this.legs[i]!.forEach((spring, joint) => {
				const [x, y] = joints[joint]!;
				const angle = spring.value!;
				joints.push([x + LEG[joint]! * cos(angle), min(-7, y + LEG[joint]! * sin(angle))]);
			});
			const line = legLine(joints);
			// The front legs bend to the other side: their thorns stay behind.
			const side = LEGS[i]!.leg === 2 ? 1 : -1;
			bendAlong(
				part,
				line.map(([x, y], k): Knot => [x, y, (LEG_LENGTH * k) / (line.length - 1)]),
				side
			);
		});

		const belly = this.bellyLine();
		bendAlong('abdomen', belly, this.fatness);
		put('torax', [thorax.x.value!, thorax.y.value!], turn);

		const nape = this.place(-98, 20);
		const head = this.head.value!;
		const onHead = (x: number, y: number): Point => {
			const [dx, dy] = rotate(x * HEAD_SIZE, y * HEAD_SIZE, head);
			return [nape[0] + dx, nape[1] + dy];
		};
		put('trompa', onHead(...LANCE_ROOT), this.lance.value!, 1.06, HEAD_SIZE);
		put('cabeza', nape, head, HEAD_SIZE);
		put('antena', onHead(-66, -44), head + this.antennae[0].value!);
		put('antena_o', onHead(-50, -50), head + 0.24 + this.antennae[1].value!);
		const move: Move = MOVES[this.move];
		const eye = move.eye(this.frame);
		for (const each of EYES) {
			if (each === eye) put(`ojo_${each}`, nape, head, HEAD_SIZE);
			else hide(`ojo_${each}`);
		}

		const sting = move.sting?.(this.frame);
		if (sting == null) this.stung = null;
		const shown = sting == null ? null : STINGS[sting < 0.36 ? 0 : sting < 0.68 ? 1 : 2];
		for (const part of STINGS) {
			if (sting == null || part !== shown) {
				hide(part);
				continue;
			}
			const [at, angle] = (this.stung ??= [this.lanceTip(onHead(...LANCE_ROOT)), this.lance.value!]);
			put(part, at, angle, 1.2 + 0.45 * sting, undefined, part === 'punzada_b' ? 1 - (sting - 0.68) * 2 : 1);
		}
	}

	private lanceTip([x, y]: Point): Point {
		const [dx, dy] = rotate(-LANCE_LENGTH, 0, this.lance.value!);
		return [x + dx, y + dy];
	}

	private drawWings(
		put: (part: string, at: Point, turn: number, scaleX: number, scaleY: number, alpha?: number) => void,
		hide: (part: string) => void
	) {
		const { beat } = this.pose;
		const fallen = this.wingFall.value!;
		const turn = this.thorax.turn.value!;
		for (const wing of WINGS) {
			const root = this.place(...wing.root);
			const at = (delay: number) => {
				const phase = this.phase - wing.delay - delay;
				const angle = mix(wing.angle, wing.fallen, fallen) + beat * sin(phase);
				// It turns on itself at the ends of the beat.
				const flat = 1 - 0.34 * min(1, beat / 24) * abs(cos(phase));
				return [turn + radians(angle), flat] as const;
			};
			const [angle, flat] = at(0);
			put(wing.part, root, angle, 1, flat);
			if (beat < 8) {
				hide(`${wing.part}_e`);
				continue;
			}
			const [behind, thin] = at(TRACE.delay);
			put(`${wing.part}_e`, root, behind, 1, thin, TRACE.alpha * min(1, (beat - 8) / 10));
		}
	}

	/** Thickness of the belly: it swells with what it drinks. */
	private get fatness() {
		return 0.86 + 0.52 * this.blood;
	}

	private bellyLine(): Knot[] {
		const { belly } = this;
		const knots = belly.map(([x, y], i): Knot => [x, y, BELLY_STEP * i]);
		const [a, b] = [knots[0]!, knots[1]!];
		const length = distance(a, b) || 1;
		const start: Knot = [a[0] - ((b[0] - a[0]) / length) * 22, a[1] - ((b[1] - a[1]) / length) * 22, -22];
		const [c, d] = [knots[BELLY_PARTS - 1]!, knots[BELLY_PARTS]!];
		const tip = hypot(d[0] - c[0], d[1] - c[1]) || 1;
		const end: Knot = [d[0] + ((d[0] - c[0]) / tip) * 50, d[1] + ((d[1] - c[1]) / tip) * 50, BELLY_LENGTH + 50];
		let line = spread([start, ...knots, end], 40);
		for (let pass = 0; pass < 10; pass++) {
			line = line.map((knot, i) => {
				const [before, after] = [line[i - 1], line[i + 1]];
				if (!before || !after) return knot;
				return [0, 1, 2].map(k => (before[k]! + 2 * knot[k]! + after[k]!) / 4) as unknown as Knot;
			});
		}
		return line;
	}
}
