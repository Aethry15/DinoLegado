/**
 * How Biosha moves in the fights. Each frame places his parts, in the format of the animation package
 * (tx, ty, a, b, c, d and alpha per part, 40 frames a second).
 *
 * Units: pixels, with the ground at y = 0 and up being negative. He faces left, like every monster.
 */
export interface PartPlacement {
	tx: number;
	ty: number;
	a: number;
	b: number;
	c: number;
	d: number;
	alpha?: number;
}
export type Frame = Record<string, PartPlacement>;
export interface BioshaAnimation {
	id: string;
	callbacks?: Record<number, (string | number)[][]>;
	frames: Frame[];
}

type Point = readonly [number, number];
interface Pose {
	x?: number;
	y?: number;
	/** Turn of the whole body, in radians. The ones below add to it. */
	tilt?: number;
	torso?: number;
	head?: number;
	headY?: number;
	arm?: number;
	claw?: number;
	sleeve?: number;
	tail?: number;
	/** Strength of the light of his eye and his chest: 0 off, 1 normal. */
	glow?: number;
	/** How far each foot is from its place. */
	feet?: Partial<Record<LegId, Point>>;
}
type PoseNumber = Exclude<keyof Pose, 'feet'>;
type LegId = 'farFront' | 'farMid' | 'farBack' | 'nearBack' | 'nearMid' | 'nearFront';

const THIGH = 61.7;
const SHIN = 99;

/** From back to front. `knee` is the side the knee bends to; the legs away from us are smaller. */
const LEGS: readonly { id: LegId; knee: 1 | -1; socket: Point; foot: Point; group: 0 | 1; scale: number }[] = [
	{ id: 'farFront', knee: -1, socket: [-34, -72], foot: [-116, -22], group: 1, scale: 0.8 },
	{ id: 'farMid', knee: 1, socket: [18, -76], foot: [70, -24], group: 0, scale: 0.8 },
	{ id: 'farBack', knee: 1, socket: [38, -74], foot: [122, -22], group: 1, scale: 0.8 },
	{ id: 'nearBack', knee: 1, socket: [40, -60], foot: [124, 2], group: 0, scale: 0.96 },
	{ id: 'nearMid', knee: 1, socket: [14, -52], foot: [56, 10], group: 1, scale: 0.98 },
	{ id: 'nearFront', knee: -1, socket: [-32, -54], foot: [-84, 9], group: 0, scale: 0.98 }
];

const round = (n: number) => Math.round(n * 1000) / 1000;

function place(x: number, y: number, angle = 0, scale = 1, flip: 'x' | 'y' | '' = ''): PartPlacement {
	const cos = Math.cos(angle) * scale;
	const sin = Math.sin(angle) * scale;
	const sx = flip === 'x' ? -1 : 1;
	const sy = flip === 'y' ? -1 : 1;
	return {
		tx: round(x),
		ty: round(y),
		a: round(cos * sx),
		b: round(sin * sx),
		c: round(-sin * sy),
		d: round(cos * sy)
	};
}

function turn([x, y]: Point, [cx, cy]: Point, angle: number): [number, number] {
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	return [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos];
}

