/**
 * Moves of the Pacífica, the carnivorous flower of the Isla de Jazz. As with the other monsters of the island there is
 * a pose for every instant; `body.ts` bends the stem, the vines and the roots from it and lets them follow with delay.
 *
 * Every measure is in the units of the drawing (10 per pixel of the fight), with the ground on y = 0. It looks left.
 */
import type { PoseKey } from '../motion.ts';
import { poseCurve } from '../motion.ts';

const { sin, max, PI } = Math;

export interface Pose {
	/** Foot of the stem. */
	x: number;
	y: number;
	/** Where the stem holds the flower. */
	flowerX: number;
	flowerY: number;
	/** Directions of the stem at its foot and under the flower, in degrees: 0 goes up, negative goes to the front. */
	lean: number;
	neck: number;
	/** Turn of the flower: positive lifts the mouth. */
	head: number;
	/** How open the mouth is, from 0 to 1. */
	jaw: number;
	/** How much the petals open around the mouth and how much they hang. */
	petals: number;
	droop: number;
	/** Vines: angle at the root, bend until the middle and curl of the tip, in degrees (180 to the front, 270 up). */
	nearRoot: number;
	nearBend: number;
	nearTip: number;
	nearReach: number;
	farRoot: number;
	farBend: number;
	farTip: number;
	farReach: number;
	/** From 0 to 1: the roots crawl, let go of the ground and lie flat. */
	crawl: number;
	loose: number;
	flat: number;
	/** Turn of the leaves of the foot: positive lifts them. */
	leaves: number;
}

export interface Move {
	frames: number;
	/** The move starts again at its end instead of stopping there. */
	loops?: boolean;
	pose: (frame: number) => Pose;
	/** Frame of the impact and the arguments the renderer gives to its hit. */
	hit?: { frame: number; args: readonly number[]; shake?: boolean };
	/** Frame when the flower crashes against the ground: it shakes the screen and raises dust. */
	crash?: number;
	/** The crack of the vine where it hits: how far it is gone, from 0 to 1. */
	crack?: (frame: number) => number | null;
	/** Frame when it starts to lose petals. */
	shed?: number;
}

export const REST: Readonly<Pose> = {
	x: 0,
	y: 0,
	flowerX: -34,
	flowerY: -741,
	lean: 37,
	neck: -66,
	head: -4,
	jaw: 0.24,
	petals: 0.92,
	droop: 0.06,
	nearRoot: 216,
	nearBend: -138,
	nearTip: 210,
	nearReach: 1,
	farRoot: -42,
	farBend: 126,
	farTip: -215,
	farReach: 1,
	crawl: 0,
	loose: 0,
	flat: 0,
	leaves: 0
};
export const POSE_KEYS = Object.keys(REST) as (keyof Pose)[];

const wave = (frame: number, period: number, delay = 0) => sin(2 * PI * (frame / period - delay));
const through = (keys: PoseKey<Pose>[], period?: number) => poseCurve(REST, keys, period);
const crackAt = (from: number, length: number) => (f: number) =>
	f >= from && f < from + length ? (f - from) / length : null;

