/**
 * Moves of the Wistiti, the spinning monkey of the Isla de Jazz. The other monsters replay flat frames; this one
 * keeps a pose for every instant and `body.ts` bends its limbs, tail and bandages from it.
 *
 * Every measure is in the units of the drawing (17 per pixel of the fight), with the feet on y = 655.
 */
const { sin, cos, max, PI } = Math;

export interface Pose {
	/** Hips, from where they rest. */
	px: number;
	py: number;
	/** Lean of the back, in degrees. */
	pr: number;
	/** Head, from the neck. */
	hr: number;
	hx: number;
	hy: number;
	/** Near fist and far fist. */
	nx: number;
	ny: number;
	fx: number;
	fy: number;
	/** Near ankle and far ankle, with the angle of the foot. */
	ax: number;
	ay: number;
	aa: number;
	bx: number;
	by: number;
	ba: number;
	/** The whole body: place and turn. */
	gx: number;
	gy: number;
	gr: number;
	/** Stretch of the back. */
	st: number;
}

export type Face = 'normal' | 'parpadeo' | 'rugido' | 'golpe' | 'vencido' | 'dormido';
export type TailShape = 'arriba' | 'carrera' | 'suelo';
/** Sweep drawn behind a punch: place, turn and opacity. */
export type Trail = readonly [x: number, y: number, turn: number, alpha: number];

export interface Move {
	frames: number;
	/** The move starts again at its end instead of stopping there. */
	loops?: boolean;
	pose: (frame: number) => Pose;
	face: (frame: number) => Face;
	tail: (frame: number) => TailShape;
	/** Frame of the impact and the arguments the renderer gives to its hit. */
	hit?: { frame: number; args: readonly number[]; shake?: boolean };
	trail?: (frame: number) => Trail | null;
}

export const REST: Readonly<Pose> = {
	px: 0,
	py: 4,
	pr: 0,
	hr: 0,
	hx: 0,
	hy: 0,
	nx: 142,
	ny: 468,
	fx: 112,
	fy: 290,
	ax: 374,
	ay: 608,
	aa: 0,
	bx: 306,
	by: 596,
	ba: 0,
	gx: 0,
	gy: 0,
	gr: 0,
	st: 1
};
export const POSE_KEYS = Object.keys(REST) as (keyof Pose)[];

const wave = (frame: number, period: number, delay = 0) => sin(2 * PI * (frame / period - delay));

type Key = [frame: number, pose: Partial<Pose>];

/** Smooth curve through the keys that never goes past them (Fritsch–Carlson). */
function through(keys: Key[], period?: number): (frame: number) => Pose {
	const curves = POSE_KEYS.flatMap(key => {
		let points = keys.flatMap(([frame, pose]) => (pose[key] === undefined ? [] : [[frame, pose[key]] as const]));
		if (!points.length) return [];
		if (period !== undefined) {
			const shifted = (by: number) => points.map(([frame, value]) => [frame + by, value] as const);
			points = [...shifted(-period), ...points, ...shifted(period)];
		}
		const steps: number[] = [];
		const slopes: number[] = [];
		for (let i = 0; i < points.length - 1; i++) {
			steps[i] = points[i + 1]![0] - points[i]![0];
			slopes[i] = (points[i + 1]![1] - points[i]![1]) / steps[i]!;
		}
		const tangents = points.map((_, i) => {
			if (i === 0 || i === points.length - 1) return 0;
			const [before, after] = [slopes[i - 1]!, slopes[i]!];
			if (before * after <= 0) return 0;
			const [h0, h1] = [steps[i - 1]!, steps[i]!];
			return (3 * (h0 + h1)) / ((2 * h1 + h0) / before + (h1 + 2 * h0) / after);
		});
		return [{ key, points, steps, tangents }];
	});
	return frame => {
		const pose = { ...REST };
		for (const { key, points, steps, tangents } of curves) {
			const last = points.length - 1;
			if (frame <= points[0]![0]) {
				pose[key] = points[0]![1];
				continue;
			}
			if (frame >= points[last]![0]) {
				pose[key] = points[last]![1];
				continue;
			}
			let i = 0;
			while (frame > points[i + 1]![0]) i++;
			const step = steps[i]!;
			const t = (frame - points[i]![0]) / step;
			const t2 = t * t;
			const t3 = t2 * t;
			pose[key] =
				(2 * t3 - 3 * t2 + 1) * points[i]![1] +
				(t3 - 2 * t2 + t) * step * tangents[i]! +
				(3 * t2 - 2 * t3) * points[i + 1]![1] +
				(t3 - t2) * step * tangents[i + 1]!;
		}
		return pose;
	};
}