export function pose(p: Pose = {}): Frame {
	const { x = 0, y = 0, tilt = 0, torso = 0, head = 0, headY = 0, arm = 0, claw = 0, sleeve = 0, tail = 0 } = p;
	const glow = p.glow ?? 1;
	const hip: Point = [x, y - 66];
	const at = (point: Point) => turn([point[0] + x, point[1] + y], hip, tilt);
	const frame: Frame = {};

	// The feet stay on the ground: the knee is where a thigh and a shin of fixed length meet.
	for (const leg of LEGS) {
		const thigh = THIGH * leg.scale;
		const shin = SHIN * leg.scale;
		const [sx, sy] = at(leg.socket);
		const move = p.feet?.[leg.id] ?? [0, 0];
		const dx = leg.foot[0] + move[0] - sx;
		const dy = leg.foot[1] + move[1] - sy;
		const reach = Math.max(Math.abs(thigh - shin) + 1, Math.min(thigh + shin - 0.5, Math.hypot(dx, dy)));
		const base = Math.atan2(dy, dx);
		const cosine = (thigh ** 2 + reach ** 2 - shin ** 2) / (2 * thigh * reach);
		const bend = Math.acos(Math.max(-1, Math.min(1, cosine)));
		const angle = base + (leg.knee < 0 ? bend : -bend);
		const kx = sx + thigh * Math.cos(angle);
		const ky = sy + thigh * Math.sin(angle);
		const footX = sx + Math.cos(base) * reach;
		const footY = sy + Math.sin(base) * reach;
		const down = Math.atan2(footY - ky, footX - kx) - Math.PI / 2;
		frame[`${leg.id}Shin`] = place(kx, ky, down, leg.scale, leg.knee < 0 ? 'x' : '');
		frame[`${leg.id}Thigh`] = place(sx, sy, angle, leg.scale, leg.knee < 0 ? 'y' : '');
	}

	frame.abdomen = place(...at([36, -80]), tilt - 0.16 + tail);
	frame.chassis = place(...at([0, -64]), tilt);

	const lean = tilt + torso - 0.1;
	const waist = at([-24, -74]);
	const onTorso = (point: Point) => turn([waist[0] + point[0], waist[1] + point[1]], waist, lean);
	frame.torso = place(...waist, lean);
	// Only in the final phase: they rise and fall with the claw.
	frame.bladeFar = place(...at([72, -84]), tilt + torso + 0.42 - 0.22 * arm - 0.4 * tail);
	frame.blade = place(...at([40, -84]), tilt + torso + 0.04 - 0.3 * arm + 0.4 * tail);
	frame.sleeve = place(...onTorso([-26, -48]), lean + 0.85 + sleeve);
	const shoulder = onTorso([29, -49]);
	const armAngle = lean - 0.05 + arm;
	frame.arm = place(...shoulder, armAngle);
	frame.claw = place(...turn([shoulder[0] - 1, shoulder[1] + 33], shoulder, armAngle), armAngle + 0.95 + claw);

	const [neckX, neckY] = onTorso([-7, -60]);
	const neck: Point = [neckX, neckY + headY];
	const headAngle = lean + head + 0.1;
	frame.head = place(...neck, headAngle);
	const eye = turn([neck[0] + 15.6, neck[1] - 34.2], neck, headAngle);
	frame.eyeGlow = { ...place(...eye, 0, 0.34 + 0.2 * glow), alpha: round(0.3 + 0.6 * glow) };
	frame.coreGlow = { ...place(...onTorso([-6.5, -28.6]), 0, 0.75 + 0.25 * glow), alpha: round(0.2 + 0.5 * glow) };
	// Only drawn where the page asks for the shadow; the fights draw their own.
	frame.shadow = place(x * 0.6, 0);
	return frame;
}

const wave = (i: number, n: number, phase = 0) => Math.sin((i / n + phase) * Math.PI * 2);
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const POSE_NUMBERS: readonly PoseNumber[] = [
	'x',
	'y',
	'tilt',
	'torso',
	'head',
	'headY',
	'arm',
	'claw',
	'sleeve',
	'tail',
	'glow'
];

/** Every frame between key poses: [[frame, pose], …], the first one at 0. */
function between(keys: readonly (readonly [number, Pose])[]): Frame[] {
	const frames: Frame[] = [];
	const last = keys[keys.length - 1][0];
	for (let i = 0; i <= last; i++) {
		let k = 0;
		while (k < keys.length - 2 && keys[k + 1][0] <= i) k++;
		const [from, a] = keys[k];
		const [to, b] = keys[k + 1];
		const t = ease(Math.min(1, (i - from) / (to - from)));
		const now: Pose = {};
		for (const key of POSE_NUMBERS) {
			const rest = key === 'glow' ? 1 : 0;
			now[key] = mix(a[key] ?? rest, b[key] ?? rest, t);
		}
		now.feet = Object.fromEntries(
			LEGS.map(({ id }) => {
				const m = a.feet?.[id] ?? [0, 0];
				const n = b.feet?.[id] ?? [0, 0];
				return [id, [mix(m[0], n[0], t), mix(m[1], n[1], t)]];
			})
		);
		frames.push(pose(now));
	}
	return frames;
}

const loop = (n: number, build: (i: number) => Pose) => Array.from({ length: n }, (_, i) => pose(build(i)));

