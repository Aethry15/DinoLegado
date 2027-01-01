import { between, type Brush, glow, type Ink, ink, line, type Mote, sway, TURN, WHITE, within } from './brush';
import { cloudy, dye, field, type Look, step } from './field';
import { around, cloudlet, type Element, flash, leave, near, stain, times, veiled } from './magic';

const ABYSS: Ink = [22, 108, 214];
const BLUE: Ink = [54, 168, 246];
const SKY: Ink = [146, 226, 255];
const FOAM: Ink = [226, 250, 255];

/** As fast as it goes, as long as it is. */
const wet =
	(amount: number): Mote['paint'] =>
	(_brush, { x, y, vx, vy, size }, t) => {
		const r = size * (1 - 0.6 * t);
		const fast = Math.min(1, Math.hypot(vx, vy) / 7);
		for (let i = 0; i < 4; i++)
			field().add(
				{ x: x - vx * i * 0.62, y: y - vy * i * 0.62 },
				r * (1 - i * 0.2 * (0.4 + fast)),
				amount * (1 - i * 0.12)
			);
	};
/** What is behind is seen through it. It shines where it looks up, and threads of light run inside. */
function flowing(time: number, angle: number, calm: boolean): Look {
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	// While it runs its threads are long; where it breaks they go everywhere.
	const [long, thin] = calm ? [0.42, 2.2] : [1.1, 1.5];
	return (much, slopeX, slopeY, x, y) => {
		const here = much + 0.34 * (cloudy(x * 1.3 + time * 1.4, y * 1.3) - 0.5);
		const inside = step(0.3, 0.44, here);
		if (!inside) return 0;
		const steep = Math.hypot(slopeX, slopeY) || 1;
		const edge = 1 - step(0.34, 0.95, here);
		const up = (slopeX * 0.35 + slopeY * 0.94) / steep;
		const thread = cloudy((x * cos + y * sin) * long + time * 1.2, (y * cos - x * sin) * thin);
		const shine = Math.max(edge * step(0.25, 0.8, up), step(0.66, 0.78, thread) * 0.9);
		const deep = within(0, 0.55 * step(0.5, 1.6, here) + edge * Math.max(0, -up) + 0.5 * (0.5 - thread), 1);
		const part = (n: number) => {
			const base = BLUE[n] + (ABYSS[n] - BLUE[n]) * deep;
			const clear = base + (SKY[n] - base) * step(0.35, 0.7, thread) * 0.7;
			return clear + (WHITE[n] - clear) * shine;
		};
		return dye(part(0), part(1), part(2), 255 * inside * (0.78 + 0.22 * Math.max(shine, deep)));
	};
}
/** A drop that is too small to join the others. */
const drop: Mote['paint'] = (brush, { x, y, vx, vy, size }, t) => {
	const thick = size * (1 - t ** 3);
	brush.beginPath();
	brush.moveTo(x, y);
	brush.lineTo(x - vx * 0.6, y - vy * 0.6);
	line(brush, thick, ink(BLUE, 0.9));
	brush.beginPath();
	brush.moveTo(x - thick * 0.1, y - thick * 0.22);
	brush.lineTo(x - vx * 0.35, y - vy * 0.35 - thick * 0.22);
	line(brush, thick * 0.5, ink(FOAM, 0.95));
};
/** A wave that opens on the ground. */
const ripple: Mote['paint'] = (brush, { x, y, size }, t) => {
	const open = 0.25 + 0.75 * Math.sqrt(t);
	for (const [down, color, alpha] of [
		[0.8, ABYSS, 0.4],
		[0, FOAM, 0.95]
	] as const) {
		brush.beginPath();
		brush.ellipse(x, y + down, size * open, size * 0.34 * open, 0, 0, TURN);
		line(brush, 1.4 * (1 - t) + 0.3, ink(color, alpha * (1 - t)));
	}
};
/** The white water it pushes before it. */
function foam(brush: Brush, x: number, y: number, r: number, angle: number, time: number) {
	for (let i = 0; i < 17; i++) {
		// Each bubble lives a moment in its place, and comes out again in another one.
		const life = time * 0.16 + i * 0.37;
		const [born, t] = [Math.floor(life), life % 1];
		const turn = angle + 1.25 * sway(born * 3.1 + i * 7);
		const far = r * (1.04 - 0.75 * t - 0.16 * Math.abs(sway(born + i * 5)));
		brush.beginPath();
		brush.arc(x + Math.cos(turn) * far, y + Math.sin(turn) * far, r * (0.26 - 0.2 * t) + 0.3, 0, TURN);
		brush.fillStyle = ink(i % 3 ? WHITE : FOAM, 0.95);
		brush.fill();
	}
}

