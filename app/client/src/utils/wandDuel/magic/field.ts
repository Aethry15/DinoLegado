import type { Brush, Ink, Point } from './brush';

/**
 * Fire, water and smoke are not drawn piece by piece: each puff only says where there is some of it and how much, and
 * the whole is painted afterwards, point by point. That is why it joins, opens and breaks on its own.
 */

/** The side of the square of clouds, which repeats itself without being noticed. */
const SIDE = 128;
let clouds: Float32Array | undefined;

/** Soft clouds of chance between 0 and 1: big ones, and smaller and smaller ones inside. */
function makeClouds(): Float32Array {
	const made = new Float32Array(SIDE * SIDE);
	for (let cells = 8, force = 1; cells <= 64; cells *= 2, force *= 0.55) {
		const dots = Float32Array.from({ length: cells * cells }, Math.random);
		const size = SIDE / cells;
		for (let y = 0; y < SIDE; y++)
			for (let x = 0; x < SIDE; x++) {
				const [column, row] = [Math.floor(x / size), Math.floor(y / size)];
				const [u, v] = [x / size - column, y / size - row].map(t => t * t * (3 - 2 * t));
				const dot = (right: number, down: number) => dots[((row + down) % cells) * cells + ((column + right) % cells)];
				const above = dot(0, 0) + (dot(1, 0) - dot(0, 0)) * u;
				const below = dot(0, 1) + (dot(1, 1) - dot(0, 1)) * u;
				made[y * SIDE + x] += force * (above + (below - above) * v);
			}
	}
	let [least, most] = [Infinity, -Infinity];
	for (const value of made) {
		least = Math.min(least, value);
		most = Math.max(most, value);
	}
	return made.map(value => (value - least) / (most - least));
}

/** How cloudy it is at a point, from 0 to 1. */
export function cloudy(x: number, y: number): number {
	const all = (clouds ??= makeClouds());
	const [left, top] = [Math.floor(x), Math.floor(y)];
	const [u, v] = [x - left, y - top];
	const [x0, x1] = [left & (SIDE - 1), (left + 1) & (SIDE - 1)];
	const [y0, y1] = [(top & (SIDE - 1)) * SIDE, ((top + 1) & (SIDE - 1)) * SIDE];
	const above = all[y0 + x0] + (all[y0 + x1] - all[y0 + x0]) * u;
	const below = all[y1 + x0] + (all[y1 + x1] - all[y1 + x0]) * u;
	return above + (below - above) * v;
}

/** The color of a point, as the canvas keeps it. */
export const dye = (red: number, green: number, blue: number, alpha: number) =>
	((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0;
/** Goes from 0 to 1 between two values, without corners. */
export const step = (from: number, to: number, value: number) => {
	const t = value <= from ? 0 : value >= to ? 1 : (value - from) / (to - from);
	return t * t * (3 - 2 * t);
};

/** A list of colors turned into one for each value from 0 to 1: `[value, color, alpha]`. */
export function ramp(stops: readonly (readonly [number, Ink, number])[]): (value: number) => number {
	const STEPS = 255;
	const colors = Uint32Array.from({ length: STEPS + 1 }, (_, i) => {
		const value = i / STEPS;
		const after = Math.max(
			1,
			stops.findIndex(([at]) => at >= value)
		);
		const [[from, first, clear], [to, second, solid]] = [stops[after - 1], stops[after]];
		const t = (value - from) / (to - from);
		const [red, green, blue] = first.map((part, n) => part + (second[n] - part) * t);
		return dye(red, green, blue, 255 * (clear + (solid - clear) * t));
	});
	return value => colors[value <= 0 ? 0 : value >= 1 ? STEPS : Math.floor(value * STEPS)];
}

/** How much there is at a point, towards where there is more, and which point it is. */
export type Look = (much: number, slopeX: number, slopeY: number, x: number, y: number) => number;

/** The scene of a fight and some more around it. */
const [WIDTH, HEIGHT, MARGIN] = [608, 400, 60];

class Field {
	private readonly much = new Float32Array(WIDTH * HEIGHT);
	private readonly sheet = document.createElement('canvas');
	private readonly pen: Brush | null;
	private box = [WIDTH, HEIGHT, 0, 0];

	constructor() {
		this.sheet.width = WIDTH;
		this.sheet.height = HEIGHT;
		this.pen = this.sheet.getContext('2d', { willReadFrequently: true });
	}

	/** A puff: more in its middle and nothing at its edge. */
	add({ x, y }: Point, radius: number, amount: number) {
		if (radius < 0.6 || amount <= 0) return;
		const [cx, cy] = [x + MARGIN, y + MARGIN];
		const left = Math.max(1, Math.ceil(cx - radius));
		const right = Math.min(WIDTH - 2, Math.floor(cx + radius));
		const top = Math.max(1, Math.ceil(cy - radius));
		const bottom = Math.min(HEIGHT - 2, Math.floor(cy + radius));
		if (left > right || top > bottom) return;
		const [a, b, c, d] = this.box;
		this.box = [Math.min(a, left), Math.min(b, top), Math.max(c, right), Math.max(d, bottom)];
		const whole = radius * radius;
		for (let row = top; row <= bottom; row++) {
			const down = (row - cy) ** 2;
			for (let column = left, at = row * WIDTH + left; column <= right; column++, at++) {
				const inside = 1 - ((column - cx) ** 2 + down) / whole;
				if (inside > 0) this.much[at] += amount * inside * inside;
			}
		}
	}

	/** Paints all there is, and is empty again. */
	paint(brush: Brush, look: Look) {
		const [left, top, right, bottom] = this.box;
		const [wide, high] = [right - left + 1, bottom - top + 1];
		if (!this.pen || wide < 1 || high < 1) return;
		const { much } = this;
		const image = this.pen.createImageData(wide, high);
		const colors = new Uint32Array(image.data.buffer);
		for (let row = top, to = 0; row <= bottom; row++)
			for (let at = row * WIDTH + left, column = left; column <= right; column++, at++, to++) {
				const here = much[at];
				if (here > 0.02)
					colors[to] = look(
						here,
						much[at + 1] - much[at - 1],
						much[at + WIDTH] - much[at - WIDTH],
						column - MARGIN,
						row - MARGIN
					);
			}
		for (let row = top; row <= bottom; row++) much.fill(0, row * WIDTH + left, row * WIDTH + right + 1);
		this.box = [WIDTH, HEIGHT, 0, 0];
		this.pen.putImageData(image, 0, 0);
		brush.drawImage(this.sheet, 0, 0, wide, high, left - MARGIN, top - MARGIN, wide, high);
	}
}

let shared: Field | undefined;
/** One for everything: each spell leaves it empty for the next one. */
export const field = () => (shared ??= new Field());
