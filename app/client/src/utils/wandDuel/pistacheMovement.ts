/**
 * How Pistache moves in the fights: a chubby hatchling on two legs who waddles, with short stuffed arms and a head
 * that weighs more than he does. Each frame places his parts, in the format of the animation package (tx, ty, a, b,
 * c, d and alpha per part, 40 frames a second). He faces left, like every monster.
 *
 * Only the body is animated by hand: the hips lead and the rest follows. His feet stay where they step, his legs
 * reach them, and what hangs from him (curl, ear, crown, tail, belly and arms) is moved by its own weight.
 *
 * Units: the ones of his drawing (scripts/wand-duel/pistache.mjs), with the ground at y = 0 and up being negative.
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
export interface FighterAnimation {
	id: string;
	callbacks?: Record<number, (string | number)[][]>;
	frames: Frame[];
}

type Point = readonly [number, number];
type Eyes = 'open' | 'half' | 'shut' | 'sad';
/** A foot: how far it is from its place, how high over the ground, and its turn (over 0 with the toes up). */
type Foot = readonly [number, number, number];
const STILL: Foot = [0, 0, 0];

interface Pose {
	/** The hips. The feet do not follow them. */
	x?: number;
	y?: number;
	/** Turn of the whole body around the hips, in radians. Under 0 he leans to the front. */
	tilt?: number;
	/** The same lean, but bending: the hips stay straight and only the shoulders go. */
	bend?: number;
	/** How much he is squeezed: over 0 lower and wider, under 0 taller. */
	squash?: number;
	/** Turn of the head on the neck. */
	head?: number;
	headX?: number;
	headY?: number;
	/** From closed (0) to wide open (1). */
	mouth?: number;
	eyes?: Eyes;
	/** The arm of this side goes up under 0; the one of the wand, on the side he looks to, over 0. */
	arm?: number;
	farArm?: number;
	wand?: number;
	tail?: number;
	foot?: Foot;
	farFoot?: Foot;
	/** Air that comes from below when he falls, and lifts whatever hangs. */
	air?: number;
	/** The crown leaves the head (1) and goes to its own place and turn. */
	off?: number;
	crown?: Foot;
	/** How flat the body is against the ground when he lies on his belly. */
	flat?: number;
	shadow?: number;
}
type Feet = 'foot' | 'farFoot' | 'crown';
type PoseNumber = Exclude<keyof Pose, 'eyes' | Feet>;

/** Fight units per unit of the drawing. */
const SCALE = 0.32;
/** The middle of his feet in the drawing. Every other point is measured on it. */
const GROUND: Point = [57, 191];
const drawn = (x: number, y: number): Point => [x - GROUND[0], y - GROUND[1]];
const HIPS = drawn(57, 148);
const NECK = drawn(60, 82);
const SHOULDER = drawn(90, 99);
const FAR_SHOULDER = drawn(28, 97);
const TAIL = drawn(92, 151);
const HIP = drawn(76.4, 148);
const FAR_HIP = drawn(39.6, 147);
const ANKLE = drawn(74.4, 177.5);
const FAR_ANKLE = drawn(37.6, 177.5);
const CROWN = drawn(80, 33);
const EAR = drawn(80, 50);
const HAIR = drawn(50, 20);
const JAW = drawn(66, 58);
/** The ends of the sole, from the ankle. */
const TOES: Point = [-29, 13.5];
const HEEL: Point = [18, 13.5];
/** From the shoulder to what the paw holds. */
const GRIP: Point = [-15, 36];

