/**
 * Moves of the prehistoric mosquito of the Pantano Pegajoso, in the Isla de Jazz. As with the other monsters of the
 * island there is a pose for every instant; `body.ts` hangs the legs and the belly from it and beats the wings.
 *
 * Every measure is in the units of the drawing (10 per pixel of the fight), with the ground on y = 0. It looks left.
 */
import type { PoseKey } from '../motion.ts';
import { poseCurve } from '../motion.ts';

const { sin, max, PI } = Math;

export interface Pose {
	/** Middle of the thorax and turn of the body, in degrees: positive lifts the head. */
	x: number;
	y: number;
	turn: number;
	/** Turn of the head and of the lance from it. */
	head: number;
	lance: number;
	/** Belly: angle with the body and how much it curls down to the tip. */
	belly: number;
	curl: number;
	/** Blood it is drinking, from 0 to 1. */
	drink: number;
	/** How much the legs leave the hanging shape for each of the others. */
	tuck: number;
	grab: number;
	splay: number;
	stand: number;
	lie: number;
	/** Wings: how wide they beat, how fast and how much they are fallen. */
	beat: number;
	rate: number;
	fallen: number;
}

export type Eye = 'normal' | 'furia' | 'golpe' | 'vencido';

export interface Move {
	frames: number;
	/** The move starts again at its end instead of stopping there. */
	loops?: boolean;
	pose: (frame: number) => Pose;
	eye: (frame: number) => Eye;
	/** Frame of the impact and the arguments the renderer gives to its hit. */
	hit?: { frame: number; args: readonly number[]; shake?: boolean };
	/** Frame when the body crashes against the ground: it shakes the screen and raises dust. */
	crash?: number;
	/** The mark of the lance where it goes in: how far it is gone, from 0 to 1. */
	sting?: (frame: number) => number | null;
}

export const REST: Readonly<Pose> = {
	x: 0,
	y: -496,
	turn: 0,
	head: 0,
	lance: -12,
	belly: 26,
	curl: 10,
	drink: 0,
	tuck: 0,
	grab: 0,
	splay: 0,
	stand: 0,
	lie: 0,
	beat: 30,
	rate: 1,
	fallen: 0
};
export const POSE_KEYS = Object.keys(REST) as (keyof Pose)[];

const wave = (frame: number, period: number, delay = 0) => sin(2 * PI * (frame / period - delay));
const through = (keys: PoseKey<Pose>[], period?: number) => poseCurve(REST, keys, period);
const stingAt = (from: number, length: number) => (f: number) =>
	f >= from && f < from + length ? (f - from) / length : null;

