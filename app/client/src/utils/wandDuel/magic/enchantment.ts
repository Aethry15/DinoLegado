import {
	band,
	type Bead,
	between,
	type Brush,
	ease,
	fill,
	glow,
	type Ink,
	ink,
	Motes,
	type Point,
	sway,
	TURN,
	WHITE,
	within
} from './brush';
import { field } from './field';
import { around, cloudlet, flash, gleam, type Magic, near, spark, stain, times, veiled } from './magic';

const [MOSS, GREEN, MINT]: readonly Ink[] = [
	[10, 132, 24],
	[56, 232, 46],
	[208, 255, 178]
];
const wisp = spark([WHITE, MINT, GREEN, MOSS]);
const smoke = veiled([104, 206, 92], [238, 255, 224], 0.86);

/** When nothing is seen of who is inside. */
const CHANGE = 15;

/**
 * Green light winds around who was hit, from the feet up, and closes over them in smoke. When it opens, they are
 * already somebody else. `spot` is between the feet, and `onChange` is when nobody can see it.
 */
export function enchantment(spot: () => Point, wide: number, high: number, onChange: () => void): Magic {
	const back = new Motes();
	const veil = new Motes();
	const motes = new Motes();
	let time = 0;
	let shed = 0;
	let changed = false;
	const first = spot();
	back.add(stain(GREEN, 0.9), first, { life: 42, size: wide * 1.9 });

	/** Ribbons that go up around him, no two alike. Each one is half seen in front and half behind. */
	const ribbons = Array.from({ length: 4 }, (_, i) => ({
		starts: (i * TURN) / 4 + between(-0.4, 0.4),
		turns: between(0.95, 1.5),
		long: between(0.5, 0.85),
		late: i * 1.3,
		tilt: between(-0.16, 0.16),
		half: [1.7, 1, 1.4, 0.8][i],
		far: between(0.82, 1.12)
	}));
	const wind = (brush: Brush, front: boolean) => {
		const gone = Math.max(0, 1 - Math.max(0, time - CHANGE) / 5);
		if (!gone) return;
		const { x, y } = spot();
		for (const { starts, turns, long, late, tilt, half, far } of ribbons) {
			const head = ease(within(0, (time - late) / (CHANGE - late), 1)) * (1.08 + long);
			let run: Bead[] = [];
			const draw = () => {
				if (run.length > 2)
					for (const [more, color, alpha] of [
						[3.4, GREEN, 0.22],
						[1.8, GREEN, 0.85],
						[0.95, MINT, 1],
						[0.4, WHITE, 1]
					] as const) {
						band(brush, run, more);
						fill(brush, ink(color, alpha * gone * (front ? 1 : 0.6)));
					}
				run = [];
			};
			const BEADS = 44;
			for (let i = 0; i <= BEADS; i++) {
				const part = i / BEADS;
				const up = head - part * long;
				if (up < 0) break;
				const turn = starts + up * TURN * turns + time * 0.13;
				const out =
					wide *
					far *
					(0.62 + 0.42 * Math.sin(Math.PI * Math.min(1, up * 0.85 + 0.1)) + 0.06 * sway(time * 0.4 + up * 7 + starts));
				// It is thinner where it turns away, at its two ends and above, where it goes out.
				const side = Math.sin(turn);
				const thick =
					half * Math.sin(Math.PI * part ** 0.7) * (0.55 + 0.45 * Math.abs(side)) * within(0, (1.3 - up) * 3, 1);
				if (side > 0 !== front || thick <= 0) {
					draw();
					continue;
				}
				run.push({
					x: x + Math.cos(turn) * out,
					y: y - up * high + side * out * 0.3 + Math.cos(turn) * out * tilt,
					half: thick
				});
			}
			draw();
		}
	};
	const close = () => {
		const { x, y } = spot();
		const middle = { x, y: y - high * 0.5 };
		back.add(flash(GREEN), middle, { life: 14, size: high * 1.3 });
		motes.add(gleam(MINT, 9), middle, { life: 9, size: high * 0.85, turn: between(0, 1) });
		times(30, () =>
			motes.add(wisp, near(middle, wide * 0.5), {
				...around(between(1.4, 5)),
				life: between(12, 30),
				size: between(0.9, 1.9),
				pull: -0.03,
				keep: 0.92
			})
		);
	};
	const go = (frames: number) => {
		time += frames;
		for (const some of [back, veil, motes]) some.move(frames);
		for (shed += frames; shed >= 1; shed--) {
			const { x, y } = spot();
			if (time < CHANGE)
				times(2, () =>
					motes.add(
						wisp,
						{ x: x + between(-1, 1) * wide, y: y + between(-3, 3) },
						{
							vx: between(-0.3, 0.3),
							vy: -between(1, 2.8),
							life: between(10, 20),
							size: between(0.8, 1.6),
							keep: 0.97
						}
					)
				);
			// The smoke comes out all over, from where the ribbons are closing.
			if (time > CHANGE - 7 && time < CHANGE + 3)
				times(7, () => {
					const side = between(-1, 1);
					veil.add(
						cloudlet(1.05),
						{ x: x + side * 0.72 * wide, y: y - between(-0.03, 0.98) * high },
						{
							vx: side * between(0.3, 1.5),
							vy: -between(-0.1, 1),
							life: between(10, 24),
							size: between(0.22, 0.44) * wide,
							pull: -0.03,
							keep: 0.94
						}
					);
				});
		}
		if (!changed && time >= CHANGE) {
			changed = true;
			close();
			onChange();
		}
	};
	return {
		move(frames) {
			for (let rest = frames; rest > 0; rest--) go(Math.min(1, rest));
			return !changed || veil.any || motes.any;
		},
		paint(front, behind) {
			back.paint(behind);
			wind(behind, false);
			const { x, y } = spot();
			if (!changed) glow(front, { x, y: y - high * 0.5 }, high * 0.85, GREEN, 0.5 * (time / CHANGE));
			wind(front, true);
			veil.paint(front);
			field().paint(front, smoke(time));
			motes.paint(front);
		}
	};
}