const round = (n: number) => Math.round(n * 1000) / 1000;
const add = (p: Point, q: Point): Point => [p[0] + q[0], p[1] + q[1]];
const less = (p: Point, q: Point): Point => [p[0] - q[0], p[1] - q[1]];
const turned = ([x, y]: Point, angle: number): Point => [
	x * Math.cos(angle) - y * Math.sin(angle),
	x * Math.sin(angle) + y * Math.cos(angle)
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const ease = (t: number) => t * t * (3 - 2 * t);

function place([x, y]: Point, angle = 0, sx = 1, sy = 1, alpha?: number, bend = 0): PartPlacement {
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	return {
		tx: round(x * SCALE),
		ty: round(y * SCALE),
		a: round(cos * sx),
		b: round(sin * sx),
		c: round(-(sin + cos * bend) * sy),
		d: round((cos - sin * bend) * sy),
		...(alpha === undefined ? {} : { alpha })
	};
}

/** Where the joints of a pose are. */
function joints({ x = 0, y = 0, tilt = 0, bend = 0, squash = 0, flat = 1, ...p }: Pose) {
	const wide = (1 + squash * 0.6) * flat;
	const tall = 1 - squash;
	// Lying down the shoulders go in, under the body and over the back.
	const inward = ([px, py]: Point): Point => [HIPS[0] + (px - HIPS[0]) * flat, py];
	const hips = add(HIPS, [x, y]);
	const onBody = (point: Point) => {
		const [dx, dy] = less(point, HIPS);
		return add(hips, turned([dx * wide - bend * dy * tall, dy * tall], tilt));
	};
	return {
		hips,
		tilt,
		bend,
		wide,
		tall,
		neck: add(onBody(NECK), [p.headX ?? 0, p.headY ?? 0]),
		look: tilt + (p.head ?? 0),
		shoulder: onBody(inward(SHOULDER)),
		farShoulder: onBody(inward(FAR_SHOULDER)),
		hip: onBody(HIP),
		farHip: onBody(FAR_HIP),
		tail: onBody(TAIL)
	};
}
type Joints = ReturnType<typeof joints>;

const onHead = ({ neck, look }: Joints, point: Point) => add(neck, turned(less(point, NECK), look));

// ── What hangs from him ──

/** Something that hangs from a joint: how long it takes to swing, how soon it stops and how far it can go. */
interface Hanging {
	from(joints: Joints): Point;
	turn(joints: Joints): number;
	/** Its weight, seen from the joint. */
	reach: Point;
	period: number;
	stop: number;
	weight: number;
	most: number;
}
const still = () => 0;
const look = (j: Joints) => j.look;
const LOOSE = {
	hair: { from: j => onHead(j, HAIR), turn: look, reach: [-13, -7], period: 9, stop: 0.2, weight: 0.3, most: 0.45 },
	ear: { from: j => onHead(j, EAR), turn: look, reach: [13, -2], period: 7, stop: 0.26, weight: 0.42, most: 0.5 },
	crown: { from: j => onHead(j, CROWN), turn: look, reach: [4, -20], period: 6, stop: 0.4, weight: 0.12, most: 0.12 },
	tail: { from: j => j.tail, turn: j => j.tilt, reach: [28, 2], period: 14, stop: 0.24, weight: 0.4, most: 0.6 },
	arm: { from: j => j.shoulder, turn: still, reach: [10, 40], period: 13, stop: 0.36, weight: 0.42, most: 0.5 },
	farArm: { from: j => j.farShoulder, turn: still, reach: [-14, 40], period: 13, stop: 0.36, weight: 0.42, most: 0.5 }
} satisfies Record<string, Hanging>;
type LooseName = keyof typeof LOOSE;
type Loose = Record<LooseName | 'belly', number>;

/**
 * Follows something that hangs, frame by frame, as a weight on a spring. `again` is the frame where the animation
 * starts over, if it does: it goes round until the swing repeats itself.
 */
function swing(
	at: Point[],
	turn: number[],
	air: number[],
	h: Omit<Hanging, 'from' | 'turn'>,
	again?: number
): number[] {
	const last = at.length - 1;
	const pull = (2 * Math.PI) / h.period;
	const size = h.reach[0] ** 2 + h.reach[1] ** 2;
	const out = at.map(() => 0);
	let angle = turn[0];
	let speed = 0;
	for (let lap = 0; lap < (again === undefined ? 1 : 5); lap++) {
		for (let i = lap ? (again ?? 0) : 0; i <= last; i++) {
			const first = lap ? i === again : i === 0;
			const before = first ? (lap ? last : 0) : i - 1;
			const after = i < last ? i + 1 : (again ?? last);
			// The joint starts or stops, and the weight goes on the other way.
			const ax = at[after][0] - 2 * at[i][0] + at[before][0];
			const ay = at[after][1] - 2 * at[i][1] + at[before][1] + air[i];
			const push = (h.weight * (h.reach[1] * ax - h.reach[0] * ay)) / size;
			for (let k = 1; k <= 4; k++) {
				const goal = mix(turn[before], turn[i], k / 4);
				speed += (pull * pull * (goal - angle) - 2 * h.stop * pull * (speed - (turn[i] - turn[before])) + push) / 4;
				angle += speed / 4;
			}
			out[i] = clamp(angle - turn[i], -h.most, h.most);
		}
	}
	// He ends quiet, so that the next animation goes on from there.
	return again === undefined ? out.map((v, i) => v * Math.min(1, (last - i) / 6)) : out;
}

function hang(poses: Pose[], again?: number): Loose[] {
	const all = poses.map(joints);
	const air = poses.map(p => p.air ?? 0);
	const follow = ({ from, turn, ...h }: Hanging) => swing(all.map(from), all.map(turn), air, h, again);
	const parts = Object.fromEntries(Object.entries(LOOSE).map(([name, h]) => [name, follow(h)]));
	// The belly bounces when the body goes up and down.
	const belly = swing(
		all.map(j => j.hips),
		all.map(still),
		air.map(still),
		{ reach: [-1, 0], period: 9, stop: 0.24, weight: -0.008, most: 0.05 },
		again
	);
	return poses.map((_, i) => ({
		...(Object.fromEntries(Object.entries(parts).map(([name, turns]) => [name, turns[i]])) as Record<
			LooseName,
			number
		>),
		belly: belly[i]
	}));
}

// ── From a pose to the parts of a frame ──

function draw(pose: Pose, loose: Loose): Frame {
	const p: Pose = { ...pose, squash: (pose.squash ?? 0) + loose.belly };
	const j = joints(p);
	const { tilt } = j;
	const { mouth = 0, eyes = 'open', off = 0, crown = STILL, flat = 1, shadow = 1 } = p;
	const frame: Frame = {};

	frame.tail = place(j.tail, tilt + (p.tail ?? 0) + loose.tail);
	const leg = (name: string, hip: Point, socket: Point, ankle: Point, [dx, lift, turn]: Foot) => {
		// He steps on the heel and leaves with the toes: that end of the foot does not move.
		const end = turn > 0 ? HEEL : TOES;
		const foot = add(add(ankle, [dx, -lift]), less(end, turned(end, turn)));
		const [x, y] = less(foot, hip);
		const [restX, restY] = less(ankle, socket);
		const long = Math.hypot(x, y) / Math.hypot(restX, restY);
		frame[`${name}Leg`] = place(
			hip,
			Math.atan2(restX, restY) - Math.atan2(x, y),
			clamp(1 / Math.sqrt(long), 0.92, 1.14),
			clamp(long, 0.4, 1.35)
		);
		frame[`${name}Foot`] = place(foot, turn);
	};
	leg('near', j.hip, HIP, ANKLE, p.foot ?? STILL);
	leg('far', j.farHip, FAR_HIP, FAR_ANKLE, p.farFoot ?? STILL);
	const only = (shown: boolean) => (shown ? 1 : 0);
	// Lying down it is his back what is seen, and the arm of the other side is under it.
	const lying = flat < 0.95;
	frame.trunk = place(j.hips, tilt, j.wide, j.tall, only(!lying), j.bend);
	frame.back = place(j.hips, tilt, j.wide, j.tall, only(lying), j.bend);

	// The arms hang from the shoulders, so they only take a part of the lean.
	const lean = tilt * 0.5;
	const farArm = lean + (p.farArm ?? 0) + loose.farArm;
	frame.farArm = place(j.farShoulder, farArm, 1, 1, only(!lying));
	frame.underArm = place(j.farShoulder, farArm, 1, 1, only(lying));
	frame.wand = place(add(j.farShoulder, turned(GRIP, farArm)), farArm + (p.wand ?? 0));
	frame.nearArm = place(j.shoulder, lean + (p.arm ?? 0) + loose.arm);

	const sad = eyes === 'sad';
	const open = mouth > 0.3 && !sad;
	const [crownX, crownY] = onHead(j, CROWN);
	frame.crown = place(
		[mix(crownX, crown[0], off), mix(crownY, crown[1], off)],
		mix(j.look + loose.crown, crown[2], off)
	);
	frame.skull = place(j.neck, j.look);
	frame.ear = place(onHead(j, EAR), j.look + loose.ear);
	frame.hair = place(onHead(j, HAIR), j.look + loose.hair);
	frame.jawOpen = place(onHead(j, JAW), j.look + (1 - mouth) * 0.5, 1, 1, only(open));
	frame.jawShut = place(onHead(j, JAW), j.look, 1, 1, only(!open));
	frame.face = place(j.neck, j.look, 1, 1, only(!sad));
	frame.faceSad = place(j.neck, j.look, 1, 1, only(sad));
	frame.eyes = place(j.neck, j.look, 1, 1, only(eyes === 'open'));
	frame.eyesHalf = place(j.neck, j.look, 1, 1, only(eyes === 'half'));
	frame.eyesShut = place(j.neck, j.look, 1, 1, only(eyes === 'shut'));

	// Only drawn where the page asks for the shadow; the fights draw their own.
	frame.shadow = place([(p.x ?? 0) * 0.6, 0], 0, shadow, shadow);
	return frame;
}

const act = (poses: Pose[], again?: number): Frame[] => {
	const loose = hang(poses, again);
	return poses.map((p, i) => draw(p, loose[i]));
};
const loop = (n: number, build: (t: number, i: number) => Pose) =>
	act(
		Array.from({ length: n }, (_, i) => build(i / n, i)),
		0
	);

// ── Between key poses ──

type Keys = readonly (readonly [number, Pose])[];
const NUMBERS: readonly PoseNumber[] = [
	'x',
	'y',
	'tilt',
	'bend',
	'squash',
	'head',
	'headX',
	'headY',
	'mouth',
	'arm',
	'farArm',
	'wand',
	'tail',
	'air',
	'off',
	'flat',
	'shadow'
];
const FEET: readonly Feet[] = ['foot', 'farFoot', 'crown'];
const REST: Partial<Record<PoseNumber, number>> = { flat: 1, shadow: 1 };
/** Frames that each part arrives after the hips: a movement goes up the body, it does not start all at once. */
const LATE: Partial<Record<PoseNumber, number>> = { bend: 0.5, head: 1.5, headX: 1, headY: 1, tail: 2 };

/** A line through the keys that slows down only where the movement turns back, and never goes past a key. */
function curve(times: number[], values: number[]): (time: number) => number {
	const pace = values.slice(1).map((v, i) => (v - values[i]) / (times[i + 1] - times[i]));
	const slope = values.map((_, i) => {
		const [a, b] = [pace[i - 1], pace[i]];
		return a === undefined || b === undefined || a * b <= 0 ? 0 : (2 * a * b) / (a + b);
	});
	return time => {
		let k = 0;
		while (k < times.length - 2 && times[k + 1] <= time) k++;
		const span = times[k + 1] - times[k];
		const t = clamp((time - times[k]) / span, 0, 1);
		const u = 1 - t;
		return (
			values[k] * (1 + 2 * t) * u * u +
			slope[k] * span * t * u * u +
			values[k + 1] * t * t * (3 - 2 * t) -
			slope[k + 1] * span * t * t * u
		);
	};
}

/** Every frame between key poses: [[frame, pose], …], the first one at 0. The eyes change at each key. */
function between(keys: Keys): Pose[] {
	const times = keys.map(([at]) => at);
	const last = times[times.length - 1];
	const numbers = NUMBERS.map(name => {
		const late = LATE[name] ?? 0;
		const at = curve(
			times,
			keys.map(([, p]) => p[name] ?? REST[name] ?? 0)
		);
		// What arrives late still gets to the last pose on time.
		return [name, (i: number) => at(Math.max(0, i - late * Math.min(1, (last - i) / (3 * late + 1))))] as const;
	});
	const feet = FEET.map(name => {
		const [x, y, turn] = [0, 1, 2].map(n =>
			curve(
				times,
				keys.map(([, p]) => (p[name] ?? STILL)[n])
			)
		);
		return [name, (i: number): Foot => [x(i), y(i), turn(i)]] as const;
	});
	return Array.from({ length: last + 1 }, (_, i) => ({
		...Object.fromEntries([...numbers, ...feet].map(([name, at]) => [name, at(i)])),
		eyes: keys.filter(([at]) => at <= i).pop()?.[1].eyes
	}));
}

/** `then` repeats from one of its frames to the end until the fight asks for something else. */
const GO = (frame: number) => [['gotoAndPlay', frame]];
const STOP = [['stop']];
const SHAKE = ['fxShake', 3, 0.8, 0.5];
const turn = (t: number, phase = 0) => Math.cos((t - phase) * Math.PI * 2);

// ── Quiet ──

/** Closes his eyes for a moment at each of those frames. */
const blink = (i: number, ...starts: number[]): Eyes => {
	const since = Math.min(...starts.map(at => (i >= at ? i - at : 99)));
	if (since > 5) return 'open';
	return since < 1 || since > 4 ? 'half' : 'shut';
};

/** Breathes, and goes from one foot to the other without lifting them. */
const stand = loop(120, (t, i) => ({
	x: 1.8 * turn(t, 0.2),
	y: 0.5 * turn(t * 2, 0.7),
	tilt: 0.012 * turn(t, 0.24),
	bend: 0.012 * turn(t, 0.3),
	squash: 0.013 * turn(t * 2, 0.1),
	head: 0.03 * turn(t, 0.42) + 0.012 * turn(t * 3, 0.1),
	headY: 0.8 * turn(t * 2, 0.24),
	eyes: blink(i, 26, 88, 97),
	arm: -0.05 - 0.035 * turn(t * 2, 0.32) - 0.02 * turn(t, 0.3),
	farArm: 0.05 + 0.035 * turn(t * 2, 0.32) - 0.02 * turn(t, 0.3),
	tail: 0.13 * turn(t * 2, 0.4) + 0.05 * turn(t, 0.1)
}));

// ── On his way ──

interface Gait {
	/** How far the foot goes to each side of its place. */
	stride: number;
	lift: number;
	/** How much of the cycle each foot is on the ground. */
	ground: number;
	/** How much the heel goes up behind. */
	kick: number;
}
const footAt = (time: number, { stride, lift, ground, kick }: Gait): Foot => {
	const t = ((time % 1) + 1) % 1;
	if (t < ground) {
		// On the ground it goes back at a steady pace, from the heel to the toes.
		const k = t / ground;
		const roll = k < 0.2 ? 0.28 * (1 - k / 0.2) : -kick * ease(clamp((k - 0.62) / 0.38, 0, 1));
		return [mix(-stride, stride, k), 0, roll];
	}
	const k = (t - ground) / (1 - ground);
	return [
		mix(stride, -stride, ease(k)),
		lift * Math.sin(k * Math.PI) ** 0.9,
		mix(-kick, 0.28, ease(clamp(k * 1.15 - 0.1, 0, 1)))
	];
};

/** He waddles: the body goes over the foot that holds him, and the head stays almost where it was. */
const walk = loop(20, t => {
	const steps: Gait = { stride: 14, lift: 5.5, ground: 0.6, kick: 0.5 };
	return {
		foot: footAt(t, steps),
		farFoot: footAt(t + 0.5, steps),
		x: 2.6 * turn(t, 0.3),
		y: 0.6 - 2.3 * turn(t * 2, 0.62),
		tilt: 0.062 * turn(t, 0.32),
		bend: -0.03 + 0.03 * turn(t, 0.42),
		squash: -0.014 * turn(t * 2, 0.7),
		head: -0.05 * turn(t, 0.36) + 0.02 * turn(t * 2, 0.3),
		headY: -0.9 * turn(t * 2, 0.86),
		arm: -0.13 + 0.27 * turn(t, 0.64),
		farArm: 0.13 + 0.27 * turn(t, 0.14),
		tail: -0.12 * turn(t, 0.45)
	};
});

/** Short quick steps with the arms away from the body, like a child who has just learnt to run. */
const run = loop(12, t => {
	const steps: Gait = { stride: 19, lift: 10, ground: 0.4, kick: 0.95 };
	return {
		foot: footAt(t, steps),
		farFoot: footAt(t + 0.5, steps),
		x: 2 * turn(t, 0.2),
		y: -3 - 4.4 * turn(t * 2, 0.9),
		tilt: -0.12 + 0.05 * turn(t, 0.22),
		bend: -0.06 + 0.03 * turn(t, 0.32),
		squash: 0.035 * turn(t * 2, 0.44),
		head: 0.09 - 0.045 * turn(t, 0.28),
		headY: 1.2 * turn(t * 2, 0.6),
		arm: -0.62 + 0.3 * turn(t, 0.55),
		farArm: 0.62 + 0.3 * turn(t, 0.05),
		wand: -0.2,
		tail: 0.1 - 0.16 * turn(t, 0.35)
	};
});

// ── In the air ──

const TUCKED: Pose = {
	y: -2,
	squash: -0.02,
	bend: -0.03,
	head: 0.04,
	arm: -0.95,
	farArm: 0.95,
	wand: -0.3,
	tail: -0.2,
	foot: [-7, 9, 0.1],
	farFoot: [-3, 12, 0.22],
	shadow: 0.8
};
/** Paddles slowly, for when the fight keeps him up there. */
const paddle = (from: Pose, frames: number, build: (t: number) => Pose): Pose[] =>
	Array.from({ length: frames }, (_, i) => ({ ...from, ...build((i + 1) / frames) }));
const jump: FighterAnimation = {
	id: 'pistache_jump',
	callbacks: { 48: GO(13) },
	frames: act(
		[
			...between([
				// The fight takes him off the ground at once: he is already pushing.
				[0, { y: 6, squash: 0.1, arm: 0.1, farArm: -0.1, eyes: 'half' }],
				[
					3,
					{
						y: -7,
						squash: -0.09,
						bend: -0.04,
						arm: -0.5,
						farArm: 0.5,
						head: 0.06,
						foot: [4, 0, -0.6],
						farFoot: [2, 0, -0.45]
					}
				],
				[12, TUCKED]
			]),
			...paddle(TUCKED, 36, t => ({
				y: -2 - 1.6 * Math.sin(t * Math.PI * 2),
				arm: -0.95 - 0.2 * Math.sin(t * Math.PI * 4),
				farArm: 0.95 + 0.2 * Math.sin(t * Math.PI * 4),
				foot: [
					-7 + 5 * Math.sin(t * Math.PI * 2),
					9 + 2 * Math.sin(t * Math.PI * 2),
					0.1 - 0.12 * Math.sin(t * Math.PI * 2)
				],
				farFoot: [
					-3 - 5 * Math.sin(t * Math.PI * 2),
					12 - 2 * Math.sin(t * Math.PI * 2),
					0.22 + 0.12 * Math.sin(t * Math.PI * 2)
				]
			}))
		],
		13
	)
};
/** Comes down with everything up, looking for the ground with his feet. */
const FALLING: Pose = {
	y: -5,
	squash: -0.05,
	bend: 0.03,
	head: -0.04,
	mouth: 0.9,
	arm: -1.5,
	farArm: 1.55,
	wand: -0.5,
	tail: -0.45,
	air: -5,
	foot: [3, 0, -0.38],
	farFoot: [-4, 2, -0.2],
	shadow: 0.8
};
const fall: FighterAnimation = {
	id: 'pistache_fall',
	callbacks: { 32: GO(9) },
	frames: act(
		[
			...between([
				[0, TUCKED],
				[8, FALLING]
			]),
			...paddle(FALLING, 24, t => ({
				arm: -1.5 + 0.12 * Math.sin(t * Math.PI * 6),
				farArm: 1.55 - 0.12 * Math.sin(t * Math.PI * 6 + 0.8),
				foot: [3 + 3 * Math.sin(t * Math.PI * 2), 0, -0.38],
				farFoot: [-4 - 3 * Math.sin(t * Math.PI * 2), 2, -0.2]
			}))
		],
		9
	)
};
const land: FighterAnimation = {
	id: 'pistache_land',
	callbacks: { 1: [['hit', 10], ['fxAttach', 'smoke_small', 0, 5], SHAKE], 24: STOP },
	frames: act(
		between([
			[0, { y: -3, squash: -0.05, mouth: 0.9, arm: -1.45, farArm: 1.5, wand: -0.5, tail: -0.4 }],
			[3, { y: 7, squash: 0.13, bend: -0.03, headY: 2, eyes: 'shut', arm: -1, farArm: 1.05, wand: -0.4 }],
			[6, { y: 9, squash: 0.15, bend: -0.06, head: -0.05, headY: 4, eyes: 'shut', arm: -0.25, farArm: 0.25 }],
			[12, { y: -2, squash: -0.035, bend: 0.01, head: 0.03, headY: -1, eyes: 'half', arm: 0.04, farArm: -0.04 }],
			[18, { y: 0.8, squash: 0.01, headY: 0.5, arm: -0.05, farArm: 0.05 }],
			[24, {}]
		])
	)
};

// ── In the fight ──

const attack: FighterAnimation = {
	// Takes his weight to the foot behind, jumps on the other one and slaps with the whole arm.
	id: 'pistache_attack',
	callbacks: { 12: [['hit', 10], SHAKE], 34: STOP },
	frames: act(
		between([
			[0, {}],
			[
				6,
				{
					x: 9,
					y: 4,
					tilt: 0.06,
					bend: 0.1,
					squash: 0.06,
					head: -0.06,
					eyes: 'half',
					arm: -0.35,
					farArm: 1.7,
					wand: -0.3,
					farFoot: [0, 0, 0.2]
				}
			],
			[
				9,
				{
					x: 11,
					y: 6,
					tilt: 0.08,
					bend: 0.13,
					squash: 0.09,
					head: -0.08,
					eyes: 'half',
					arm: -0.45,
					farArm: 2.05,
					wand: -0.2,
					farFoot: [-3, 4, 0.3]
				}
			],
			[
				12,
				{
					x: -15,
					y: -6,
					tilt: -0.1,
					bend: -0.08,
					squash: -0.07,
					head: 0.03,
					mouth: 1,
					arm: -0.7,
					farArm: 1.15,
					wand: -0.8,
					foot: [0, 0, -0.55],
					farFoot: [-22, 7, 0.25]
				}
			],
			[
				15,
				{
					x: -26,
					y: 5,
					tilt: -0.13,
					bend: -0.14,
					squash: 0.06,
					head: 0.05,
					headX: -2,
					mouth: 1,
					arm: -0.95,
					farArm: 0.2,
					wand: -1.1,
					foot: [0, 0, -0.8],
					farFoot: [-27, 0, 0]
				}
			],
			[
				20,
				{
					x: -23,
					y: 3,
					tilt: -0.08,
					bend: -0.08,
					squash: 0.02,
					head: 0.05,
					mouth: 0.6,
					arm: -0.4,
					farArm: -0.05,
					wand: -0.5,
					foot: [-2, 0, -0.55],
					farFoot: [-27, 0, 0]
				}
			],
			[
				26,
				{
					x: -8,
					y: 0,
					tilt: 0.02,
					bend: 0.02,
					head: 0,
					arm: 0.05,
					farArm: 0.12,
					foot: [0, 0, -0.1],
					farFoot: [-14, 5, 0.1]
				}
			],
			[30, { x: 2, y: 1.5, bend: 0.015, squash: 0.012, arm: -0.05, farArm: 0.04, farFoot: [-1, 0, 0.06] }],
			[34, {}]
		])
	)
};

const hit: FighterAnimation = {
	// The blow takes the belly first; the head and the arms arrive later and he looks for a foot to hold himself.
	id: 'pistache_hit',
	callbacks: { 26: STOP },
	frames: act(
		between([
			[0, { x: 5, tilt: 0.02, bend: 0.03, head: -0.05, eyes: 'shut', arm: 0.06, farArm: 0.2 }],
			[
				4,
				{
					x: 15,
					y: 1,
					tilt: 0.1,
					bend: 0.13,
					squash: -0.02,
					head: 0.12,
					eyes: 'shut',
					arm: -0.65,
					farArm: 0.75,
					wand: 0.2,
					foot: [5, 5, -0.2],
					farFoot: [0, 0, 0.18]
				}
			],
			[
				8,
				{
					x: 15,
					y: 4,
					tilt: 0.07,
					bend: 0.05,
					squash: 0.05,
					head: 0.02,
					eyes: 'sad',
					arm: -0.5,
					farArm: 0.55,
					foot: [15, 0, 0],
					farFoot: [0, 0, 0.05]
				}
			],
			[
				14,
				{
					x: 9,
					y: 3,
					tilt: -0.02,
					bend: -0.05,
					squash: 0.03,
					head: -0.07,
					eyes: 'sad',
					arm: 0.02,
					farArm: 0.06,
					foot: [15, 0, -0.1]
				}
			],
			[20, { x: 3, y: 0, bend: -0.01, head: 0.02, eyes: 'half', arm: -0.04, farArm: 0.04, foot: [6, 4, -0.1] }],
			[26, {}]
		])
	)
};

const dodge: FighterAnimation = {
	// The fight throws him backwards for twenty frames.
	id: 'pistache_dodge',
	callbacks: { 26: STOP },
	frames: act(
		between([
			[0, { x: 2, y: 5, squash: 0.08, bend: 0.04 }],
			[
				4,
				{
					x: 3,
					y: -5,
					tilt: 0.1,
					bend: 0.08,
					squash: -0.07,
					head: 0.03,
					mouth: 0.9,
					arm: -0.9,
					farArm: 1.1,
					foot: [-8, 3, 0.1],
					farFoot: [-15, 7, 0.3]
				}
			],
			[
				11,
				{
					x: 2,
					y: -1,
					tilt: 0.07,
					bend: 0.02,
					head: -0.04,
					mouth: 0.9,
					arm: -1.2,
					farArm: 1.25,
					foot: [-9, 9, 0.22],
					farFoot: [-12, 12, 0.35]
				}
			],
			[
				17,
				{ y: -4, tilt: 0.02, squash: -0.04, mouth: 0.5, arm: -1, farArm: 1, foot: [1, 0, -0.2], farFoot: [-2, 1, -0.1] }
			],
			[21, { y: 5, squash: 0.08, bend: -0.03, headY: 2, arm: -0.3, farArm: 0.3 }],
			[26, {}]
		])
	)
};

/** Hides his head between the shoulders and covers his belly. */
const HIDDEN: Pose = {
	x: 4,
	y: 7,
	tilt: 0.03,
	bend: -0.05,
	squash: 0.09,
	head: -0.1,
	headY: 7,
	eyes: 'shut',
	arm: 0.4,
	farArm: -0.42,
	wand: 0.3
};
const guard: FighterAnimation = {
	id: 'pistache_guard',
	callbacks: { 30: STOP },
	frames: act(
		between([
			[0, {}],
			[5, HIDDEN],
			[9, { ...HIDDEN, y: 8, squash: 0.1 }],
			[17, { ...HIDDEN, y: 6, squash: 0.08, headY: 5, eyes: 'half' }],
			[24, { y: -1, squash: -0.015, head: 0.02, arm: -0.06, farArm: 0.06 }],
			[30, {}]
		])
	)
};

// ── With the wand ──

const RAISED: Pose = {
	x: 4,
	y: 1,
	tilt: 0.03,
	bend: 0.05,
	squash: -0.02,
	head: 0.02,
	eyes: 'half',
	arm: -0.28,
	farArm: 1.55,
	wand: -1.75,
	tail: -0.12
};
const cast: FighterAnimation = {
	// Raises the wand and goes round with it, with his eyes half closed, until the spell is ready.
	id: 'pistache_cast',
	callbacks: { 59: GO(20) },
	frames: act(
		[
			...between([
				[0, {}],
				[4, { x: 3, y: 4, bend: -0.03, squash: 0.05, head: -0.05, eyes: 'half', arm: 0.05, farArm: -0.1 }],
				[12, { ...RAISED, y: -1, squash: -0.05, farArm: 1.72, wand: -1.6 }],
				[19, RAISED]
			]),
			...paddle(RAISED, 40, t => ({
				y: 1 - 0.8 * Math.sin(t * Math.PI * 4),
				squash: -0.02 - 0.012 * Math.sin(t * Math.PI * 4 + 0.5),
				head: 0.02 + 0.02 * Math.sin(t * Math.PI * 2),
				arm: -0.28 - 0.06 * Math.sin(t * Math.PI * 4),
				farArm: 1.55 + 0.1 * Math.sin(t * Math.PI * 4),
				wand: -1.75 + 0.2 * Math.sin(t * Math.PI * 4)
			}))
		],
		20
	)
};
const POINTED: Pose = {
	x: -9,
	y: 3,
	tilt: -0.06,
	bend: -0.08,
	squash: 0.02,
	head: 0.05,
	headX: -1,
	mouth: 1,
	arm: -0.6,
	farArm: 1.05,
	wand: -1.95,
	foot: [0, 0, -0.2],
	farFoot: [-10, 0, 0]
};
const release: FighterAnimation = {
	id: 'pistache_release',
	callbacks: { 44: STOP },
	frames: act(
		between([
			[0, RAISED],
			[3, { ...RAISED, x: 7, bend: 0.1, farArm: 1.85, wand: -1.5, farFoot: [-4, 3, 0.2] }],
			[7, POINTED],
			// What comes out of the wand pushes him back a little.
			[11, { ...POINTED, x: -5, y: 2, bend: -0.02, farArm: 1.22, wand: -1.85, head: 0.02 }],
			[17, { ...POINTED, x: -8, farArm: 1.06 }],
			[30, { ...POINTED, x: -7.4, y: 2.4, farArm: 1.02, mouth: 0.6 }],
			[38, { x: -3, y: 1, bend: -0.01, arm: -0.1, farArm: 0.3, wand: -0.4, farFoot: [-6, 4, 0.05] }],
			[44, {}]
		])
	)
};

// ── Asleep and beaten ──

const sleep = loop(100, t => ({
	y: 7 + 0.6 * turn(t, 0.05),
	squash: 0.1 + 0.022 * turn(t, 0.05),
	bend: -0.05,
	head: -0.12 + 0.02 * turn(t, 0.16),
	headX: -1,
	headY: 6 + 1.6 * turn(t, 0.12),
	eyes: 'shut' as const,
	arm: 0.1 - 0.02 * turn(t, 0.2),
	farArm: -0.1 + 0.02 * turn(t, 0.2),
	tail: 0.3 + 0.03 * turn(t, 0.2)
}));

/** Lying on his belly, with his cheek on the ground and the crown gone. */
const FALLEN: Pose = {
	x: 34,
	y: 10,
	tilt: -1.6,
	flat: 0.8,
	head: 1.25,
	headX: 2,
	headY: 10,
	eyes: 'sad',
	arm: 1.45,
	farArm: 2,
	wand: -0.8,
	tail: 0.35,
	foot: [88, 0, -1.5],
	farFoot: [116, 1, -1.35],
	off: 1,
	crown: [-96, -14, -0.5],
	shadow: 1.2
};
const dead: FighterAnimation = {
	id: 'pistache_dead',
	callbacks: { 20: [['fxAttach', 'smoke', -10, 5], SHAKE], 46: STOP },
	frames: act(
		between([
			[0, { x: 5, bend: 0.03, head: -0.04, eyes: 'sad', farArm: 0.2 }],
			[
				5,
				{
					x: 14,
					y: 0,
					tilt: 0.08,
					bend: 0.12,
					squash: -0.03,
					head: 0.12,
					eyes: 'sad',
					arm: -0.8,
					farArm: 0.9,
					farFoot: [0, 0, 0.2]
				}
			],
			[
				11,
				{
					x: 10,
					y: 6,
					tilt: 0,
					bend: -0.04,
					squash: 0.06,
					head: -0.12,
					eyes: 'sad',
					arm: -0.2,
					farArm: 0.3,
					foot: [16, 3, -0.25],
					farFoot: [26, 4, -0.25]
				}
			],
			// His feet leave the ground and he comes down on his belly.
			[
				15,
				{
					x: 21,
					y: 8,
					tilt: -0.72,
					bend: -0.03,
					squash: 0.03,
					flat: 0.92,
					head: 0.45,
					headX: 1,
					headY: 6,
					eyes: 'sad',
					arm: 0.35,
					farArm: 1.15,
					wand: -0.4,
					tail: 0.15,
					foot: [46, 13, -0.75],
					farFoot: [64, 11, -0.65],
					crown: [-50, -100, -0.3],
					shadow: 1.1
				}
			],
			[20, { ...FALLEN, y: 13, headY: 14, off: 0.4, crown: [-70, -60, -0.6] }],
			[24, { ...FALLEN, y: 6, headY: 6, tilt: -1.54, tail: 0.6, crown: [-84, -34, -1.6] }],
			[29, { ...FALLEN, y: 11, headY: 11, crown: [-92, -13, -2.2] }],
			[34, { ...FALLEN, y: 9.4, crown: [-97, -17, -1.2] }],
			[46, FALLEN]
		])
	)
};

export const pistacheAnimations: Record<string, FighterAnimation> & { stand: FighterAnimation } = {
	stand: { id: 'pistache_stand', frames: stand },
	walk: { id: 'pistache_walk', frames: walk },
	run: { id: 'pistache_run', frames: run },
	hit,
	dodge,
	guard,
	jump,
	fly: jump,
	fall,
	jumpDown: fall,
	land,
	attack,
	big: attack,
	air: fall,
	// What the fight asks from whoever avoids a spell.
	special: guard,
	cast,
	release,
	sleep: { id: 'pistache_sleep', frames: sleep },
	dead
};

/** His parts from back to front, each one with its drawing. The wand is only there when he has one. */
export const PISTACHE_PARTS: readonly (readonly [part: string, drawing: string])[] = [
	['shadow', 'shadow'],
	['tail', 'tail'],
	['farFoot', 'farFoot'],
	['farLeg', 'farLeg'],
	['nearFoot', 'foot'],
	['nearLeg', 'leg'],
	['underArm', 'farArm'],
	['trunk', 'trunk'],
	['back', 'back'],
	['wand', 'wand'],
	['farArm', 'farArm'],
	['crown', 'crown'],
	['skull', 'skull'],
	['ear', 'ear'],
	['hair', 'hair'],
	['jawOpen', 'jawOpen'],
	['jawShut', 'jawShut'],
	['face', 'face'],
	['faceSad', 'faceSad'],
	['eyes', 'eyes'],
	['eyesHalf', 'eyesHalf'],
	['eyesShut', 'eyesShut'],
	['nearArm', 'arm']
];
