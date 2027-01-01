import { between, type Brush, glow, type Ink, ink, line, type Mote, Motes, type Point, sway, WHITE } from './brush';
import { field } from './field';
import { around, cloudlet, flash, type Flight, gleam, type Magic, near, spark, stain, times, veiled } from './magic';

const BRONZE: Ink = [232, 120, 0];
const GOLD: Ink = [255, 196, 16];
const LEMON: Ink = [255, 244, 140];
const crackle = spark([WHITE, LEMON, GOLD, BRONZE]);
const smoke = veiled([104, 92, 78], [186, 174, 152], 0.42);

/** A broken line between two points: each half is broken again, a little less. */
function jagged(from: Point, to: Point, loose: number, halves: number): Point[] {
	let points = [from, to];
	for (let far = loose; halves > 0; halves--, far *= 0.56)
		points = points.flatMap((point, i) => {
			const next = points[i + 1];
			if (!next) return [point];
			const [dx, dy] = [next.x - point.x, next.y - point.y];
			const long = Math.hypot(dx, dy) || 1;
			const aside = (Math.random() < 0.5 ? -1 : 1) * between(0.35, 1) * far;
			const half = between(0.36, 0.64);
			return [point, { x: point.x + dx * half - (dy / long) * aside, y: point.y + dy * half + (dx / long) * aside }];
		});
	return points;
}

interface Bolt {
	points: Point[];
	/** How wide it starts and how wide it ends. */
	width: readonly [number, number];
}
/** All the bolts at once, from the light around them to their white heart, so that where they meet they are one. */
function charge(brush: Brush, bolts: readonly Bolt[], force: number) {
	for (const [wide, more, color, alpha] of [
		[1, 15, GOLD, 0.14],
		[1, 8.5, GOLD, 0.3],
		[1.35, 2.6, BRONZE, 0.95],
		[1.2, 1, GOLD, 1],
		[0.92, 0.4, LEMON, 1],
		[0.62, 0, WHITE, 1]
	] as const)
		for (const { points, width } of bolts)
			for (let i = 0; i < points.length - 1; i++) {
				// A light around is one line; what is solid gets thinner on its way.
				if (alpha < 0.5) {
					if (i) break;
					brush.beginPath();
					points.forEach(({ x, y }, n) => (n ? brush.lineTo(x, y) : brush.moveTo(x, y)));
				} else {
					brush.beginPath();
					brush.moveTo(points[i].x, points[i].y);
					brush.lineTo(points[i + 1].x, points[i + 1].y);
				}
				const u = alpha < 0.5 ? 0.5 : i / (points.length - 1);
				// It comes out of the wand as a point.
				const thick = (width[0] + (width[1] - width[0]) * u) * Math.min(1, 0.4 + u * 7) * force;
				if (thick > 0.15) line(brush, thick * wide + more * Math.min(1, force), ink(color, alpha));
			}
}

/** Small bolts that go on running over who was hit. */
const shock: Mote['paint'] = (brush, { x, y, size, turn }, t) => {
	if (Math.random() < t * 0.6) return;
	const [dx, dy] = [Math.cos(turn) * size * 0.5, Math.sin(turn) * size * 0.5];
	charge(
		brush,
		[{ points: jagged({ x: x - dx, y: y - dy }, { x: x + dx, y: y + dy }, size * 0.26, 3), width: [1.3, 0.3] }],
		1 - t * 0.6
	);
};