/** In the gallop, the far arm and leg follow the near ones a moment later. */
function lateFarSide(pose: (frame: number) => Pose, period: number, delay: number) {
	return (frame: number) => {
		const near = pose(frame);
		const { fx, fy, bx, by, ba } = pose((frame + period - delay) % period);
		return { ...near, fx, fy, bx, by, ba };
	};
}

/** A step of the walk: the foot slides back on the ground and comes forward in the air. */
function step(frame: number, delay: number, x: number, y: number) {
	const turn = 2 * PI * ((frame / 28 + delay) % 1);
	const lift = max(0, -sin(turn));
	return [x - 60 * cos(turn), y - 48 * lift, -14 * lift] as const;
}

const up = (): TailShape => 'arriba';
const streaming = (): TailShape => 'carrera';

const jump: Move = {
	frames: 16,
	loops: true,
	face: () => 'rugido',
	tail: streaming,
	pose: f => ({
		...REST,
		py: -34 + 5 * wave(f, 16),
		pr: -8 + 3 * wave(f, 16, 0.2),
		hr: -4 + 4 * wave(f, 16, 0.3),
		nx: 120 + 10 * wave(f, 16, 0.4),
		ny: 430 + 22 * wave(f, 16),
		fx: 62 + 10 * wave(f, 16),
		fy: 220 + 22 * wave(f, 16, 0.4),
		ax: 440,
		ay: 566 + 10 * wave(f, 16),
		aa: -40,
		bx: 336 + 6 * wave(f, 16),
		by: 544,
		ba: -28,
		st: 1.06
	})
};

