import { band, type Bead, between, type Brush, ease, fill, glow, type Ink, ink, type Mote, sway, WHITE } from './brush';
import { cloudy, dye, field, type Look, step } from './field';
import { cloudlet, type Element, flash, leave, near, puff, stain, times, veiled } from './magic';

const DUSK: Ink = [126, 118, 196];
const LILAC: Ink = [190, 184, 242];
const BREATH: Ink = [240, 238, 255];

/** Wind is only seen in its threads, long and thin, that run with it. */
function blowing(time: number, angle: number): Look {
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	return (much, slopeX, slopeY, x, y) => {
		const [ahead, aside] = [x * cos + y * sin, y * cos - x * sin];
		const thread = cloudy(ahead * 0.17 + time * 0.7, aside * 2.3 + 2.5 * sway(ahead * 0.06 - time * 0.3));
		const thin = cloudy(ahead * 0.3 + time * 1.1 + 50, aside * 4.2 + 31);
		const force = (1 - Math.exp(-1.1 * much)) * (0.15 + 1.25 * thread + 0.45 * thin);
		const seen = step(0.46, 0.8, force);
		if (!seen) return 0;
		const lit = step(0.5, 0.86, force + 0.5 * (slopeY + slopeX * 0.3));
		const part = (n: number) => DUSK[n] + (WHITE[n] - DUSK[n]) * lit;
		return dye(part(0), part(1), part(2), 255 * seen * (0.34 + 0.4 * lit));
	};
}
/** A breath of wind: white, with its shade on the inner side. */
function breath(brush: Brush, beads: readonly Bead[], alpha: number, side = -1) {
	if (beads.length < 3) return;
	band(brush, beads, 1.5, 0.55 * side);
	fill(brush, ink(DUSK, 0.5 * alpha));
	band(brush, beads, 1.05, 0.15 * side);
	fill(brush, ink(LILAC, 0.9 * alpha));
	band(brush, beads, 0.72, -0.12 * side);
	fill(brush, ink(WHITE, alpha));
}
/** Part of a ring seen from the side, sharp at both ends. */
const arc = (x: number, y: number, wide: number, high: number, from: number, sweep: number, half: number): Bead[] =>
	Array.from({ length: 13 }, (_, i) => {
		const u = i / 12;
		const angle = from + sweep * u;
		return { x: x + Math.cos(angle) * wide, y: y + Math.sin(angle) * high, half: half * Math.sin(Math.PI * u ** 0.75) };
	});
/** A ring that goes round who was hit: each sheet paints the half of it that it has. */
const ring =
	(front: boolean): Mote['paint'] =>
	(brush, { x, y, size, turn, seed }, t) => {
		const open = 0.55 + 0.45 * ease(Math.min(1, t * 2));
		const alpha = Math.min(1, t * 5) * (1 - t) ** 0.7;
		const wide = size * open;
		const all = arc(x + 1.5 * sway(seed + t * 5), y, wide, wide * 0.3, turn + t * 9, 3.9, size * 0.1 * (1 - 0.5 * t));
		let run: Bead[] = [];
		for (const bead of all) {
			if (bead.y > y === front) run.push(bead);
			else {
				breath(brush, run, alpha);
				run = [];
			}
		}
		breath(brush, run, alpha);
	};
/** A thread of wind left behind. */
const draught: Mote['paint'] = (brush, { x, y, vx, vy, size, seed, age }, t) => {
	const angle = Math.atan2(vy, vx);
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	const beads = Array.from({ length: 9 }, (_, i) => {
		const u = i / 8;
		const aside = 2.6 * sway(seed + u * 3.4 - age * 0.4) * (0.4 + u);
		return {
			x: x - cos * size * u - sin * aside,
			y: y - sin * size * u + cos * aside,
			half: 1.15 * Math.sin(Math.PI * u ** 0.7)
		};
	});
	breath(brush, beads, Math.min(1, t * 6) * (1 - t) ** 0.8);
};

/** Each gust: how far back it goes, how far aside, to which side it rolls up, how much, and how long it is. */
const GUSTS = [
	[2.5, 0.75, 1, 0.5, 3.6],
	[2.1, -0.85, -1, 0.46, 4],
	[1.15, 0.5, 1, 0.66, 4.6],
	[0.95, -0.5, -1, 0.62, 4.4],
	[0.1, 0.02, 1, 0.84, 5.4]
] as const;