export const LIGHTNING_LIGHTS = [BRONZE, GOLD, LEMON] as const;
/** It does not fly: it is suddenly there, it trembles and it is gone. */
export function lightning({ from, to, floors, lasts: REACH, size, miss, onHit }: Flight): Magic {
	// When it finds nobody it is gone before who has jumped over it comes down.
	const HOLD = REACH + (miss ? 6 : 11);
	const END = HOLD + (miss ? 3 : 4);
	const back = new Motes();
	const veil = new Motes();
	const motes = new Motes();
	let time = 0;
	let hit = false;
	let drawn = -2;
	let bolts: Bolt[] = [];
	const aim = () => {
		const start = from();
		if (!miss) return to;
		return { x: start.x + (to.x - start.x) * 1.9, y: start.y + (to.y - start.y) * 1.9 };
	};
	/** A bolt never has the same shape twice. */
	const strike = () => {
		const [start, end] = [from(), aim()];
		const [dx, dy] = [end.x - start.x, end.y - start.y];
		const reach = Math.min(1, time / REACH);
		const whole = jagged(start, end, Math.hypot(dx, dy) * 0.085, 5);
		const points = whole.slice(0, Math.max(3, Math.ceil(whole.length * reach)));
		const forks = [0.16, 0.34, 0.5, 0.66, 0.82]
			.filter(at => at < reach && Math.random() < 0.75)
			.map(at => {
				const root = points[Math.floor(at * (points.length - 1))];
				const turn = Math.atan2(dy, dx) + (Math.random() < 0.5 ? -1 : 1) * between(0.3, 0.85);
				const long = between(24, 58) * size;
				const tip = { x: root.x + Math.cos(turn) * long, y: root.y + Math.sin(turn) * long };
				return { points: jagged(root, tip, long * 0.17, 3), width: [1.7 * size, 0.3] as const };
			});
		bolts = [...forks, { points, width: [4.6 * size, 2.5 * size] }];
	};
	const burst = () => {
		back.add(flash(GOLD), to, { life: 12, size: 58 * size });
		back.add(stain(GOLD, 0.9), { x: to.x, y: floors[1] }, { life: 18, size: 42 * size });
		motes.add(flash(GOLD), to, { life: 7, size: 42 * size });
		motes.add(gleam(LEMON, 9), to, { life: 7, size: 38 * size, turn: between(0, 1) });
		times(24, () =>
			motes.add(crackle, near(to, 4), {
				...around(between(2.5, 8) * size),
				life: between(8, 24),
				size: between(1, 1.9),
				pull: 0.24,
				keep: 0.93,
				floor: floors[1] + between(-4, 7)
			})
		);
		times(15, i =>
			motes.add(
				shock,
				{ x: to.x + between(-12, 12) * size, y: to.y + between(-14, 14) * size },
				{
					age: -i * 1.5,
					life: between(3, 6),
					size: between(14, 28) * size,
					turn: between(0, Math.PI)
				}
			)
		);
		times(7, i =>
			veil.add(cloudlet(0.8), near(to, 9 * size), {
				vx: between(-0.5, 0.5),
				vy: -between(0.5, 1.3),
				age: -7 - i,
				life: between(16, 26),
				size: between(7, 11) * size
			})
		);
	};
	return {
		move(frames) {
			time += frames;
			for (const some of [back, veil, motes]) some.move(frames);
			if (time < END && time - drawn >= 1.7) {
				drawn = time;
				strike();
			}
			if (!hit && time >= REACH) {
				hit = true;
				if (!miss) {
					burst();
					onHit();
				}
			}
			return time < END || motes.any || veil.any;
		},
		paint(front, behind) {
			back.paint(behind);
			veil.paint(front);
			field().paint(front, smoke(time));
			if (time < END && bolts.length) {
				const last = time > HOLD ? (END - time) / (END - HOLD) : 1;
				const force = last * (time < REACH ? 0.7 : time < REACH + 2.5 ? 1.45 : 0.82 + 0.34 * sway(time * 2.1));
				const [tip] = bolts[bolts.length - 1].points;
				glow(
					behind,
					{ x: (tip.x + to.x) / 2, y: (floors[0] + floors[1]) / 2 },
					Math.abs(to.x - tip.x) * 0.55,
					GOLD,
					0.3 * force,
					0.12
				);
				glow(front, tip, 24 * size * (0.7 + 0.3 * force), GOLD, 0.8 * Math.min(1, force));
				charge(front, bolts, force);
				glow(front, tip, 9 * size, WHITE, Math.min(1, force));
			}
			motes.paint(front);
		}
	};
}