export const MOVES = {
	stand: {
		frames: 96,
		loops: true,
		face: f => (f % 96 > 70 && f % 96 < 75 ? 'parpadeo' : 'normal'),
		tail: up,
		pose: f => ({
			...REST,
			px: 9 * wave(f, 96),
			py: 10 + 8 * wave(f, 48),
			pr: 2.4 * wave(f, 96, 0.08) + 1.6 * wave(f, 48, 0.1),
			hx: 3 * wave(f, 96, 0.14),
			hy: 3 * wave(f, 48, 0.14),
			hr: 3 * wave(f, 96, 0.2) + 1.5 * wave(f, 48, 0.2),
			nx: 146 + 20 * wave(f, 48, 0.3) + 8 * wave(f, 96, 0.1),
			ny: 470 + 15 * wave(f, 48, 0.08),
			fx: 116 + 18 * wave(f, 48, 0.75) + 8 * wave(f, 96, 0.1),
			fy: 296 + 16 * wave(f, 48, 0.55),
			st: 1 + 0.022 * wave(f, 48, 0.5)
		})
	},
	sleep: {
		frames: 80,
		loops: true,
		face: () => 'dormido',
		tail: up,
		pose: f => ({
			...REST,
			py: 12 + 6 * wave(f, 80),
			pr: -9,
			hy: 26 + 6 * wave(f, 80, 0.08),
			hx: -8,
			hr: -12 + 2 * wave(f, 80, 0.1),
			nx: 190,
			ny: 556 + 3 * wave(f, 80),
			fx: 196,
			fy: 516 + 3 * wave(f, 80),
			st: 1 + 0.03 * wave(f, 80, 0.45)
		})
	},
	walk: {
		frames: 28,
		loops: true,
		face: () => 'normal',
		tail: up,
		pose: f => {
			const [ax, ay, aa] = step(f, 0, 392, 608);
			const [bx, by, ba] = step(f, 0.5, 350, 596);
			return {
				...REST,
				px: 4 * wave(f, 28),
				py: -4 + 8 * wave(f, 14, 0.1),
				pr: -5 + 3 * wave(f, 28, 0.1),
				hr: 3 * wave(f, 14, 0.2),
				hy: 4 * wave(f, 14, 0.2),
				ax,
				ay,
				aa,
				bx,
				by,
				ba,
				nx: 160 + 44 * wave(f, 28, 0.25),
				ny: 476 + 12 * wave(f, 14),
				fx: 130 - 44 * wave(f, 28, 0.25),
				fy: 320 + 14 * wave(f, 14, 0.2)
			};
		}
	},
	// Gallop on its four hands.
	run: {
		frames: 17,
		loops: true,
		face: () => 'normal',
		tail: streaming,
		pose: lateFarSide(
			through(
				// prettier-ignore
				[
					[0, { px: -10, py: -78, pr: -40, hr: 22, hy: 4, gy: 0, nx: 90, ny: 470, fx: 50, fy: 450, ax: 536, ay: 592, aa: -36, bx: 500, by: 580, ba: -36, st: 1.06 }],
					[4.5, { px: -28, py: -92, pr: -56, hr: 33, hy: 2, gy: -62, nx: 4, ny: 506, fx: -20, fy: 486, ax: 624, ay: 520, aa: -78, bx: 600, by: 506, ba: -78, st: 1.14 }],
					[8.5, { px: -18, py: -88, pr: -60, hr: 36, hy: 12, gy: 0, nx: 92, ny: 600, fx: 60, fy: 592, ax: 570, ay: 486, aa: -64, bx: 546, by: 472, ba: -64, st: 1.04 }],
					[11.5, { px: 0, py: -78, pr: -48, hr: 28, hy: 12, gy: 0, nx: 236, ny: 602, fx: 200, fy: 596, ax: 410, ay: 530, aa: -24, bx: 366, by: 520, ba: -24, st: 0.92 }],
					[14, { px: 8, py: -58, pr: -36, hr: 20, hy: 12, gy: 0, nx: 270, ny: 548, fx: 230, fy: 530, ax: 344, ay: 606, aa: 2, bx: 300, by: 594, ba: 2, st: 0.92 }]
				],
				17
			),
			17,
			1.3
		)
	},
	attack: {
		frames: 26,
		face: f => (f >= 2 && f <= 17 ? 'rugido' : 'normal'),
		tail: up,
		hit: { frame: 8, args: [5] },
		// prettier-ignore
		pose: through([
			[0, REST],
			[3.5, { px: 26, py: 22, pr: 12, hr: -5, hx: 3, nx: 350, ny: 436, fx: 136, fy: 330, st: 0.97 }],
			[6, { px: 40, py: 28, pr: 20, hr: -7, hx: 4, nx: 452, ny: 416, fx: 124, fy: 350, ax: 384, ay: 608, aa: 0, bx: 300, st: 0.94 }],
			[8, { px: -62, py: -76, pr: -27, hr: 13, hx: -4, nx: -62, ny: 352, fx: 350, fy: 396, ax: 552, ay: 598, aa: -22, bx: 244, st: 1.12 }],
			[10.5, { px: -72, py: -70, pr: -31, hr: 16, hx: -6, nx: -72, ny: 366, fx: 362, fy: 404, ax: 552, ay: 598, aa: -20, bx: 244, st: 1.08 }],
			[17, { px: -34, py: -44, pr: -13, hr: 6, hx: 0, nx: 70, ny: 424, fx: 220, fy: 340, ax: 474, ay: 582, aa: -16, bx: 280, st: 1 }],
			[21, { px: 2, py: 12, pr: 2, hr: -2, nx: 140, ny: 476, fx: 120, fy: 290, ax: 386, ay: 606, aa: 0, bx: 306, st: 0.98 }],
			[25, REST]
		]),
		trail: f => (f >= 7.4 && f < 11 ? [70 + 22 * (f - 8), 356, 0, 1 - (f - 7.4) / 3.6] : null)
	},
	// Uppercut given back right after a blow.
	counter: {
		frames: 28,
		face: f => (f < 2 ? 'golpe' : f <= 19 ? 'rugido' : 'normal'),
		tail: up,
		hit: { frame: 9, args: [7] },
		// prettier-ignore
		pose: through([
			[0, { px: 18, py: 20, pr: 8, hr: 6, hx: 4, nx: 190, ny: 460, fx: 140, fy: 310 }],
			[3.5, { px: 26, py: 54, pr: 6, hr: -3, hy: 12, nx: 290, ny: 550, fx: 150, fy: 376, ax: 384, ay: 608, aa: 0, bx: 302, st: 0.92 }],
			[6.5, { px: 26, py: 64, pr: 5, hr: -6, hy: 14, nx: 336, ny: 582, fx: 156, fy: 392, ax: 388, ay: 608, aa: 0, bx: 300, by: 596, st: 0.88 }],
			[9, { px: -54, py: -94, pr: -6, hr: -12, hx: 30, hy: -10, gy: -40, nx: 0, ny: 214, fx: 286, fy: 430, ax: 520, ay: 596, aa: -28, bx: 262, by: 590, ba: -10, st: 1.14 }],
			[13, { px: -58, py: -98, pr: -8, hr: -17, hx: 34, hy: -10, gy: -34, nx: 18, ny: 130, fx: 300, fy: 442, st: 1.08 }],
			[19, { px: -22, py: -34, pr: -6, hr: -4, hx: 6, hy: 4, gy: 0, nx: 90, ny: 350, fx: 180, fy: 350, ax: 440, ay: 596, aa: -8, bx: 294, by: 596, ba: 0, st: 0.96 }],
			[23, { px: 2, py: 16, pr: 2, hr: 2, hx: 0, hy: 4, nx: 146, ny: 480, fx: 118, fy: 300, ax: 384, ay: 608, aa: 0, bx: 306 }],
			[27, REST]
		]),
		trail: f => (f >= 8.2 && f < 12 ? [72 - 9 * (f - 8), 392 - 40 * (f - 8), 74, 1 - (f - 8.2) / 3.8] : null)
	},
	// Jumps and smashes the ground with both fists.
	big: {
		frames: 32,
		face: f => (f >= 4 && f <= 24 ? 'rugido' : 'normal'),
		tail: streaming,
		hit: { frame: 16, args: [5], shake: true },
		// prettier-ignore
		pose: through([
			[0, REST],
			[5.5, { px: 14, py: 48, pr: 10, hr: -6, hy: 8, nx: 350, ny: 566, fx: 310, fy: 546, ax: 384, ay: 608, aa: 0, bx: 304, by: 596, ba: 0, gx: 0, gy: 0, st: 0.88 }],
			[11, { px: 4, py: -26, pr: 17, hr: -14, hy: -4, nx: 480, ny: 52, fx: 404, fy: 44, ax: 410, ay: 584, aa: -34, bx: 350, by: 572, ba: -34, gx: -22, gy: -170, st: 1.12 }],
			[13.5, { px: -14, py: -14, pr: -6, hr: 0, nx: 120, ny: 120, fx: 90, fy: 130, gx: -46, gy: -140, st: 1.06 }],
			[16, { px: -20, py: -34, pr: -46, hr: 25, hy: 8, nx: 40, ny: 598, fx: 72, fy: 574, ax: 452, ay: 606, aa: 0, bx: 300, by: 596, ba: 0, gx: -60, gy: 0, st: 1.02 }],
			[21, { px: -18, py: -24, pr: -50, hr: 27, hy: 12, nx: 42, ny: 600, fx: 74, fy: 576, gx: -60, gy: 0, st: 0.96 }],
			[31, REST]
		])
	},
	hit: {
		frames: 44,
		face: f => (f < 26 ? 'golpe' : f < 30 ? 'parpadeo' : 'normal'),
		tail: up,
		// prettier-ignore
		pose: through([
			[0, { px: 26, py: -4, pr: 14, hr: 16, hx: 8, hy: -4, nx: 200, ny: 390, fx: 160, fy: 256 }],
			[3, { px: 62, py: -10, pr: 30, hr: 30, hx: 16, hy: -10, nx: 276, ny: 304, fx: 216, fy: 216, ax: 392, ay: 604, aa: 18, bx: 324, by: 592, ba: 20, st: 1.06 }],
			[9, { px: 50, py: 16, pr: 20, hr: 6, hx: 6, hy: 2, nx: 226, ny: 410, fx: 170, fy: 290, ax: 384, ay: 608, aa: 0, bx: 312, by: 596, ba: 0, st: 0.94 }],
			[14, { px: 32, py: 28, pr: 6, hr: -14, hx: -6, hy: 8, nx: 206, ny: 496, fx: 154, fy: 362, st: 0.95 }],
			[19, { px: 24, py: 24, pr: 8, hr: 10, hx: 5, hy: 6 }],
			[24, { px: 18, py: 20, pr: 4, hr: -7, hx: -3, hy: 6, nx: 184, ny: 496, fx: 142, fy: 344 }],
			[31, { px: 8, py: 14, pr: 2, hr: 3, hx: 0, hy: 2 }],
			[43, REST]
		])
	},
	jump,
	land: {
		frames: 16,
		face: () => 'normal',
		tail: up,
		hit: { frame: 0, args: [] },
		pose: through([
			[0, { py: 26, pr: -6, hr: 4, hy: 4, nx: 170, ny: 560, fx: 160, fy: 470, st: 0.98 }],
			[3, { py: 62, pr: -12, hr: 7, hy: 18, nx: 186, ny: 606, fx: 166, fy: 588, st: 0.84 }],
			[9, { py: -4, pr: 1, hr: -2, hy: -2, nx: 150, ny: 460, fx: 120, fy: 290, st: 1.04 }],
			[15, REST]
		])
	},
	// Falls on its back, bounces and drops its arms.
	dead: {
		frames: 46,
		face: f => (f < 13 ? 'golpe' : 'vencido'),
		tail: f => (f < 9 ? 'arriba' : 'suelo'),
		// prettier-ignore
		pose: through([
			[0, { gr: 4, gx: 10, gy: -4, pr: 14, hr: 14, hx: 4, nx: 210, ny: 360, fx: 170, fy: 250 }],
			[7, { gr: 34, gx: 36, gy: -84, pr: 12, hr: 14, hx: 0, nx: 160, ny: 400, fx: 110, fy: 250, ax: 330, ay: 556, aa: 22, bx: 270, by: 540, ba: 22, st: 1.06 }],
			[14, { gr: 88, gx: 72, gy: -10, hx: -50, pr: 6, hr: -6, nx: 200, ny: 380, fx: 150, fy: 240, ax: 246, ay: 500, aa: 30, bx: 226, by: 470, ba: 30, st: 0.92 }],
			[18, { gr: 80, gx: 76, gy: -46, hx: -46, st: 1.02 }],
			[23, { gr: 87, gx: 80, gy: -10, hx: -54, hr: -9, nx: 250, ny: 320, fx: 230, fy: 130, ax: 250, ay: 522, aa: 22, bx: 236, by: 490, ba: 22, st: 0.96 }],
			[26, { gr: 84, gy: -20 }],
			[31, { gr: 87, gy: -10, nx: 424, ny: 60, fx: 380, fy: 44, ax: 262, ay: 556, aa: 10, bx: 240, by: 518, ba: 16, st: 1 }],
			[45, { gr: 87 }]
		])
	}
} satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;
