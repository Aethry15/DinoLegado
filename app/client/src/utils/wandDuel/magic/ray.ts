import { band, between, ease, fill, glow, type Ink, ink, Motes, type Point, sway, WHITE } from './brush';
import { field } from './field';
import { around, cloudlet, flash, type Flight, gleam, type Magic, near, spark, stain, times, veiled } from './magic';

const MOSS: Ink = [10, 132, 24];
const GREEN: Ink = [56, 232, 46];
const MINT: Ink = [208, 255, 178];
const wisp = spark([WHITE, MINT, GREEN, MOSS]);
const fume = veiled([36, 150, 44], [172, 248, 142], 0.5);

export const RAY_LIGHTS = [MOSS, GREEN, MINT] as const;
/** The green ray of the Korgons, that goes on hitting: a line of light with two more going round it. */
export function ray({ from, to, floors, lasts: REACH, size, miss, onHit }: Flight): Magic {
	// When it finds nobody it is gone before who has jumped over it comes down.
	const HOLD = REACH + (miss ? 5 : 12);
	const END = HOLD + (miss ? 4 : 6);
	const back = new Motes();
	const veil = new Motes();
	const motes = new Motes();
	let time = 0;
	let hit = false;
	let shed = 0;
	const seed = between(0, 50);
	const end = () => {
		if (!miss) return to;
		const start = from();
		return { x: start.x + (to.x - start.x) * 1.9, y: start.y + (to.y - start.y) * 1.9 };
	};
	/** A point of the ray, aside from its middle line. */
	const spot = (start: Point, stop: Point, u: number, aside: number) => {
		const [dx, dy] = [stop.x - start.x, stop.y - start.y];
		const long = Math.hypot(dx, dy) || 1;
		const loose = aside + 2.6 * size * Math.sin(Math.PI * u) * sway(seed + u * 7 - time * 0.9);
		return { x: start.x + dx * u - (dy / long) * loose, y: start.y + dy * u + (dx / long) * loose };
	};
	const go = (frames: number) => {
		time += frames;
		for (const some of [back, veil, motes]) some.move(frames);
		if (!hit && time >= REACH) {
			hit = true;
			if (!miss) {
				back.add(flash(GREEN), to, { life: 14, size: 56 * size });
				back.add(stain(GREEN, 0.7), { x: to.x, y: floors[1] }, { life: 24, size: 40 * size });
				motes.add(flash(GREEN), to, { life: 9, size: 40 * size });
				motes.add(gleam(MINT, 8), to, { life: 8, size: 32 * size, turn: between(0, 1) });
				onHit();
			}
		}
		for (shed += frames; shed >= 1; shed--) {
			if (time < REACH || time > HOLD + 2) continue;
			const [start, stop] = [from(), end()];
			if (!miss)
				times(3, () =>
					motes.add(wisp, near(to, 4 * size), {
						...around(between(1.6, 5.8) * size),
						life: between(8, 20),
						size: between(0.9, 1.8),
						pull: 0.12,
						keep: 0.92,
						floor: floors[1] + between(-4, 7)
					})
				);
			// The air it has burnt goes on rising when it is gone.
			times(5, () =>
				veil.add(cloudlet(0.5), near(spot(start, stop, between(0.04, 0.96), 0), 2.5), {
					...around(0.35),
					age: -4,
					life: between(7, 15),
					size: between(2.6, 5) * size,
					pull: -0.03
				})
			);
		}
	};
	return {
		move(frames) {
			for (let rest = frames; rest > 0; rest--) go(Math.min(1, rest));
			return time < END || motes.any || veil.any;
		},
		paint(front, behind) {
			back.paint(behind);
			veil.paint(front);
			field().paint(front, fume(time));
			if (time < END) {
				const [start, stop] = [from(), end()];
				const force = (time < HOLD ? 1 + 0.16 * sway(time * 1.6) : (END - time) / (END - HOLD)) * size;
				const reach = ease(Math.min(1, time / REACH));
				const beads = (half: (u: number) => number, aside: (u: number) => number = () => 0) =>
					Array.from({ length: 33 }, (_, i) => {
						const u = (i / 32) * reach;
						// Its front is sharp until it gets there.
						const tip = reach < 1 ? Math.min(1, (1 - i / 32) * 5) : 1;
						return { ...spot(start, stop, u, aside(u)), half: half(u) * tip };
					});
				const ground = { x: (start.x + stop.x) / 2, y: (floors[0] + floors[1]) / 2 };
				glow(behind, ground, Math.abs(stop.x - start.x) * 0.55 * reach, GREEN, 0.3 * force, 0.12);
				glow(front, start, 24 * force, GREEN, 0.75);
				const body = beads(u => force * (1 + 0.34 * sway(u * 15 - time * 1.9 + seed)) * Math.min(1, 0.45 + u * 9));
				for (const [wide, color, alpha] of [
					[8, GREEN, 0.13],
					[5, GREEN, 0.28],
					[2.9, MOSS, 0.55],
					[2.4, GREEN, 1],
					[1.5, MINT, 1],
					[0.85, WHITE, 1]
				] as const) {
					band(front, body, wide);
					fill(front, ink(color, alpha));
				}
				for (const which of [0, Math.PI]) {
					const turn = (u: number) => u * 21 - time * 1.25 + which + 0.8 * sway(u * 5 + seed);
					const strand = beads(
						u => force * 0.72 * (0.5 + 0.5 * Math.cos(turn(u))),
						u => (5.6 + 2 * sway(u * 6 - time * 0.5)) * size * Math.sin(turn(u)) * Math.min(1, u * 8, (1.04 - u) * 8)
					);
					band(front, strand, 2.1);
					fill(front, ink(GREEN, 0.55));
					band(front, strand);
					fill(front, ink(MINT, 0.95));
				}
				glow(front, start, 9 * force, WHITE, 1);
				if (reach === 1 && !miss) {
					glow(front, to, (20 + 5 * sway(time * 1.3)) * force, GREEN, 0.85);
					glow(front, to, 11 * force, WHITE, 1);
				}
			}
			motes.paint(front);
		}
	};
}