export const AIR_LIGHTS = [DUSK, LILAC, BREATH] as const;
export const air: Element = {
	arc: 0.02,
	ground: [[96, 90, 150], 0.26],
	veil: veiled([176, 152, 116], [232, 216, 186], 0.5),
	paint(brush, { time, whole, size, angle, hit, trail }, { mass }) {
		const r = 10.5 * size * (0.45 + 0.55 * whole);
		glow(brush, trail.behind(r), r * 3, LILAC, 0.75 * whole);
		mass.paint(brush);
		field().paint(brush, blowing(time, hit ? 0 : angle));
		if (!whole) return;
		const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
		for (const [lag, across, side, curl, long] of GUSTS) {
			const seed = lag * 9 + across * 5;
			const far = r * (lag + 0.25 * sway(time * 0.5 + seed));
			const out = r * (across + 0.16 * sway(time * 0.7 + seed * 2));
			const wide = r * curl * (1 + 0.14 * sway(time * 0.8 + seed));
			const turns = 4.9 + 1.3 * sway(time * 0.45 + seed * 3);
			const beads: Bead[] = [];
			const LINE = 12;
			const ROLL = 14;
			// It comes along its line...
			const length = Math.min(r * long, Math.max(0, trail.length - far)) * whole;
			for (let i = 0; i < LINE; i++) {
				const u = 1 - i / LINE;
				const { x, y, nx, ny } = trail.behind(far + length * u);
				const aside = out + r * 0.42 * u * sway(u * 4.2 - time * 0.55 + seed);
				beads.push({ x: x + nx * aside, y: y + ny * aside, half: 0 });
			}
			// ...and rolls up at its front.
			const { x, y } = trail.behind(far);
			for (let i = 0; i <= ROLL; i++) {
				const turn = (i / ROLL) * turns;
				const near = wide * (1 - 0.68 * (i / ROLL));
				const ahead = near * Math.sin(turn);
				const aside = out + side * (wide - near * Math.cos(turn));
				beads.push({ x: x + cos * ahead + sin * aside, y: y + sin * ahead - cos * aside, half: 0 });
			}
			const last = beads.length - 1;
			beads.forEach((bead, i) => (bead.half = r * 0.17 * curl ** 0.5 * Math.sin(Math.PI * (i / last) ** 1.15) ** 0.8));
			breath(brush, beads, whole, side);
		}
	},
	shed(shot, { mass, loose }) {
		const r = 10.5 * shot.size;
		times(6, i =>
			mass.add(puff(between(0.4, 0.75), 0.45), near(shot.trail.behind((i / 6) * shot.speed), r * 0.7), {
				...leave(shot, between(0.35, 0.6), 0.5),
				life: between(5, 11),
				size: r * between(0.8, 1.25),
				keep: 0.93
			})
		);
		loose.add(draught, near(shot.trail.behind(between(2, 5) * r), r * 1.1), {
			...leave(shot, 0.4, 0.3),
			life: between(9, 16),
			size: between(20, 38) * shot.size,
			keep: 0.9
		});
	},
	burst(at, { size, angle }, { back, veil, mass, loose }, floor) {
		back.add(flash(LILAC), at, { life: 10, size: 50 * size });
		back.add(stain([96, 90, 150], 0.4), { x: at.x, y: floor }, { life: 26, size: 30 * size });
		loose.add(flash(BREATH, 0.85), at, { life: 5, size: 32 * size });
		// A whirl that catches the target, wider above than below.
		times(10, i => {
			const up = (i % 5) / 4;
			const mote = {
				age: -i * 0.9,
				life: between(15, 21),
				size: (13 + 15 * up) * size,
				turn: i * 2.1,
				vy: -between(0.15, 0.5),
				seed: i * 7
			};
			const spot = { x: at.x, y: floor - 2 - up * 36 * size };
			back.add(ring(false), spot, mote);
			loose.add(ring(true), spot, mote);
		});
		times(26, i =>
			mass.add(
				puff(between(0.35, 0.7), 0.3),
				{ x: at.x + between(-12, 12) * size, y: floor - between(0, 38) * size },
				{
					vx: Math.cos(angle) * between(0.5, 3.6),
					vy: between(-0.7, 0.3),
					age: -(i % 9),
					life: between(7, 14),
					size: between(8, 14) * size,
					keep: 0.9
				}
			)
		);
		times(6, () =>
			loose.add(draught, near(at, 11 * size), {
				vx: Math.cos(angle) * between(3.5, 7),
				vy: between(-1.4, 1),
				life: between(9, 16),
				size: between(20, 36) * size,
				keep: 0.88
			})
		);
		times(20, i =>
			veil.add(
				cloudlet(0.85),
				{ x: at.x + between(-12, 12) * size, y: floor + between(-1, 4) },
				{
					vx: (i % 2 ? 1 : -1) * between(0.6, 2.9),
					vy: -between(0.1, 0.9),
					age: -(i % 5),
					life: between(11, 21),
					size: between(3.4, 6.4) * size,
					keep: 0.9
				}
			)
		);
	}
};
