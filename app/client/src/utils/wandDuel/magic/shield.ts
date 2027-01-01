import {
	along,
	between,
	type Brush,
	fill,
	glow,
	type Ink,
	ink,
	line,
	mix,
	type Mote,
	Motes,
	type Point,
	sway,
	TURN,
	WHITE,
	within
} from './brush';
import { cloudy, dye, step } from './field';
import { flash, type Magic, near, spark, times } from './magic';
import { makeCanvas } from './sheets';

/**
 * The magic shield of a Korgon: a ball of light that is only seen at its edge and where the magic runs over it. It
 * trembles like water where it is hit, and it breaks like glass when he falls.
 */
type Lights = readonly [body: Ink, light: Ink, heart: Ink];

/** The ball is painted once, this big, and each Korgon wears it at his size. */
export const BALL_SIDE = 128;
const MIDDLE = BALL_SIDE / 2;
/** From its middle to its edge. */
export const BALL_RADIUS = 60;

/** Paints a square point by point: how far from its middle, from 0 to 1, and towards where. */
function paintRound(look: (far: number, turn: number, dx: number, dy: number) => number): HTMLCanvasElement {
	const { canvas, brush } = makeCanvas(BALL_SIDE, BALL_SIDE);
	if (!brush) return canvas;
	const image = brush.createImageData(BALL_SIDE, BALL_SIDE);
	const colors = new Uint32Array(image.data.buffer);
	for (let y = 0, at = 0; y < BALL_SIDE; y++)
		for (let x = 0; x < BALL_SIDE; x++, at++) {
			const [dx, dy] = [(x + 0.5 - MIDDLE) / BALL_RADIUS, (y + 0.5 - MIDDLE) / BALL_RADIUS];
			const far = Math.hypot(dx, dy);
			// The clouds repeat every 128, as does a whole turn.
			if (far < 1.03) colors[at] = look(far, (Math.atan2(dy, dx) / TURN) * 128, dx, dy);
		}
	brush.putImageData(image, 0, 0);
	return canvas;
}

/** What does not move of it: the light grows towards its edge, more on the side it comes from, and never evenly. */
export const paintBall = ([body, light, heart]: Lights) =>
	paintRound((far, turn, dx, dy) => {
		const edge = 1 - step(0.955, 1.025, far);
		const facing = 0.5 - 0.5 * (dx * 0.55 + dy * 0.83) * Math.min(1, far * 1.3);
		const uneven = cloudy(turn, far * 22 + 40);
		const rim = step(0.45, 0.99, far) ** 2.4 * (0.34 + 0.5 * facing ** 1.5 + 0.55 * uneven);
		const back = step(0.72, 0.97, far) * step(0.66, 0.95, 1 - facing) * 0.55;
		// A window of light, as on a drop.
		const shine =
			1 - step(0.06, 0.4, Math.hypot((dx + 0.44) * 0.72 - (dy + 0.52) * 0.72, (dx + 0.44 + (dy + 0.52)) * 1.9));
		const force = within(0, rim + back, 1);
		const color = mix(mix(body, light, within(0, force * 2.1, 1)), heart, within(0, force * 1.9 - 0.75, 1));
		const [red, green, blue] = mix(color, WHITE, Math.max(shine * 0.9, within(0, force * 2.4 - 1.7, 1)));
		return dye(red, green, blue, 255 * edge * within(0, 0.07 + 0.95 * force + shine * 0.6, 0.97));
	});

/** The magic that runs over it: threads that go round, more and more twisted towards the middle. */
export const paintFlow = ([, light, heart]: Lights) =>
	paintRound((far, turn) => {
		const angle = (turn / 128) * TURN + far * 2.2;
		const [along, across] = [Math.cos(angle) * 15 + far * 21, Math.sin(angle) * 15 - far * 13];
		const bent = 12 * cloudy(along * 0.6 + 60, across * 0.6);
		const thread = 1 - Math.min(1, Math.abs(cloudy(along + bent, across + 11) - 0.5) * 6);
		const force = thread ** 1.7 * step(0.12, 0.8, far) * (1 - step(0.93, 1, far));
		const [red, green, blue] = mix(light, heart, Math.min(1, force * 1.3));
		return dye(red, green, blue, 255 * 0.92 * force);
	});

/** Where a shield is, and how wide and high on each side of its middle. */
export interface Ball extends Point {
	wide: number;
	high: number;
}

