import {
	along,
	band,
	type Bead,
	between,
	type Brush,
	ease,
	fill,
	glow,
	type Ink,
	ink,
	line,
	mix,
	type Mote,
	type Point,
	sway,
	TURN,
	WHITE,
	within
} from './brush';
import { around, cloudlet, type Element, flash, leave, near, stain, times, veiled } from './magic';

const BARK: Ink = [70, 92, 22];
const STEM: Ink = [96, 156, 34];
const LEAF: Ink = [92, 178, 38];
const LIGHT: Ink = [176, 232, 84];
const SAP: Ink = [238, 255, 172];

/** A leaf with a light half and a dark one. It gets narrow as it turns over, and then it is seen from below. */
function drawLeaf(brush: Brush, { x, y }: Point, long: number, turn: number, over: number, alpha = 1) {
	const half = long * 0.3 * (0.22 + 0.78 * Math.abs(over));
	// It is never flat: it bends to a side.
	const bend = long * 0.1;
	brush.save();
	brush.translate(x, y);
	brush.rotate(turn);
	const [above, below] = over > 0 ? [LIGHT, LEAF] : [mix(LEAF, LIGHT, 0.35), STEM];
	for (const [way, color] of [
		[-1, above],
		[1, below]
	] as const) {
		brush.beginPath();
		brush.moveTo(-long * 0.5, 0);
		brush.bezierCurveTo(-long * 0.24, way * half * 1.35 + bend, long * 0.16, way * half * 1.15 + bend, long * 0.5, 0);
		brush.quadraticCurveTo(0, bend * 1.15, -long * 0.5, 0);
		fill(brush, ink(color, alpha));
	}
	brush.beginPath();
	brush.moveTo(-long * 0.68, -bend * 0.4);
	brush.quadraticCurveTo(-long * 0.1, bend * 0.95, long * 0.3, bend * 0.3);
	line(brush, 0.6, ink(BARK, 0.6 * alpha));
	brush.restore();
}
const leaf: Mote['paint'] = (brush, mote, t) =>
	drawLeaf(
		brush,
		mote,
		mote.size * Math.min(1, 0.5 + t * 6),
		mote.turn + 0.5 * sway(mote.seed + mote.age * 0.16),
		Math.cos(mote.seed + mote.age * 0.28),
		Math.min(1, (1 - t) * 4)
	);
const pollen: Mote['paint'] = (brush, mote, t) => {
	const shine = (0.6 + 0.4 * sway(mote.seed + mote.age * 0.8)) * (1 - t);
	glow(brush, mote, mote.size * 3, LIGHT, 0.7 * shine);
	glow(brush, mote, mote.size * 1.1, WHITE, shine);
};

/** A vine with light on a side. */
function vine(brush: Brush, beads: readonly Bead[], side: number) {
	band(brush, beads, 1.35);
	fill(brush, ink(BARK));
	band(brush, beads, 0.95, side * 0.12);
	fill(brush, ink(STEM));
	band(brush, beads, 0.34, side * 0.42);
	fill(brush, ink(LIGHT));
}
/** A vine that comes out of the ground around who was hit, closes over them and goes back. `turn` is its side. */
const sprout: Mote['paint'] = (brush, { x, y, size, seed, turn, age }, t) => {
	const grown = ease(within(0, t * 3.4, 1)) * ease(within(0, (1 - t) * 3.6, 1));
	if (grown < 0.03) return;
	const way = Math.sign(turn);
	const STEPS = 18;
	let angle = -Math.PI / 2 + turn * 0.5;
	let point: Point = { x, y };
	const beads = Array.from({ length: STEPS + 1 }, (_, i) => {
		const u = i / STEPS;
		// Thin where it comes out, so that the ground closes around it.
		const bead = { ...point, half: size * 0.034 * Math.min(1, 0.35 + u * 5) * (1 - u) ** 0.55 * (0.5 + 0.5 * grown) };
		const long = (size / (STEPS - 5)) * grown * (1 - 0.62 * u);
		point = { x: point.x + Math.cos(angle) * long, y: point.y + Math.sin(angle) * long };
		angle -= way * (0.01 + 0.74 * u ** 2.2) * grown + 0.085 * sway(seed + i * 0.8 + age * 0.14);
		return bead;
	});
	const leaves = [4, 6, 9, 11].map((at, i) => {
		const [here, next] = [beads[at], beads[at + 1]];
		const out = Math.atan2(next.y - here.y, next.x - here.x) + (i % 2 ? -1 : 1) * way * 0.85;
		const long = size * (0.25 - 0.03 * i) * within(0, grown * 2 - 0.5 - i * 0.14, 1);
		return [{ x: here.x + Math.cos(out) * long * 0.52, y: here.y + Math.sin(out) * long * 0.52 }, long, out] as const;
	});
	for (const [at, long, out] of leaves.slice(0, 1)) if (long > 1) drawLeaf(brush, at, long, out, -0.9);
	vine(brush, beads, way);
	for (const [at, long, out] of leaves.slice(1)) if (long > 1) drawLeaf(brush, at, long, out, 0.95);
};

/** How far back each leaf of the whirl goes, and its turn. */
const WHIRL = Array.from({ length: 13 }, (_, i) => [(i + 0.6) / 13, (i * 2.4) % TURN] as const);