export const MOVES = {
	// Hangs in the air: goes up and down, slips to the sides and tries the lance.
	stand: {
		frames: 144,
		loops: true,
		eye: () => 'normal',
		pose: f => {
			const probe = max(0, wave(f, 144, 0.5)) ** 2;
			return {
				...REST,
				x: 16 * wave(f, 144) + 6 * wave(f, 48, 0.2),
				y: REST.y + 20 * wave(f, 72) + 7 * wave(f, 48),
				turn: 3 * wave(f, 144, 0.2) + 2 * wave(f, 72, 0.3),
				head: 4 * wave(f, 72, 0.45) - 7 * probe,
				lance: REST.lance + 3 * wave(f, 48, 0.1) - 8 * probe,
				belly: REST.belly + 5 * wave(f, 72, 0.3),
				curl: 10 + 6 * wave(f, 72, 0.45),
				grab: 0.16 * probe
			};
		}
	},
	// Perched on the ground.
	sleep: {
		frames: 120,
		loops: true,
		eye: () => 'normal',
		pose: f => ({
			...REST,
			y: -216 + 4 * wave(f, 120),
			turn: 4,
			head: -12 + 2 * wave(f, 120, 0.2),
			belly: 14 + 2 * wave(f, 120, 0.1),
			curl: -4,
			stand: 1,
			beat: 0,
			fallen: 0.3
		})
	},
	walk: {
		frames: 48,
		loops: true,
		eye: () => 'normal',
		pose: f => ({
			...REST,
			y: -486 + 16 * wave(f, 48) + 6 * wave(f, 24),
			turn: -7 + 2.5 * wave(f, 48, 0.2),
			head: 5 + 2 * wave(f, 48, 0.4),
			belly: 20 + 4 * wave(f, 48, 0.3),
			curl: 4 + 4 * wave(f, 48, 0.4),
			tuck: 0.4,
			beat: 33
		})
	},
	// Goes for its prey with the lance in front and the legs behind.
	run: {
		frames: 30,
		loops: true,
		eye: () => 'furia',
		pose: f => ({
			...REST,
			x: -20 + 5 * wave(f, 30, 0.3),
			y: -466 + 13 * wave(f, 30) + 5 * wave(f, 15),
			turn: -15 + 2.5 * wave(f, 30, 0.2),
			head: 11 + 2 * wave(f, 30, 0.4),
			lance: 2,
			belly: 10 + 4 * wave(f, 30, 0.3),
			curl: -8 + 4 * wave(f, 30, 0.4),
			tuck: 0.95,
			beat: 36,
			rate: 1.2
		})
	},
	// Backs up taking aim, drives the lance in, drinks in three gulps and pulls it out.
	attack: {
		frames: 38,
		eye: f => (f > 1 && f < 30 ? 'furia' : 'normal'),
		hit: { frame: 11, args: [5] },
		sting: stingAt(11, 4.6),
		pose: through([
			[0, { ...REST }],
			[5, { x: 74, y: -542, turn: 15, head: -14, lance: -6, belly: 44, curl: 34, grab: 0.35, beat: 38 }],
			[8, { x: 84, y: -536, turn: 6, head: -14, lance: 0, belly: 40, curl: 30, grab: 0.8, tuck: 0, rate: 1.2 }],
			[11, { x: -150, y: -366, turn: -17, head: 4, lance: 0, belly: 14, curl: -4, grab: 1, beat: 40, drink: 0 }],
			[13.4, { x: -140, y: -374, turn: -12, head: 1, belly: 24, curl: 16, drink: 0.34 }],
			[14.8, { x: -152, y: -366, turn: -16, head: 3, drink: 0.36 }],
			[16.6, { x: -140, y: -376, turn: -11, head: 0, belly: 34, curl: 30, drink: 0.7 }],
			[18, { x: -152, y: -367, turn: -16, head: 3, drink: 0.72 }],
			[20, { x: -138, y: -378, turn: -10, head: 0, belly: 38, curl: 32, drink: 1, grab: 1, lance: 0 }],
			[25, { x: 12, y: -528, turn: 14, head: -6, lance: -8, belly: 36, curl: 24, grab: 0.2, beat: 36, rate: 1.1 }],
			[31, { x: 14, y: -502, turn: 2, head: 1, belly: 28, curl: 12 }],
			[37, { ...REST, drink: 1 }]
		])
	},
	// Climbs and dives on its prey, for the big blows.
	big: {
		frames: 46,
		eye: f => (f > 1 && f < 38 ? 'furia' : 'normal'),
		hit: { frame: 19, args: [5], shake: true },
		sting: stingAt(19, 5),
		pose: through([
			[0, { ...REST }],
			[5, { x: 30, y: -468, turn: 4, belly: 36, curl: 24, tuck: 0.3, beat: 28 }],
			[
				12,
				{
					x: 70,
					y: -766,
					turn: 24,
					head: -26,
					lance: -6,
					belly: 46,
					curl: 40,
					tuck: 0.2,
					grab: 0.4,
					beat: 44,
					rate: 1.25
				}
			],
			[15, { x: 40, y: -772, turn: -24, head: -8, lance: 0, belly: 20, curl: 10, grab: 0.9, tuck: 0 }],
			[19, { x: -170, y: -330, turn: -41, head: 4, lance: 0, belly: 8, curl: -6, grab: 1, beat: 34, drink: 0 }],
			[22, { x: -156, y: -346, turn: -34, head: 0, belly: 28, curl: 22, drink: 0.5 }],
			[24, { x: -168, y: -334, turn: -38, head: 2, drink: 0.55 }],
			[27, { x: -152, y: -350, turn: -30, head: 0, belly: 38, curl: 34, drink: 1, grab: 1, lance: 0 }],
			[33, { x: 10, y: -536, turn: 14, head: -6, lance: -8, belly: 36, curl: 24, grab: 0.2, beat: 38, rate: 1.1 }],
			[39, { x: 10, y: -500, turn: 1, belly: 28, curl: 12 }],
			[45, { ...REST, drink: 1 }]
		])
	},
	hit: {
		frames: 36,
		eye: f => (f < 17 ? 'golpe' : 'furia'),
		pose: through([
			[0, { x: 26, y: -508, turn: 14, head: 10, splay: 0.6, beat: 20, belly: 40, curl: 26 }],
			[3.5, { x: 88, y: -524, turn: 31, head: 14, lance: 4, belly: 52, curl: 46, splay: 1, beat: 16, rate: 0.7 }],
			[9, { x: 104, y: -486, turn: 17, head: 0, belly: 30, curl: 14, splay: 0.7, beat: 30, rate: 0.9 }],
			[15, { x: 74, y: -462, turn: -7, head: -6, lance: -10, belly: 20, curl: 6, splay: 0.2, beat: 40, rate: 1.2 }],
			[23, { x: 28, y: -506, turn: 4, head: 2, belly: 30, curl: 14, splay: 0, beat: 36, rate: 1.1 }],
			[35, { ...REST }]
		])
	},
	jump: {
		frames: 30,
		loops: true,
		eye: () => 'furia',
		pose: f => ({
			...REST,
			y: -496 + 6 * wave(f, 30),
			turn: 12 + 2 * wave(f, 30, 0.2),
			head: -6,
			lance: -4,
			belly: 34 + 3 * wave(f, 30, 0.3),
			curl: 20,
			tuck: 0.45,
			beat: 42,
			rate: 1.25
		})
	},
	land: {
		frames: 20,
		eye: () => 'furia',
		hit: { frame: 0, args: [] },
		pose: through([
			[0, { y: -466, turn: 6, belly: 36, curl: 22, tuck: 0.3, beat: 40 }],
			[5, { y: -438, turn: -4, belly: 14, curl: -4, tuck: 0, beat: 42, rate: 1.2 }],
			[12, { y: -510, turn: 3, belly: 32, curl: 16, beat: 34, rate: 1 }],
			[19, { ...REST }]
		])
	},
	// As the flying beasts of the game: loses the air, falls head first, bounces once and stays flat on its belly.
	dead: {
		frames: 70,
		eye: f => (f < 25 ? 'golpe' : 'vencido'),
		crash: 25,
		pose: through([
			[0, { x: 20, y: -510, turn: 14, head: 8, splay: 0.6, beat: 20, belly: 40, curl: 26 }],
			[4, { x: 66, y: -536, turn: 32, head: 14, lance: 0, belly: 52, curl: 46, splay: 1, beat: 14, rate: 0.6 }],
			[9, { x: 74, y: -518, turn: 14, head: -4, belly: 36, curl: 20, splay: 0.7, tuck: 0, beat: 34, rate: 0.9 }],
			[13, { x: 60, y: -524, turn: 20, head: 2, belly: 44, curl: 32, splay: 0.9, beat: 22, rate: 0.7, fallen: 0 }],
			[19, { x: 26, y: -350, turn: -12, head: -10, belly: 24, curl: 8, splay: 0.8, beat: 10, rate: 0.5, lie: 0 }],
			[
				25,
				{
					x: -10,
					y: -104,
					turn: -21,
					head: 8,
					lance: 18,
					belly: 6,
					curl: -8,
					splay: 0.5,
					beat: 5,
					fallen: -0.35,
					lie: 0.5
				}
			],
			[
				29,
				{ x: -20, y: -138, turn: 3, head: 4, lance: -4, belly: 16, curl: 6, splay: 0.1, beat: 4, fallen: 0.4, lie: 0.8 }
			],
			[
				33.5,
				{ x: -26, y: -98, turn: -3, head: -3, lance: 4, belly: 9, curl: -2, splay: 0, beat: 3, fallen: 1.06, lie: 1 }
			],
			[38, { y: -102, turn: 1, head: -5, belly: 7, curl: 1, beat: 2, fallen: 0.96 }],
			[50, { x: -27, y: -97, turn: 1, head: -9, lance: 5, belly: 6, curl: 0, beat: 0, rate: 0.4, fallen: 1, lie: 1 }],
			[69, { x: -27, y: -96, turn: 1, head: -10, lance: 6, belly: 6, curl: 0 }]
		])
	}
} satisfies Record<string, Move>;
export type MoveName = keyof typeof MOVES;
