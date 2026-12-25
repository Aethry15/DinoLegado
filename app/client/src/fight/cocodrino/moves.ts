/**
 * Moves of the Cocodrino, the crocodile of the lake in the Isla de Jazz. As with the Wistiti, there is a pose for
 * every instant and `body.ts` bends the back, the tail and the legs from it.
 *
 * Every measure is in the units of the drawing (10 per pixel of the fight), with the ground on y = 0. It looks left.
 */
import type { PoseKey } from '../motion.ts';
import { poseCurve } from '../motion.ts';

const { sin, max, min, PI } = Math;

export interface Pose {
	/** Hips, shoulders and nape. */
	hx: number;
	hy: number;
	sx: number;
	sy: number;
	nx: number;
	ny: number;
	/** Turn of the head and opening of the mouth, in degrees. */
	hr: number;
	jw: number;
	/** Arch of the back and thickness of the body. */
	ar: number;
	ap: number;
	/** Feet, with their angle: near and far hand, near and far hind foot. */
	ax: number;
	ay: number;
	aa: number;
	bx: number;
	by: number;
	ba: number;
	cx: number;
	cy: number;
	ca: number;
	dx: number;
	dy: number;
	da: number;
	/** The whole body: place and turn. */
	gx: number;
	gy: number;
	gr: number;
}

export type Eye = 'normal' | 'furia' | 'parpadeo' | 'golpe' | 'vencido';
export type TailShape = 'calma' | 'paso' | 'carrera' | 'alta' | 'suelo';
/** Marks of the teeth: place, turn and how far they have closed, from 0 to 1. */
export type Bite = readonly [x: number, y: number, turn: number, closed: number];

export interface Move {
	frames: number;
	/** The move starts again at its end instead of stopping there. */
	loops?: boolean;
	pose: (frame: number) => Pose;
	eye: (frame: number) => Eye;
	tail: (frame: number) => TailShape;
	/** Frame of the impact and the arguments the renderer gives to its hit. */
	hit?: { frame: number; args: readonly number[]; shake?: boolean };
	/** Frame when the body crashes against the ground: it shakes the screen and raises dust. */
	crash?: number;
	bite?: (frame: number) => Bite | null;
}

export const REST: Readonly<Pose> = {
	hx: 150,
	hy: -158,
	sx: -62,
	sy: -166,
	nx: -150,
	ny: -196,
	hr: 0,
	jw: 0,
	ar: 8,
	ap: 1,
	ax: -86,
	ay: -26,
	aa: 0,
	bx: 0,
	by: -26,
	ba: 0,
	cx: 128,
	cy: -26,
	ca: 0,
	dx: 222,
	dy: -26,
	da: 0,
	gx: 0,
	gy: 0,
	gr: 0
};
export const POSE_KEYS = Object.keys(REST) as (keyof Pose)[];

const wave = (frame: number, period: number, delay = 0) => sin(2 * PI * (frame / period - delay));
const through = (keys: PoseKey<Pose>[], period?: number) => poseCurve(REST, keys, period);

const WALK = 34;
/** Part of the step that the foot spends in the air. */
const LIFTED = 0.42;
const STRIDE = 44;

/** A step of the walk: the foot stays on the ground while the body goes forward and then swings to the front. */
function step(frame: number, delay: number, x: number) {
	const t = (frame / WALK + delay) % 1;
	if (t < 1 - LIFTED) return [x - STRIDE + (2 * STRIDE * t) / (1 - LIFTED), -26, 0] as const;
	const u = (t - 1 + LIFTED) / LIFTED;
	const slide = (2 * STRIDE * LIFTED) / (1 - LIFTED);
	const u2 = u * u;
	const u3 = u2 * u;
	return [
		(2 * u3 - 3 * u2 + 1) * (x + STRIDE) +
			(u3 - 2 * u2 + u) * slide +
			(3 * u2 - 2 * u3) * (x - STRIDE) +
			(u3 - u2) * slide,
		-26 - 34 * sin(PI * u),
		-26 * sin(PI * min(1, u * 1.3))
	] as const;
}