/** Walks with three legs on the ground at every moment. */
const gait = (n: number, stride: number, lift: number, bob: number) =>
	loop(n, i => ({
		feet: Object.fromEntries(
			LEGS.map(({ id, group }) => {
				const t = (i / n + group / 2) % 1;
				// Half of the cycle on the ground going back, half in the air going forward.
				if (t < 0.5) return [id, [mix(-stride, stride, t * 2), 0]];
				return [id, [mix(stride, -stride, ease(t * 2 - 1)), -lift * Math.sin((t * 2 - 1) * Math.PI)]];
			})
		),
		y: bob * wave(i * 2, n),
		tilt: 0.02 * wave(i, n),
		torso: -0.06,
		head: 0.03 * wave(i, n, 0.2),
		arm: 0.14 * wave(i, n),
		claw: 0.1 * wave(i, n, 0.2),
		sleeve: -0.14 * wave(i, n)
	}));

/** Moves every foot outwards (or inwards) and up. */
const feet = (out: number, y: number): Pose['feet'] =>
	Object.fromEntries(LEGS.map(({ id, knee }) => [id, [knee * out, y]]));

const STOP = [['stop']];
const SHAKE = ['fxShake', 5, 0.8, 0.5];

const GUARD: Pose = { y: 14, torso: -0.04, head: 0.06, arm: 0.75, claw: 0.75, sleeve: -0.35 };
const IN_THE_AIR: Pose = { y: -14, feet: feet(-14, -14) };
const FALLING: Pose = { y: -20, arm: -0.5, sleeve: 0.5, feet: feet(4, -4) };
const REARED: Pose = {
	x: 8,
	y: -8,
	tilt: 0.17,
	torso: 0.1,
	head: 0.04,
	arm: -0.9,
	claw: -0.4,
	sleeve: 0.5,
	feet: { nearFront: [-10, -52], farFront: [-8, -40] }
};
const STRIKE: Pose = {
	x: -16,
	y: 12,
	tilt: -0.11,
	torso: -0.2,
	head: 0.02,
	arm: 1.35,
	claw: -0.35,
	sleeve: -0.3,
	tail: 0.1,
	feet: { nearFront: [-34, 0], farFront: [-22, 0] }
};
const LAUGH_DOWN: Pose = { y: 2, head: 0.14, arm: 0.7, claw: 0.3, sleeve: 0.5, glow: 0.6 };
const LAUGH_UP: Pose = { y: -4, head: 0.2, headY: -3, arm: 0.9, claw: 0.4, sleeve: 0.7, glow: 1.6 };
const RELEASE: Pose = { x: -8, y: 6, torso: -0.14, head: -0.02, arm: 1.5, claw: -0.5, sleeve: 0.2, glow: 1.8 };

const falling = between([
	[0, IN_THE_AIR],
	[8, FALLING]
]);
const attack: BioshaAnimation = {
	// Rears up with the front legs in the air and brings the claw and both legs down.
	id: 'biosha_attack',
	callbacks: { 11: [['hit', 10], SHAKE], 24: STOP },
	frames: between([
		[0, {}],
		[7, REARED],
		[11, STRIKE],
		[15, STRIKE],
		[24, {}]
	])
};