export const WOOD_LIGHTS = [STEM, LIGHT, SAP] as const;
export const wood: Element = {
	arc: 0.06,
	ground: [[72, 92, 30], 0.3],
	veil: veiled([142, 108, 60], [210, 182, 122], 0.55),
	paint(brush, shot, { mass }) {
		mass.paint(brush);
		const { head, time, whole, size, trail } = shot;
		if (!whole) return;
		const r = 8 * size * (0.45 + 0.55 * whole);
		const long = Math.min(r * 8.5, trail.length) * whole;
		glow(brush, trail.behind(r), r * 3.6, LIGHT, 0.6 * whole);
		/** A point that turns around the way of the shot. */
		const turning = (u: number, turn: number, far: number) => {
			const { x, y, nx, ny } = trail.behind(u * long);
			const aside = far * Math.sin(turn);
			return { x: x + nx * aside, y: y + ny * aside, near: Math.cos(turn) };
		};
		const leaves = (front: boolean) => {
			for (const [u, phase] of WHIRL) {
				const turn = phase + time * 0.5 - u * 2;
				const far = r * (0.75 + 1.05 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.12)));
				const at = turning(u, turn, far);
				if (at.near > 0 !== front) continue;
				// They follow the wind of the spell: they point to where they turn.
				const out = shot.angle + Math.PI - Math.cos(turn) * 0.75;
				drawLeaf(
					brush,
					at,
					r * (1.3 + 0.3 * at.near) * (1.12 - 0.5 * u),
					out,
					0.35 + 0.65 * Math.sin(turn + 1),
					front ? 1 : 0.9
				);
			}
		};
		const light = (wide: number, far: number, color: Ink, alpha: number) => {
			const beads = Array.from({ length: 13 }, (_, i) => {
				const u = i / 12;
				const { x, y, nx, ny } = trail.behind(u * long * far);
				const aside = r * 0.5 * u * sway(u * 4 - time * 0.6);
				return {
					x: x + nx * aside,
					y: y + ny * aside,
					half: r * wide * Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.04) ** 0.42)
				};
			});
			band(brush, beads);
			fill(brush, along(brush, head, beads[12], ink(color, alpha), ink(color, alpha * 0.8), ink(color, 0)));
		};
		const vines = (front: boolean) => {
			for (const which of [0, Math.PI]) {
				let run: Bead[] = [];
				const draw = () => {
					if (run.length > 1) vine(brush, run, 1);
					run = [];
				};
				for (let i = 0; i <= 30; i++) {
					const u = i / 30;
					const at = turning(
						u,
						which + u * 7 - time * 0.5,
						r * 0.95 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.06) ** 0.7)
					);
					if (at.near > 0 === front) run.push({ ...at, half: r * 0.17 * (1 - u) ** 0.5 * (0.85 + 0.25 * at.near) });
					else draw();
				}
				draw();
			}
		};
		leaves(false);
		vines(false);
		light(0.95, 1, LEAF, 0.5);
		light(0.66, 0.8, LIGHT, 0.95);
		light(0.4, 0.6, SAP, 1);
		vines(true);
		glow(brush, head, r * 1.7, SAP, 1);
		glow(brush, head, r * 1.05, WHITE, 1);
		leaves(true);
	},
	shed(shot, { loose }) {
		const r = 8 * shot.size;
		loose.add(leaf, near(shot.trail.behind(between(3, 8) * r), r), {
			...leave(shot, 0.3, 1),
			life: between(20, 36),
			size: between(7, 10.5) * shot.size,
			pull: 0.06,
			keep: 0.92,
			turn: between(0, TURN),
			spin: between(-0.2, 0.2)
		});
		times(2, () =>
			loose.add(pollen, near(shot.trail.behind(between(1, 9) * r), r), {
				...leave(shot, 0.15, 0.6),
				life: between(10, 24),
				size: between(0.9, 1.8),
				pull: -0.01,
				keep: 0.94
			})
		);
	},
	burst(at, { size, angle }, { back, veil, mass, loose }, floor) {
		back.add(flash(LIGHT), at, { life: 11, size: 52 * size });
		back.add(stain([64, 84, 24], 0.5, 1.1), { x: at.x, y: floor }, { life: 40, size: 30 * size });
		loose.add(flash(SAP, 0.85), at, { life: 5, size: 30 * size });
		const grow = (motes: typeof back, side: number, down: number, i: number) =>
			motes.add(
				sprout,
				{ x: at.x + side * 17 * size, y: floor + down },
				{
					age: -i * 0.9,
					life: between(28, 34),
					size: between(38, 54) * size,
					turn: side
				}
			);
		[-0.7, 0.3, 0.85].forEach((side, i) => grow(back, side, -4, i + 1));
		[-1.1, 1.15, 0.45, -0.4].forEach((side, i) => grow(mass, side, 3, i));
		times(18, i =>
			veil.add(
				cloudlet(0.85),
				{ x: at.x + between(-20, 20) * size, y: floor + between(-2, 4) },
				{
					vx: between(-0.9, 0.9),
					vy: -between(0.1, 0.9),
					age: -(i % 4),
					life: between(11, 20),
					size: between(3.4, 6) * size,
					keep: 0.93
				}
			)
		);
		times(20, () => {
			const turn = between(0, TURN);
			const push = between(1.8, 5.6) * size;
			loose.add(leaf, near(at, 4 * size), {
				vx: Math.cos(turn) * push + Math.cos(angle),
				vy: Math.sin(turn) * push - 1,
				life: between(28, 50),
				size: between(7.5, 12) * size,
				pull: 0.09,
				keep: 0.9,
				turn,
				spin: between(-0.3, 0.3),
				floor: floor + between(-3, 8)
			});
		});
		times(16, () =>
			loose.add(pollen, near(at, 6 * size), {
				...around(between(0.5, 3.4) * size),
				life: between(16, 34),
				size: between(1, 2.1),
				pull: -0.02,
				keep: 0.92
			})
		);
	}
};