function walkingFeet(frame: number) {
	const [ax, ay, aa] = step(frame, 0, -78);
	const [bx, by, ba] = step(frame, 0.5, -22);
	const [cx, cy, ca] = step(frame, 0.55, 138);
	const [dx, dy, da] = step(frame, 1.05, 200);
	return { ax, ay, aa, bx, by, ba, cx, cy, ca, dx, dy, da };
}

export const MOVES = {
	stand: {
		frames: 104,
		loops: true,
		eye: f => (f > 78 && f < 83 ? 'parpadeo' : 'normal'),
		tail: () => 'calma',
		pose: f => {
			const chew = max(0, wave(f, 104, 0.42));
			return {
				...REST,
				sy: REST.sy + 5 * wave(f, 52),
				hy: REST.hy + 4 * wave(f, 52, 0.12),
				ar: 9 + 4 * wave(f, 52, 0.05),
				nx: REST.nx + 5 * wave(f, 104, 0.1),
				ny: REST.ny + 7 * wave(f, 52, 0.1) + 4 * wave(f, 104),
				hr: 3.2 * wave(f, 104, 0.2) + 1.5 * wave(f, 52, 0.2) + 3 * chew,
				jw: 3 + 13 * chew * chew + 1.6 * wave(f, 52, 0.3)
			};
		}
	},
	sleep: {
		frames: 96,
		loops: true,
		eye: () => 'parpadeo',
		tail: () => 'suelo',
		pose: f => ({
			...REST,
			sy: -104 + 5 * wave(f, 96),
			hy: -104 + 4 * wave(f, 96, 0.1),
			ar: 8 + 7 * wave(f, 96, 0.02),
			nx: -152,
			ny: -92 + 4 * wave(f, 96, 0.1),
			hr: -1 + 1.2 * wave(f, 96, 0.15),
			jw: 2 + 3 * max(0, wave(f, 96, 0.2)),
			ax: -150,
			ay: -24,
			bx: -104,
			by: -24,
			cx: 92,
			cy: -24,
			dx: 170,
			dy: -24
		})
	},
	walk: {
		frames: WALK,
		loops: true,
		eye: () => 'normal',
		tail: () => 'paso',
		pose: f => ({
			...REST,
			...walkingFeet(f),
			sy: REST.sy + 6 * wave(f, 17, 0.1),
			hy: REST.hy + 6 * wave(f, 17, 0.35),
			sx: REST.sx + 5 * wave(f, 34),
			hx: REST.hx - 5 * wave(f, 34),
			ar: 8 + 4 * wave(f, 17, 0.2),
			ny: REST.ny + 8 * wave(f, 17, 0.2),
			nx: REST.nx + 4 * wave(f, 34),
			hr: 3 * wave(f, 17, 0.3) + 2 * wave(f, 34),
			jw: 4 + 3 * wave(f, 17, 0.4)
		})
	},
	// It runs low, gathering and stretching, with the mouth half open.
	run: {
		frames: 18,
		loops: true,
		eye: () => 'furia',
		tail: () => 'carrera',
		pose: through(
			[
				[
					0,
					{
						sx: -86,
						sy: -160,
						hx: 138,
						hy: -150,
						ar: 4,
						nx: -190,
						ny: -176,
						hr: 6,
						jw: 16,
						gy: -6,
						ax: -168,
						ay: -52,
						aa: -14,
						bx: -128,
						by: -66,
						ba: -20,
						cx: 214,
						cy: -26,
						ca: 14,
						dx: 262,
						dy: -30,
						da: 22
					}
				],
				[
					3.5,
					{
						sx: -96,
						sy: -172,
						hx: 134,
						hy: -168,
						ar: -6,
						nx: -206,
						ny: -190,
						hr: 3,
						jw: 20,
						gy: -34,
						ax: -206,
						ay: -44,
						aa: -8,
						bx: -166,
						by: -48,
						ba: -8,
						cx: 250,
						cy: -40,
						ca: 52,
						dx: 286,
						dy: -58,
						da: 60
					}
				],
				[
					7,
					{
						sx: -84,
						sy: -146,
						hx: 120,
						hy: -172,
						ar: 10,
						nx: -186,
						ny: -160,
						hr: 9,
						jw: 13,
						gy: -4,
						ax: -158,
						ay: -26,
						aa: 0,
						bx: -120,
						by: -26,
						ba: 0,
						cx: 196,
						cy: -84,
						ca: 46,
						dx: 232,
						dy: -94,
						da: 46
					}
				],
				[
					11,
					{
						sx: -66,
						sy: -150,
						hx: 104,
						hy: -170,
						ar: 12,
						nx: -164,
						ny: -168,
						hr: 11,
						jw: 10,
						gy: 0,
						ax: -52,
						ay: -26,
						aa: 8,
						bx: -10,
						by: -28,
						ba: 16,
						cx: 84,
						cy: -58,
						ca: -14,
						dx: 128,
						dy: -60,
						da: -12
					}
				],
				[
					14.5,
					{
						sx: -70,
						sy: -164,
						hx: 118,
						hy: -146,
						ar: 9,
						nx: -170,
						ny: -184,
						hr: 8,
						jw: 12,
						gy: 0,
						ax: -34,
						ay: -72,
						aa: 34,
						bx: -6,
						by: -82,
						ba: 40,
						cx: 86,
						cy: -26,
						ca: 0,
						dx: 138,
						dy: -26,
						da: 0
					}
				]
			],
			18
		)
	},
	jump: {
		frames: 18,
		loops: true,
		eye: () => 'furia',
		tail: () => 'alta',
		pose: f => ({
			...REST,
			sx: -96,
			sy: -196 + 4 * wave(f, 18),
			hx: 122,
			hy: -164,
			ar: 0,
			nx: -196,
			ny: -236 + 5 * wave(f, 18, 0.2),
			hr: 14 + 3 * wave(f, 18, 0.3),
			jw: 34 + 7 * wave(f, 18, 0.4),
			ax: -150 + 6 * wave(f, 18),
			ay: -104,
			aa: -28,
			bx: -98 - 6 * wave(f, 18),
			by: -112,
			ba: -30,
			cx: 196 + 8 * wave(f, 18, 0.3),
			cy: -62,
			ca: 44,
			dx: 242 - 8 * wave(f, 18, 0.3),
			dy: -68,
			da: 48
		})
	},
	// It crouches opening the mouth, lunges, snaps it shut and shakes the prey.
	attack: {
		frames: 34,
		eye: f => (f > 1 && f < 26 ? 'furia' : 'normal'),
		tail: () => 'calma',
		hit: { frame: 10, args: [5] },
		bite: f => (f >= 9.2 && f < 13.4 ? [-560, -196, 0, (f - 9.2) / 4.2] : null),
		pose: through([
			[0, { ...REST }],
			[
				4.5,
				{
					sx: -26,
					sy: -138,
					hx: 176,
					hy: -142,
					ar: 13,
					nx: -104,
					ny: -168,
					hr: 10,
					jw: 20,
					ax: -86,
					bx: 0,
					cx: 128,
					dx: 222
				}
			],
			[
				7,
				{
					sx: -22,
					sy: -140,
					hx: 178,
					hy: -138,
					ar: 15,
					nx: -98,
					ny: -182,
					hr: 16,
					jw: 52,
					ay: -26,
					aa: 0,
					by: -26,
					ba: 0,
					ax: -86,
					bx: 0
				}
			],
			[
				9.3,
				{
					sx: -122,
					sy: -196,
					hx: 104,
					hy: -170,
					ar: 2,
					nx: -228,
					ny: -236,
					hr: 12,
					jw: 60,
					ax: -172,
					ay: -86,
					aa: -22,
					bx: -122,
					by: -96,
					ba: -26,
					ca: 14,
					da: 18
				}
			],
			[
				10.3,
				{
					sx: -134,
					sy: -184,
					hx: 96,
					hy: -170,
					ar: 2,
					nx: -248,
					ny: -214,
					hr: -5,
					jw: 0,
					ax: -182,
					ay: -44,
					aa: -8,
					bx: -134,
					by: -52,
					ba: -10
				}
			],
			[
				12,
				{
					sx: -132,
					sy: -164,
					hx: 98,
					hy: -162,
					nx: -244,
					ny: -186,
					hr: -13,
					jw: 2,
					ax: -182,
					ay: -26,
					aa: 0,
					bx: -134,
					by: -26,
					ba: 0
				}
			],
			[14.2, { nx: -236, ny: -204, hr: 13, jw: 1 }],
			[16.4, { nx: -242, ny: -180, hr: -11, jw: 2 }],
			[18.6, { nx: -232, ny: -196, hr: 9, jw: 2 }],
			[
				21,
				{
					sx: -112,
					sy: -160,
					hx: 112,
					hy: -160,
					nx: -210,
					ny: -188,
					hr: -2,
					jw: 8,
					ax: -182,
					bx: -134,
					cx: 128,
					ca: 0,
					dx: 222,
					da: 0
				}
			],
			[25, { ax: -128, ay: -58, aa: -8, bx: -134, by: -26 }],
			[28, { sx: -72, hx: 142, ax: -86, ay: -26, aa: 0, bx: -66, by: -52, ba: -8, nx: -160, ny: -198, hr: 2, jw: 4 }],
			[33, { ...REST }]
		])
	},
	// For the great blows, it falls on the target with the mouth open.
	big: {
		frames: 40,
		eye: f => (f > 1 && f < 32 ? 'furia' : 'normal'),
		tail: f => (f < 16 ? 'alta' : 'calma'),
		hit: { frame: 18, args: [5], shake: true },
		bite: f => (f >= 17 && f < 21.4 ? [-545, -140, -8, (f - 17) / 4.4] : null),
		pose: through([
			[0, { ...REST }],
			[
				7,
				{
					sx: -26,
					sy: -112,
					hx: 160,
					hy: -118,
					ar: 15,
					nx: -104,
					ny: -136,
					hr: 6,
					jw: 10,
					ax: -86,
					ay: -26,
					aa: 0,
					bx: 0,
					by: -26,
					ba: 0,
					cx: 128,
					cy: -26,
					ca: 0,
					dx: 222,
					dy: -26,
					da: 0,
					gx: 0,
					gy: 0,
					gr: 0
				}
			],
			[
				12.5,
				{
					sx: -112,
					sy: -206,
					hx: 96,
					hy: -150,
					ar: -4,
					nx: -206,
					ny: -272,
					hr: 26,
					jw: 62,
					ax: -150,
					ay: -112,
					aa: -30,
					bx: -96,
					by: -124,
					ba: -34,
					cx: 172,
					cy: -52,
					ca: 44,
					dx: 226,
					dy: -58,
					da: 48,
					gx: -34,
					gy: -150,
					gr: 10
				}
			],
			[16, { sx: -126, sy: -206, hx: 94, hy: -168, nx: -232, ny: -258, hr: 14, jw: 66, gx: -86, gy: -96, gr: -6 }],
			[
				18,
				{
					sx: -122,
					sy: -148,
					hx: 100,
					hy: -170,
					ar: 12,
					nx: -232,
					ny: -158,
					hr: -12,
					jw: 0,
					ax: -182,
					ay: -26,
					aa: 0,
					bx: -134,
					by: -26,
					ba: 0,
					cx: 150,
					cy: -46,
					ca: 18,
					dx: 212,
					dy: -54,
					da: 24,
					gx: -96,
					gy: 0,
					gr: 0
				}
			],
			[
				21,
				{
					sx: -118,
					sy: -122,
					hx: 104,
					hy: -132,
					ar: 13,
					nx: -226,
					ny: -128,
					hr: -15,
					jw: 1,
					cx: 128,
					cy: -26,
					ca: 0,
					dx: 222,
					dy: -26,
					da: 0,
					gx: -96
				}
			],
			[25, { nx: -222, ny: -158, hr: 10, jw: 2, sy: -150, hy: -150 }],
			[28, { nx: -218, ny: -150, hr: -6, jw: 3 }],
			[39, { ...REST }]
		])
	},
	hit: {
		frames: 36,
		eye: f => (f < 18 ? 'golpe' : 'furia'),
		tail: () => 'calma',
		pose: through([
			[0, { sx: -52, sy: -170, hx: 158, hy: -155, nx: -134, ny: -206, hr: 7, jw: 8 }],
			[
				3,
				{
					sx: -28,
					sy: -178,
					hx: 176,
					hy: -146,
					ar: 3,
					nx: -100,
					ny: -224,
					hr: 15,
					jw: 18,
					ax: -86,
					ay: -26,
					bx: 0,
					by: -26,
					cx: 128,
					dx: 222
				}
			],
			[8, { sx: -34, sy: -158, hx: 172, hy: -146, ar: 12, nx: -112, ny: -190, hr: 2, jw: 8 }],
			[13, { sx: -46, sy: -150, hx: 164, hy: -150, ar: 14, nx: -130, ny: -172, hr: -6, jw: 4 }],
			[20, { sx: -56, sy: -160, hx: 154, ny: -190, nx: -142, hr: 3, jw: 6 }],
			[35, { ...REST }]
		])
	},
	land: {
		frames: 18,
		eye: () => 'furia',
		tail: () => 'calma',
		hit: { frame: 0, args: [] },
		pose: through([
			[0, { sy: -140, hy: -150, ny: -160, hr: -4, jw: 10, ax: -120, bx: -66, cx: 150, dx: 216 }],
			[4, { sy: -108, hy: -116, ar: 14, ny: -116, nx: -162, hr: -8, jw: 2, ax: -120, bx: -66, cx: 150, dx: 216 }],
			[10, { sy: -172, hy: -162, ny: -206, hr: 4, jw: 6, ax: -100, bx: -40, cx: 136, dx: 208 }],
			[17, { ...REST }]
		])
	},
	// Like the other heavy beasts: it feels the blow, holds out, its legs fail and it drops on its belly.
	dead: {
		frames: 62,
		eye: f => (f < 16 ? 'furia' : f < 27 ? 'golpe' : 'vencido'),
		tail: f => (f < 21 ? 'calma' : 'suelo'),
		crash: 24,
		pose: through([
			[0, { sx: -52, sy: -170, hx: 158, hy: -156, nx: -134, ny: -208, hr: 8, jw: 12 }],
			[
				5,
				{
					sx: -34,
					sy: -184,
					hx: 172,
					hy: -146,
					ar: 3,
					nx: -108,
					ny: -242,
					hr: 17,
					jw: 30,
					ax: -86,
					ay: -26,
					bx: 0,
					by: -26,
					cx: 128,
					dx: 222
				}
			],
			[11, { sx: -38, sy: -190, hx: 170, hy: -142, ar: 3, nx: -116, ny: -252, hr: 21, jw: 42, ax: -86, bx: 0 }],
			[
				16,
				{
					sx: -50,
					sy: -172,
					hx: 162,
					hy: -140,
					ar: 7,
					nx: -138,
					ny: -226,
					hr: 14,
					jw: 30,
					ax: -86,
					ay: -26,
					aa: 0,
					bx: 0,
					by: -26,
					ba: 0
				}
			],
			[21, { sx: -72, sy: -122, hx: 152, hy: -126, ar: 12, nx: -170, ny: -148, hr: 7, jw: 16, ax: -60, bx: -60 }],
			[
				24,
				{
					sx: -88,
					sy: -80,
					hx: 148,
					hy: -104,
					ar: 7,
					nx: -194,
					ny: -70,
					hr: -7,
					jw: 2,
					ax: -120,
					ay: -22,
					aa: 0,
					bx: -130,
					by: -22,
					ba: 0,
					cx: 158,
					cy: -26,
					ca: 0,
					dx: 246,
					ap: 0.9
				}
			],
			[27.5, { sx: -90, sy: -92, hy: -94, ar: 4, nx: -196, ny: -92, hr: 1, jw: 11, ax: -168, ay: -26, ap: 1 }],
			[
				31,
				{
					sx: -92,
					sy: -80,
					hx: 150,
					hy: -84,
					ar: 2,
					nx: -200,
					ny: -74,
					hr: -3,
					jw: 5,
					ax: -206,
					ay: -20,
					aa: 0,
					cx: 196,
					cy: -24,
					dx: 318,
					ap: 0.88
				}
			],
			[38, { sy: -82, hy: -85, ny: -78, hr: 0, jw: 9, cx: 214 }],
			[
				61,
				{
					sx: -93,
					sy: -76,
					hx: 151,
					hy: -80,
					ar: -2,
					nx: -203,
					ny: -71,
					hr: -1,
					jw: 9,
					ax: -212,
					ay: -20,
					bx: -130,
					cx: 220,
					cy: -24,
					ca: 0,
					dx: 334,
					ap: 0.86
				}
			]
		])
	}
} satisfies Record<string, Move>;
export type MoveName = keyof typeof MOVES;