/** The waves of a blow, that run over it from where it was hit. `side` is the one that was hit. */
export function tremble(ball: () => Ball, side: number, [, light, heart]: Lights): Magic {
	const LASTS = 18;
	const from = { x: side * between(0.5, 0.72), y: between(-0.4, 0.2) };
	const seed = between(0, 100);
	let time = 0;
	/** As it is a ball, a wave gets flatter where it turns. */
	const wave = (brush: Brush, open: number) => {
		const beads = Array.from({ length: 33 }, (_, i) => {
			const turn = (i / 32) * TURN;
			const far = open * (1 + 0.07 * sway(seed + turn * 3 + open * 2));
			const [x, y] = [from.x + Math.cos(turn) * far, from.y + Math.sin(turn) * far];
			const out = Math.hypot(x, y);
			const round = out > 0 ? Math.sin((Math.min(1, out / 1.35) * Math.PI) / 2) / out : 1;
			return { x: x * round, y: y * round };
		});
		brush.beginPath();
		beads.forEach(({ x, y }, i) => (i ? brush.lineTo(x, y) : brush.moveTo(x, y)));
	};
	return {
		move: frames => (time += frames) < LASTS,
		paint(brush) {
			const { x, y, wide, high } = ball();
			const t = time / LASTS;
			brush.save();
			brush.translate(x, y);
			brush.scale(wide, high);
			brush.beginPath();
			brush.arc(0, 0, 0.99, 0, TURN);
			brush.clip();
			glow(brush, from, 0.9 + t, light, 0.95 * (1 - t) ** 1.4);
			glow(brush, from, 0.75, WHITE, (1 - t) ** 2.6);
			for (let i = 0; i < 2; i++) {
				const open = t * 2.3 - i * 0.55;
				if (open <= 0.25) continue;
				const force = (1 - t) * within(0, 1.3 - open * 0.55, 1) * step(0.25, 0.7, open);
				wave(brush, open);
				// Soft on its sides, as light is.
				for (const [much, color, alpha] of [
					[0.42, light, 0.22],
					[0.24, light, 0.34],
					[0.09, heart, 0.7]
				] as const)
					line(brush, much * (1 - 0.4 * t), ink(color, alpha * force));
			}
			brush.restore();
			glow(brush, { x, y }, Math.max(wide, high) * 1.5, light, 0.4 * (1 - t) ** 2, high / wide);
		}
	};
}

/** A piece of the ball: part of its round edge, clear inside and with light on its rim. */
const shard =
	(wide: number, high: number, sweep: number, deep: number, [body, light, heart]: Lights): Mote['paint'] =>
	(brush, { x, y, turn, seed, age, spin }, t) => {
		// It turns over as it falls, like a leaf of glass.
		const over = Math.cos(seed + age * (0.16 + Math.abs(spin)));
		const alpha = Math.min(1, (1 - t) * 1.8);
		const at = (angle: number, far: number) => ({ x: Math.cos(angle) * wide * far, y: Math.sin(angle) * high * far });
		const tip = at(sweep * 0.3 * Math.sin(seed), 1 - deep);
		const middle = { x: (at(0, 1).x * 2 + tip.x) / 3, y: tip.y / 3 };
		brush.save();
		brush.translate(x, y);
		brush.rotate(turn);
		brush.scale(0.3 + 0.7 * Math.abs(over), 1);
		brush.translate(-middle.x, -middle.y);
		const [from, to] = [at(-sweep, 1), at(sweep, 1)];
		brush.beginPath();
		brush.moveTo(tip.x, tip.y);
		brush.lineTo(from.x, from.y);
		brush.quadraticCurveTo(at(0, 1).x * 1.03, 0, to.x, to.y);
		brush.closePath();
		fill(
			brush,
			along(
				brush,
				at(0, 1),
				tip,
				ink(mix(light, heart, Math.abs(over)), 0.9 * alpha),
				ink(light, 0.4 * alpha),
				ink(body, 0.12 * alpha)
			)
		);
		brush.beginPath();
		brush.moveTo(from.x, from.y);
		brush.quadraticCurveTo(at(0, 1).x * 1.03, 0, to.x, to.y);
		line(brush, 1.5, ink(over > 0.3 ? WHITE : heart, alpha));
		brush.restore();
	};
/** The air that it pushes away. */
const ring =
	(ratio: number, color: Ink): Mote['paint'] =>
	(brush: Brush, { x, y, size }, t) => {
		const open = 1 + 0.75 * Math.sqrt(t);
		brush.beginPath();
		brush.ellipse(x, y, size * open, size * ratio * open, 0, 0, TURN);
		line(brush, 3.2 * (1 - t) + 0.2, ink(color, 0.85 * (1 - t) ** 1.4));
	};

/** It breaks: its light goes out at once, and its pieces fall. */
export function shatter({ x, y, wide, high }: Ball, floor: number, lights: Lights): Magic {
	const [body, light, heart] = lights;
	const back = new Motes();
	const motes = new Motes();
	const middle = { x, y };
	back.add(flash(light), middle, { life: 13, size: wide * 2 });
	motes.add(flash(light, 0.9), middle, { life: 7, size: wide * 1.5 });
	motes.add(ring(high / wide, heart), middle, { life: 11, size: wide });
	const PIECES = 17;
	times(PIECES, i => {
		const turn = ((i + between(-0.3, 0.3)) / PIECES) * TURN;
		const push = between(1.3, 3.7);
		motes.add(
			shard(wide, high, between(0.14, 0.3), between(0.2, 0.42), lights),
			{ x: x + Math.cos(turn) * wide * 0.86, y: y + Math.sin(turn) * high * 0.86 },
			{
				vx: Math.cos(turn) * push,
				vy: Math.sin(turn) * push - 1.3,
				life: between(15, 27),
				pull: 0.19,
				keep: 0.96,
				turn,
				spin: between(-0.22, 0.22),
				floor: floor + between(-4, 7)
			}
		);
	});
	times(24, () => {
		const turn = between(0, TURN);
		const push = between(1, 5);
		motes.add(
			spark([WHITE, heart, light, body]),
			near({ x: x + Math.cos(turn) * wide * 0.8, y: y + Math.sin(turn) * high * 0.8 }, 3),
			{
				vx: Math.cos(turn) * push,
				vy: Math.sin(turn) * push - 0.8,
				life: between(12, 30),
				size: between(0.8, 1.6),
				pull: 0.16,
				keep: 0.94,
				floor: floor + between(-4, 7)
			}
		);
	});
	return {
		move(frames) {
			back.move(frames);
			motes.move(frames);
			return motes.any;
		},
		paint(front, behind) {
			back.paint(behind);
			motes.paint(front);
		}
	};
}
