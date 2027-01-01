import { between, glow, type Ink, type Mote, sway, TURN, WHITE } from './brush';
import { cloudy, field, type Look, ramp } from './field';
import { around, cloudlet, type Element, flash, leave, near, spark, stain, times, veiled } from './magic';

const RED: Ink = [226, 38, 8];
const ORANGE: Ink = [255, 120, 18];
const AMBER: Ink = [255, 190, 52];
const PALE: Ink = [255, 242, 176];
/** From where it goes out to its heart. */
const HEAT = ramp([
	[0, RED, 0],
	[0.11, RED, 0],
	[0.2, RED, 0.7],
	[0.27, [244, 78, 12], 1],
	[0.42, ORANGE, 1],
	[0.68, AMBER, 1],
	[0.86, PALE, 1],
	[1, WHITE, 1]
]);
/** Tongues that run to where the fire goes. */
function burning(time: number, angle: number): Look {
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	return (much, _slopeX, _slopeY, x, y) => {
		const tongue = cloudy((x * cos + y * sin) * 0.55 + time * 0.8, (y * cos - x * sin) * 2.5 + time * 0.3);
		// However much there is, it is never all white.
		const hot = 1 - Math.exp(-0.95 * much);
		return HEAT(hot * (0.56 + 0.82 * tongue) - (1 - tongue) * 0.22);
	};
}
/** A tongue of fire, wide where it burns and sharp where it goes out. `to` is where it points. */
const tongue =
	(amount: number, to: number, long = 0.66): Mote['paint'] =>
	(_brush, { x, y, size, seed, age }, t) => {
		const r = size * (1 - 0.6 * t);
		const angle = to + 0.55 * sway(seed + age * 0.4);
		for (let i = 0; i < 5; i++) {
			const far = r * i * long;
			field().add(
				{ x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far },
				r * (1 - i * 0.18),
				amount * (1 - t) ** 0.6 * (1 - i * 0.07)
			);
		}
	};
const ember = spark([PALE, AMBER, ORANGE, RED]);

export const FIRE_LIGHTS = [RED, ORANGE, PALE] as const;
export const fire: Element = {
	arc: 0.05,
	ground: [ORANGE, 0.5],
	veil: veiled([104, 78, 68], [196, 168, 148], 0.46),
	paint(brush, { head, time, whole, size, angle, hit }, { mass }) {
		const r = 11 * size * (0.45 + 0.55 * whole);
		glow(brush, head, r * (3.1 + 0.3 * sway(time * 0.9)), ORANGE, 0.55 * whole);
		if (whole > 0) {
			field().add(head, r * 1.5, 1.1 * whole);
			field().add(
				{ x: head.x + Math.cos(angle) * r * 0.2, y: head.y + Math.sin(angle) * r * 0.2 },
				r * 0.95,
				1.5 * whole
			);
		}
		mass.paint(brush);
		field().paint(brush, burning(time, hit ? -Math.PI / 2 : angle));
	},
	shed(shot, { mass, loose }) {
		const r = 11 * shot.size;
		// It leaves itself behind: what was its head is now its tail, and there it goes out.
		times(7, i =>
			mass.add(
				tongue(between(0.4, 0.75), shot.angle + Math.PI),
				near(shot.trail.behind((i / 7) * shot.speed), r * 0.46),
				{
					...leave(shot, between(0.3, 0.62), 0.8),
					life: between(3, 8.5),
					size: r * between(0.55, 1),
					pull: -0.1,
					keep: 0.92
				}
			)
		);
		times(2, () =>
			loose.add(ember, near(shot.trail.behind(between(0, 3) * r), r * 0.6), {
				...leave(shot, 0.28, 1.4),
				life: between(12, 28),
				size: between(0.7, 1.4),
				pull: 0.04,
				keep: 0.95
			})
		);
	},
	burst(at, { size, angle }, { back, veil, mass, loose }, floor) {
		back.add(flash(ORANGE), at, { life: 14, size: 62 * size });
		back.add(stain(ORANGE, 0.8), { x: at.x, y: floor }, { life: 30, size: 40 * size });
		loose.add(flash(AMBER, 0.8), at, { life: 5, size: 34 * size });
		times(9, i =>
			veil.add(cloudlet(0.7), near(at, 9 * size), {
				vx: between(-0.6, 0.6),
				vy: -between(0.9, 2.1),
				age: -6 - i,
				life: between(16, 27),
				size: between(6, 10) * size,
				keep: 0.97
			})
		);
		// It opens with the push it brought, and then it only goes up.
		times(44, i => {
			const push = between(0.4, 5.6) * size;
			const turn = between(0, TURN);
			mass.add(tongue(between(0.36, 0.7), -Math.PI / 2, 0.7), near(at, 5 * size), {
				vx: Math.cos(turn) * push + Math.cos(angle) * 1.3,
				vy: Math.sin(turn) * push * 0.85 - 0.3,
				age: -(i % 3),
				life: between(8, 21),
				size: between(6, 12.5) * size,
				pull: -0.19,
				keep: 0.83
			});
		});
		// What goes on burning on who was hit.
		times(26, i =>
			mass.add(
				tongue(0.8, -Math.PI / 2, 0.95),
				{ x: at.x + between(-12, 12) * size, y: floor - between(1, 15) * size },
				{
					vx: between(-0.25, 0.25),
					vy: -between(0.8, 1.6),
					age: -8 - i * 0.7,
					life: between(6, 11),
					size: between(3, 5.6) * size,
					pull: -0.06
				}
			)
		);
		times(26, () =>
			loose.add(ember, near(at, 3), {
				...around(between(2, 7.5) * size),
				life: between(14, 38),
				size: between(0.8, 1.8),
				pull: 0.15,
				keep: 0.94,
				floor: floor + between(-5, 7)
			})
		);
	}
};