export const MOVES = {
	// Sways like a snake, tastes the air and moves its vines, each on its own.
	stand: {
		frames: 176,
		loops: true,
		pose: f => {
			const yawn = max(0, wave(f, 176, 0.42)) ** 3;
			return {
				...REST,
				flowerX: REST.flowerX + 34 * wave(f, 88) + 12 * wave(f, 176, 0.3),
				flowerY: REST.flowerY + 14 * wave(f, 44, 0.2) - 16 * yawn,
				lean: REST.lean + 7 * wave(f, 88, 0.45),
				neck: REST.neck + 9 * wave(f, 88, 0.14) + 12 * yawn,
				head: REST.head + 5 * wave(f, 88, 0.22) + 9 * yawn,
				jaw: REST.jaw + 0.07 * wave(f, 44, 0.3) + 0.44 * yawn,
				petals: REST.petals + 0.05 * wave(f, 44, 0.45) + 0.1 * yawn,
				nearRoot: REST.nearRoot + 9 * wave(f, 88, 0.1),
				nearBend: REST.nearBend + 14 * wave(f, 88, 0.3) + 8 * wave(f, 176),
				nearTip: REST.nearTip + 34 * wave(f, 88, 0.52),
				farRoot: REST.farRoot + 8 * wave(f, 88, 0.55),
				farBend: REST.farBend + 13 * wave(f, 88, 0.8) - 7 * wave(f, 176, 0.2),
				farTip: REST.farTip + 32 * wave(f, 88, 0.02),
				leaves: 3 * wave(f, 88, 0.6)
			};
		}
	},
	// Closed on itself, with the flower hanging.
	sleep: {
		frames: 144,
		loops: true,
		pose: f => ({
			...REST,
			flowerX: -190 + 6 * wave(f, 144),
			flowerY: -515 + 9 * wave(f, 144),
			lean: 22,
			neck: -118,
			head: -34 + 2 * wave(f, 144, 0.2),
			jaw: 0.04,
			petals: 0.5 + 0.03 * wave(f, 144),
			droop: 0.35,
			nearRoot: 160,
			nearBend: -60,
			nearTip: 60 + 6 * wave(f, 144, 0.3),
			farRoot: 20,
			farBend: 50,
			farTip: -60,
			leaves: -4 + 2 * wave(f, 144, 0.3)
		})
	},
	// Drags itself with its roots.
	walk: {
		frames: 56,
		loops: true,
		pose: f => ({
			...REST,
			y: -10 + 8 * wave(f, 28),
			flowerX: -80 + 20 * wave(f, 28, 0.3),
			flowerY: -720 + 14 * wave(f, 28, 0.2),
			lean: 12 + 6 * wave(f, 28, 0.1),
			neck: -52 + 6 * wave(f, 28, 0.45),
			head: -2 + 4 * wave(f, 28, 0.5),
			nearTip: REST.nearTip + 24 * wave(f, 56),
			farTip: REST.farTip + 24 * wave(f, 56, 0.4),
			crawl: 0.75,
			leaves: 5 * wave(f, 28, 0.3)
		})
	},
	// The same in a hurry: stretched to its prey, the mouth open and the vines behind.
	run: {
		frames: 24,
		loops: true,
		pose: f => ({
			...REST,
			y: -20 + 14 * wave(f, 24),
			flowerX: -205 + 22 * wave(f, 24, 0.3),
			flowerY: -653 + 16 * wave(f, 24, 0.2),
			lean: -2 + 8 * wave(f, 24, 0.1),
			neck: -58 + 6 * wave(f, 24, 0.4),
			head: 6 + 4 * wave(f, 24, 0.5),
			jaw: 0.62 + 0.1 * wave(f, 24, 0.2),
			petals: 0.78,
			nearRoot: 292 + 12 * wave(f, 24, 0.2),
			nearBend: 40 + 14 * wave(f, 24, 0.4),
			nearTip: 50 + 26 * wave(f, 24, 0.6),
			farRoot: -56 + 12 * wave(f, 24, 0.7),
			farBend: 34 + 14 * wave(f, 24, 0.9),
			farTip: 46 + 26 * wave(f, 24, 0.1),
			crawl: 1,
			leaves: 8 * wave(f, 24, 0.3)
		})
	},
	// Rears up like a snake, throws the mouth on its prey, shakes it twice and tears.
	bite: {
		frames: 44,
		hit: { frame: 14, args: [5] },
		pose: through([
			[0, { ...REST }],
			[
				7,
				{
					flowerX: 128,
					flowerY: -780,
					lean: 30,
					neck: -30,
					head: 14,
					jaw: 0.5,
					petals: 0.7,
					nearRoot: 232,
					nearBend: -120,
					farRoot: -58,
					leaves: 6
				}
			],
			[10.5, { flowerX: 142, flowerY: -765, lean: 34, neck: -34, head: 18, jaw: 1, petals: 1.12, x: 8 }],
			[
				14,
				{
					x: -74,
					flowerX: -540,
					flowerY: -352,
					lean: -44,
					neck: -98,
					head: -13,
					jaw: 0.1,
					petals: 0.72,
					nearRoot: 246,
					nearBend: -40,
					nearTip: 60,
					farRoot: -80,
					farBend: 60,
					farTip: -40,
					leaves: -8
				}
			],
			[17, { x: -76, flowerX: -520, flowerY: -380, neck: -84, head: 9, jaw: 0.13 }],
			[20, { x: -74, flowerX: -546, flowerY: -336, neck: -98, head: -17, jaw: 0.1, petals: 0.8 }],
			[23, { x: -66, flowerX: -500, flowerY: -396, neck: -80, head: 10, jaw: 0.14 }],
			[28, { x: -8, flowerX: 40, flowerY: -775, lean: 28, neck: -28, head: 24, jaw: 0.34, petals: 1.06 }],
			[34, { x: 0, flowerX: 6, flowerY: -753, lean: 28, neck: -38, head: 4, jaw: 0.08, petals: 0.95, leaves: 4 }],
			[43, { ...REST }]
		])
	},
	// Throws the vine behind its back and cracks it over its prey.
	whip: {
		frames: 42,
		hit: { frame: 15, args: [5] },
		crack: crackAt(15, 5),
		pose: through([
			[0, { ...REST }],
			[
				6.6,
				{
					x: 8,
					flowerX: 84,
					flowerY: -753,
					lean: 30,
					neck: -28,
					head: 8,
					jaw: 0.4,
					nearRoot: 304,
					nearBend: 34,
					nearTip: 60,
					nearReach: 0.96,
					farRoot: -30,
					farBend: 110,
					petals: 0.8
				}
			],
			[
				9.6,
				{
					x: 6,
					flowerX: 96,
					flowerY: -741,
					nearRoot: 312,
					nearBend: 44,
					nearTip: 50,
					nearReach: 1,
					jaw: 0.72,
					petals: 1.06
				}
			],
			[
				12.4,
				{
					x: -30,
					flowerX: -128,
					flowerY: -682,
					lean: 4,
					neck: -62,
					head: -10,
					jaw: 0.5,
					nearRoot: 190,
					nearBend: -14,
					nearTip: 2,
					nearReach: 1.16,
					farRoot: -58,
					farBend: 90,
					leaves: -7
				}
			],
			[17, { nearRoot: 178, nearBend: -26, nearTip: -12, nearReach: 1.12, flowerX: -140, flowerY: -670 }],
			[
				25,
				{
					x: -8,
					flowerX: -60,
					flowerY: -722,
					lean: 18,
					neck: -50,
					head: 0,
					jaw: 0.3,
					nearRoot: 198,
					nearBend: -96,
					nearTip: 40,
					nearReach: 1,
					leaves: 3
				}
			],
			[33, { nearRoot: 222, nearBend: -146, nearTip: 215 }],
			[41, { ...REST }]
		])
	},
	// Both vines at once, from above, for the big blows.
	big: {
		frames: 52,
		hit: { frame: 20, args: [5], shake: true },
		crack: crackAt(20, 5),
		pose: through([
			[0, { ...REST }],
			[
				11,
				{
					x: 14,
					y: 8,
					flowerX: 96,
					flowerY: -813,
					lean: 26,
					neck: -14,
					head: 24,
					jaw: 0.6,
					petals: 0.8,
					nearRoot: 292,
					nearBend: 40,
					nearTip: 70,
					farRoot: -52,
					farBend: 40,
					farTip: 70,
					leaves: 12
				}
			],
			[
				14.4,
				{
					x: 14,
					flowerX: 104,
					flowerY: -820,
					nearRoot: 300,
					nearBend: 50,
					nearTip: 60,
					farRoot: -46,
					farBend: 54,
					farTip: 60,
					nearReach: 1.02,
					farReach: 1.02,
					jaw: 1,
					petals: 1.16
				}
			],
			[
				17.4,
				{
					x: -50,
					y: 0,
					flowerX: -236,
					flowerY: -575,
					lean: -14,
					neck: -84,
					head: -14,
					jaw: 0.7,
					petals: 0.9,
					nearRoot: 182,
					nearBend: -14,
					nearTip: 0,
					nearReach: 1.18,
					farRoot: -170,
					farBend: -16,
					farTip: 0,
					farReach: 1.22,
					leaves: -12
				}
			],
			[22.5, { nearRoot: 174, nearBend: -20, farRoot: -180, farBend: -20, flowerX: -244, flowerY: -561 }],
			[
				33,
				{
					x: -10,
					flowerX: -70,
					flowerY: -718,
					lean: 18,
					neck: -50,
					head: 2,
					jaw: 0.3,
					nearRoot: 200,
					nearBend: -100,
					nearTip: 50,
					nearReach: 1,
					farRoot: -84,
					farBend: 70,
					farTip: -60,
					farReach: 1,
					leaves: 5
				}
			],
			[51, { ...REST }]
		])
	},
	hit: {
		frames: 38,
		pose: through([
			[0, { flowerX: 40, flowerY: -732, lean: 18, neck: 4, head: 16, jaw: 0.5, petals: 0.7 }],
			[
				4,
				{
					x: 26,
					flowerX: 172,
					flowerY: -682,
					lean: 34,
					neck: 34,
					head: 36,
					jaw: 0.86,
					petals: 1.2,
					nearRoot: 190,
					nearBend: -20,
					nearTip: -40,
					farRoot: -80,
					farBend: 20,
					farTip: 60,
					leaves: 14,
					loose: 0.35
				}
			],
			[10, { x: 22, flowerX: 118, flowerY: -715, neck: 0, head: 6, jaw: 0.3, petals: 0.76, loose: 0 }],
			[
				17,
				{
					x: 10,
					flowerX: -96,
					flowerY: -715,
					lean: 12,
					neck: -62,
					head: -12,
					jaw: 0.62,
					petals: 1.02,
					nearRoot: 226,
					nearBend: -110,
					nearTip: 90,
					farRoot: -36,
					farBend: 110,
					farTip: -100,
					leaves: -5
				}
			],
			[26, { x: 0, flowerX: -10, flowerY: -751, lean: 27, neck: -42, head: 0, jaw: 0.2 }],
			[37, { ...REST }]
		])
	},
	// It has no legs to jump: it bends out of the way.
	jump: {
		frames: 40,
		loops: true,
		pose: f => ({
			...REST,
			x: 24,
			flowerX: 176 + 8 * wave(f, 40),
			flowerY: -599 + 8 * wave(f, 40, 0.2),
			lean: 48,
			neck: -34 + 4 * wave(f, 40, 0.3),
			head: 10,
			jaw: 0.4,
			petals: 0.62,
			nearRoot: 250,
			nearBend: -70,
			nearTip: 90 + 12 * wave(f, 40, 0.4),
			farRoot: -20,
			farBend: 90,
			leaves: 8
		})
	},
	// Comes out of the ground with a stretch.
	land: {
		frames: 26,
		hit: { frame: 0, args: [] },
		pose: through([
			[0, { flowerX: -60, flowerY: -551, lean: 40, neck: -86, head: -18, jaw: 0.1, petals: 0.5, leaves: -10 }],
			[9, { flowerX: 10, flowerY: -794, lean: 16, neck: -26, head: 14, jaw: 0.7, petals: 1.12, leaves: 10 }],
			[17, { flowerX: -46, flowerY: -730, lean: 26, neck: -52, head: -8, jaw: 0.2, petals: 0.88, leaves: -3 }],
			[25, { ...REST }]
		])
	},
	// Thrown back, tries to hold itself, the stem gives way and the flower falls to the front with its own weight.
	dead: {
		frames: 84,
		crash: 34,
		shed: 6,
		pose: through([
			[0, { flowerX: 40, flowerY: -732, lean: 18, neck: 4, head: 16, jaw: 0.5, petals: 0.7 }],
			[
				5,
				{
					x: 26,
					flowerX: 178,
					flowerY: -684,
					lean: 34,
					neck: 36,
					head: 40,
					jaw: 0.95,
					petals: 1.24,
					nearRoot: 196,
					nearBend: -20,
					nearTip: -40,
					farRoot: -76,
					farBend: 24,
					farTip: 60,
					leaves: 14,
					loose: 0.4,
					flat: 0
				}
			],
			[
				14,
				{
					x: 22,
					flowerX: 70,
					flowerY: -720,
					lean: 28,
					neck: -14,
					head: 12,
					jaw: 0.5,
					petals: 0.8,
					droop: 0.2,
					nearRoot: 214,
					nearBend: -90,
					nearTip: 20,
					farRoot: -50,
					farBend: 90,
					farTip: -20,
					loose: 0.1
				}
			],
			[
				21,
				{
					flowerX: -52,
					flowerY: -701,
					lean: 16,
					neck: -58,
					head: 2,
					jaw: 0.66,
					droop: 0.35,
					nearRoot: 196,
					farRoot: -20
				}
			],
			[
				28,
				{
					x: 14,
					flowerX: -230,
					flowerY: -503,
					lean: 2,
					neck: -112,
					head: -16,
					jaw: 0.6,
					petals: 0.86,
					droop: 0.4,
					nearRoot: 160,
					nearBend: -60,
					nearTip: 0,
					farRoot: 24,
					farBend: 50,
					farTip: 0,
					leaves: -2
				}
			],
			[
				34,
				{
					x: 6,
					flowerX: -352,
					flowerY: -125,
					lean: -16,
					neck: -164,
					head: -6,
					jaw: 0.5,
					petals: 1,
					droop: 0.7,
					nearRoot: 138,
					nearBend: -30,
					farRoot: 46,
					farBend: 30,
					flat: 0.6,
					leaves: -12
				}
			],
			[38, { flowerX: -366, flowerY: -166, neck: -156, head: 4, jaw: 0.3, petals: 0.9, droop: 0.7 }],
			[
				43,
				{
					x: 4,
					flowerX: -378,
					flowerY: -113,
					lean: -20,
					neck: -168,
					head: -2,
					jaw: 0.24,
					petals: 0.96,
					droop: 1,
					flat: 1,
					leaves: -13
				}
			],
			[58, { flowerX: -382, flowerY: -108, head: 1, jaw: 0.34, nearRoot: 132, farRoot: 50 }],
			[83, { x: 4, flowerX: -384, flowerY: -106, lean: -22, neck: -170, head: 2, jaw: 0.36, petals: 0.94, leaves: -15 }]
		])
	}
} satisfies Record<string, Move>;
export type MoveName = keyof typeof MOVES;