export const WATER_LIGHTS = [ABYSS, BLUE, FOAM] as const;
export const water: Element = {
	arc: 0.03,
	ground: [[52, 84, 130], 0.34],
	veil: veiled([196, 232, 250], WHITE, 0.72),
	paint(brush, { head, time, whole, size, angle, hit }, { mass }) {
		const r = 9.5 * size * (0.45 + 0.55 * whole);
		glow(brush, head, r * 3, SKY, 0.5 * whole);
		if (whole > 0) field().add(head, r * 1.5, 1.5 * whole);
		mass.paint(brush);
		field().paint(brush, flowing(time, hit ? -Math.PI / 2 : angle, !hit));
		if (!hit) foam(brush, head.x, head.y, r * 0.92, angle, time);
	},
	shed(shot, { mass, loose }) {
		const r = 9.5 * shot.size;
		times(5, i => {
			// A rope of water that swings, thinner and thinner until it breaks.
			const back = shot.trail.behind((i / 5) * shot.speed);
			const aside = r * 0.5 * sway((shot.time - i / 5) * 1.1);
			mass.add(
				wet(0.5),
				{ x: back.x + back.nx * aside, y: back.y + back.ny * aside },
				{
					...leave(shot, 0.52, 0.3),
					life: between(5, 9),
					size: r * between(0.8, 1.08),
					pull: 0.12,
					keep: 0.96
				}
			);
		});
		times(3, () =>
			loose.add(drop, near(shot.trail.behind(between(0, 6) * r), r * 0.8), {
				...leave(shot, 0.42, 1.3),
				life: between(10, 22),
				size: between(0.9, 2.2) * shot.size,
				pull: 0.24,
				keep: 0.97
			})
		);
	},
	burst(at, { size, angle }, { back, veil, mass, loose }, floor) {
		back.add(flash(SKY), at, { life: 9, size: 48 * size });
		back.add(stain(ABYSS, 0.62, 1.2), { x: at.x, y: floor }, { age: -4, life: 50, size: 27 * size });
		times(3, i => back.add(ripple, { x: at.x, y: floor }, { age: -3 - i * 6, life: 22, size: 36 * size }));
		loose.add(flash(FOAM, 0.8), at, { life: 4, size: 28 * size });
		// A crown of water: fingers that go up and out, and fall.
		times(46, i => {
			const turn = -Math.PI * between(-0.08, 1.08);
			const push = between(1.4, 6.8) * size;
			mass.add(wet(between(0.45, 0.7)), near(at, 4 * size), {
				vx: Math.cos(turn) * push * 0.85 + Math.cos(angle) * 1.2,
				vy: Math.sin(turn) * push * 1.1,
				age: -(i % 2),
				life: between(11, 25),
				size: between(3.6, 8.4) * size,
				pull: 0.4,
				keep: 0.97
			});
		});
		times(12, () =>
			veil.add(cloudlet(0.9), near(at, 7 * size), {
				...around(between(0.5, 2.4)),
				life: between(8, 18),
				size: between(6, 11) * size,
				keep: 0.9
			})
		);
		times(34, () =>
			loose.add(drop, near(at, 7 * size), {
				...around(between(2, 7) * size),
				life: between(12, 30),
				size: between(0.8, 2.2) * size,
				pull: 0.34,
				floor: floor + between(-5, 8)
			})
		);
	}
};