export const bioshaAnimations: Record<string, BioshaAnimation> = {
	stand: {
		id: 'biosha_stand',
		frames: loop(60, i => ({
			y: 1.8 * wave(i, 60),
			torso: 0.015 * wave(i, 60, 0.1),
			head: 0.03 * wave(i, 60, 0.2),
			headY: 0.8 * wave(i, 60, 0.15),
			arm: 0.05 * wave(i, 60, 0.3),
			claw: 0.09 * wave(i, 60, 0.4),
			sleeve: 0.05 * wave(i, 60),
			tail: 0.02 * wave(i, 60, 0.35),
			glow: 0.5 + 0.5 * wave(i, 30)
		}))
	},
	walk: { id: 'biosha_walk', frames: gait(32, 13, 14, 2) },
	run: { id: 'biosha_run', frames: gait(18, 20, 22, 3) },
	hit: {
		id: 'biosha_hit',
		callbacks: { 12: STOP },
		frames: between([
			[0, {}],
			[3, { x: 8, y: 5, tilt: 0.07, torso: 0.12, head: 0.2, arm: -0.3, sleeve: 0.3, tail: 0.05, glow: 0 }],
			[12, {}]
		])
	},
	dodge: {
		id: 'biosha_dodge',
		callbacks: { 14: STOP },
		frames: between([
			[0, {}],
			[4, { x: 12, y: 18, torso: 0.1, head: -0.1, feet: feet(10, 0) }],
			[14, {}]
		])
	},
	guard: {
		id: 'biosha_guard',
		callbacks: { 16: STOP },
		frames: between([
			[0, {}],
			[5, GUARD],
			[16, GUARD]
		])
	},
	jump: {
		id: 'biosha_jump',
		callbacks: { 12: STOP },
		frames: between([
			[0, {}],
			[6, { y: 22, feet: feet(6, 0) }],
			[12, { ...IN_THE_AIR, head: -0.1 }]
		])
	},
	fly: {
		id: 'biosha_fly',
		frames: between([
			[0, IN_THE_AIR],
			[10, { y: -10, tail: 0.05, feet: feet(-10, -18) }],
			[20, IN_THE_AIR]
		])
	},
	fall: { id: 'biosha_fall', callbacks: { 8: STOP }, frames: falling },
	jumpDown: { id: 'biosha_jump_down', callbacks: { 8: STOP }, frames: falling },
	land: {
		id: 'biosha_land',
		callbacks: { 2: [['hit', 10], ['fxAttach', 'smoke_small', 0, 5], SHAKE], 14: STOP },
		frames: between([
			[0, { y: -8, feet: feet(4, 0) }],
			[4, { y: 24, head: 0.12, tail: 0.08, feet: feet(12, 0) }],
			[14, {}]
		])
	},
	attack,
	big: attack,
	counter: attack,
	// Laughs before a skill, with the eye at full power.
	cast: {
		id: 'biosha_cast',
		frames: between([
			[0, {}],
			[6, { ...LAUGH_DOWN, y: 6, glow: 0.4 }],
			[10, LAUGH_UP],
			[14, LAUGH_DOWN],
			[18, LAUGH_UP],
			[22, { ...LAUGH_DOWN, glow: 0.8 }]
		])
	},
	release: {
		id: 'biosha_release',
		callbacks: { 12: STOP },
		frames: between([
			[0, { ...LAUGH_DOWN, glow: 1.4 }],
			[4, RELEASE],
			[12, RELEASE]
		])
	},
	dead: {
		id: 'biosha_dead',
		callbacks: { 16: [['fxAttach', 'smoke', -10, 5], SHAKE], 34: STOP },
		frames: between([
			[0, {}],
			[6, { x: 6, y: -6, tilt: 0.12, head: 0.2, arm: -0.6, sleeve: 0.6, glow: 1.6 }],
			[
				16,
				{
					x: 8,
					y: 34,
					tilt: -0.07,
					torso: 0.1,
					head: 0.14,
					arm: 0.1,
					sleeve: -0.2,
					tail: 0.06,
					glow: 0.4,
					feet: feet(14, 0)
				}
			],
			[
				26,
				{
					x: 8,
					y: 46,
					tilt: 0.04,
					torso: 0.18,
					head: 0.3,
					headY: 4,
					arm: 0.3,
					claw: 0.3,
					sleeve: -0.5,
					tail: 0.12,
					glow: 0,
					feet: feet(22, 0)
				}
			],
			[
				34,
				{
					x: 8,
					y: 48,
					tilt: 0.03,
					torso: 0.2,
					head: 0.34,
					headY: 5,
					arm: 0.34,
					claw: 0.3,
					sleeve: -0.55,
					tail: 0.12,
					glow: 0,
					feet: feet(24, 0)
				}
			]
		])
	}
};

/** The parts he only has in the final phase. */
export const RAGE_PARTS: readonly string[] = ['bladeFar', 'blade'];

/** His parts from back to front, with the drawing each one uses. */
export const BIOSHA_PARTS = [
	['shadow', 'shadow'],
	['bladeFar', 'bladeFar'],
	['sleeve', 'sleeve'],
	['farFrontShin', 'shinFar'],
	['farFrontThigh', 'thighFar'],
	['farMidShin', 'shinFar'],
	['farMidThigh', 'thighFar'],
	['farBackShin', 'shinFar'],
	['farBackThigh', 'thighFar'],
	['abdomen', 'abdomen'],
	['blade', 'blade'],
	['torso', 'torso'],
	['coreGlow', 'glow'],
	['chassis', 'chassis'],
	['nearBackShin', 'shin'],
	['nearBackThigh', 'thigh'],
	['nearMidShin', 'shin'],
	['nearMidThigh', 'thigh'],
	['head', 'head'],
	['eyeGlow', 'glow'],
	['nearFrontShin', 'shin'],
	['nearFrontThigh', 'thigh'],
	['arm', 'arm'],
	['claw', 'claw']
] as const;
