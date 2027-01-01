/**
 * What the magic of the duel is painted with: soft lights, bands that get thinner, and motes that go their own way
 * once they are left behind. Everything is in the units of the scene of a fight.
 */
export type Brush = CanvasRenderingContext2D;
export interface Point {
	x: number;
	y: number;
}
/** Red, green and blue. */
export type Ink = readonly [number, number, number];
/** A point of a band, and how wide it is there on each side. */
export interface Bead extends Point {
	half: number;
}

export const TURN = Math.PI * 2;
export const WHITE: Ink = [255, 255, 255];

export const ink = ([red, green, blue]: Ink, alpha = 1) =>
	`rgba(${Math.round(red)},${Math.round(green)},${Math.round(blue)},${alpha.toFixed(3)})`;
export const within = (from: number, value: number, to: number) => Math.max(from, Math.min(value, to));
export const ease = (t: number) => t * t * (3 - 2 * t);
/** From one value to another, by chance. */
export const between = (from: number, to: number) => from + (to - from) * Math.random();
export const mix = (from: Ink, to: Ink, t: number): Ink => [
	from[0] + (to[0] - from[0]) * t,
	from[1] + (to[1] - from[1]) * t,
	from[2] + (to[2] - from[2]) * t
];
/** Goes through the colors of a list as `t` goes from 0 to 1. */
export function shade(colors: readonly Ink[], t: number): Ink {
	const at = within(0, t, 0.9999) * (colors.length - 1);
	return mix(colors[Math.floor(at)], colors[Math.floor(at) + 1], at % 1);
}
/** Goes up and down between -1 and 1 without ever repeating itself: nothing alive moves like a clock. */
export const sway = (t: number) => (Math.sin(t) + 0.5 * Math.sin(2.3 * t + 1.7) + 0.25 * Math.sin(4.1 * t + 0.6)) / 1.5;

/** How a light goes out from its middle to its edge. */
const FADING = [
	[0, 1],
	[0.2, 0.74],
	[0.42, 0.38],
	[0.66, 0.13],
	[0.85, 0.03],
	[1, 0]
] as const;

/** A light that goes out softly. `flat` squashes it, as when it falls on the ground. */
export function glow(brush: Brush, { x, y }: Point, radius: number, color: Ink, alpha: number, flat = 1) {
	if (radius < 0.5 || alpha <= 0.004) return;
	const light = brush.createRadialGradient(0, 0, 0, 0, 0, radius);
	for (const [at, part] of FADING) light.addColorStop(at, ink(color, alpha * part));
	brush.save();
	brush.translate(x, y);
	brush.scale(1, flat);
	brush.fillStyle = light;
	brush.fillRect(-radius, -radius, radius * 2, radius * 2);
	brush.restore();
}

/** Goes on through the points without corners. */
function follow(brush: Brush, points: readonly Point[]) {
	for (let i = 0; i < points.length - 1; i++) {
		const [here, next] = [points[i], points[i + 1]];
		brush.quadraticCurveTo(here.x, here.y, (here.x + next.x) / 2, (here.y + next.y) / 2);
	}
	const last = points[points.length - 1];
	brush.lineTo(last.x, last.y);
}

/** The outline of a band. `wide` makes it thinner or wider and `up` moves it to its left, in parts of its own width. */
export function band(brush: Brush, beads: readonly Bead[], wide = 1, up = 0) {
	const sides = beads.map(({ x, y, half }, i) => {
		const before = beads[Math.max(0, i - 1)];
		const after = beads[Math.min(beads.length - 1, i + 1)];
		const long = Math.hypot(after.x - before.x, after.y - before.y) || 1;
		const [nx, ny] = [(after.y - before.y) / long, (before.x - after.x) / long];
		return [1, -1].map(side => {
			const far = half * (up + side * wide);
			return { x: x + nx * far, y: y + ny * far };
		});
	});
	const left = sides.map(([point]) => point);
	const right = sides.map(([, point]) => point).reverse();
	brush.beginPath();
	brush.moveTo(left[0].x, left[0].y);
	follow(brush, left);
	follow(brush, right);
	brush.closePath();
}

/** A closed shape without corners through the points around it. */
export function blob(brush: Brush, points: readonly Point[]) {
	const last = points[points.length - 1];
	brush.beginPath();
	brush.moveTo((last.x + points[0].x) / 2, (last.y + points[0].y) / 2);
	points.forEach((point, i) => {
		const next = points[(i + 1) % points.length];
		brush.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
	});
	brush.closePath();
}

export const fill = (brush: Brush, style: string | CanvasGradient) => {
	brush.fillStyle = style;
	brush.fill();
};
export const line = (brush: Brush, width: number, style: string | CanvasGradient) => {
	brush.lineWidth = width;
	brush.lineCap = brush.lineJoin = 'round';
	brush.strokeStyle = style;
	brush.stroke();
};
/** A color that changes from one point to another. */
export function along(brush: Brush, from: Point, to: Point, ...colors: string[]): CanvasGradient {
	const gradient = brush.createLinearGradient(from.x, from.y, to.x, to.y);
	colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
	return gradient;
}

/** Where something has been, to hang its tail from there. */
export class Trail {
	private readonly points: Point[] = [];
	length = 0;

	add(point: Point) {
		const last = this.points[0];
		if (last) this.length += Math.hypot(point.x - last.x, point.y - last.y);
		this.points.unshift({ ...point });
	}

	/** The point that is that far behind the head, and what is at its left. */
	behind(far: number): Point & { nx: number; ny: number } {
		const { points } = this;
		let left = far;
		for (let i = 0; i < points.length - 1; i++) {
			const [dx, dy] = [points[i].x - points[i + 1].x, points[i].y - points[i + 1].y];
			const long = Math.hypot(dx, dy);
			if (!long) continue;
			if (left <= long || i === points.length - 2) {
				const part = Math.min(1, left / long);
				return { x: points[i].x - dx * part, y: points[i].y - dy * part, nx: dy / long, ny: -dx / long };
			}
			left -= long;
		}
		return { ...points[points.length - 1], nx: 0, ny: -1 };
	}
}

/** A bit of something that was thrown or left behind: from then on nobody holds it. */
export interface Mote extends Point {
	vx: number;
	vy: number;
	/** In frames. Before zero it waits without being seen. */
	age: number;
	life: number;
	size: number;
	/** What pulls it to the ground, or up when it is negative. */
	pull: number;
	/** How much of its speed it keeps from one frame to the next. */
	keep: number;
	turn: number;
	spin: number;
	/** What makes it different from the others. */
	seed: number;
	/** The ground it stops on. */
	floor?: number;
	/** `t` goes from 0 to 1 during its life. */
	paint(brush: Brush, mote: Mote, t: number): void;
}

export class Motes {
	private list: Mote[] = [];

	get any() {
		return this.list.length > 0;
	}

	add(paint: Mote['paint'], at: Point, mote: Partial<Mote> & { life: number }) {
		this.list.push({
			vx: 0,
			vy: 0,
			age: 0,
			size: 1,
			pull: 0,
			keep: 1,
			turn: 0,
			spin: 0,
			seed: Math.random() * 100,
			...mote,
			x: at.x,
			y: at.y,
			paint
		});
	}

	move(frames: number) {
		for (const mote of this.list) {
			mote.age += frames;
			if (mote.age < 0) continue;
			const kept = mote.keep ** frames;
			mote.vx *= kept;
			mote.vy = mote.vy * kept + mote.pull * frames;
			mote.x += mote.vx * frames;
			mote.y += mote.vy * frames;
			mote.turn += mote.spin * frames;
			if (mote.floor !== undefined && mote.y > mote.floor) {
				mote.y = mote.floor;
				mote.vy = mote.pull = mote.spin = 0;
				mote.vx *= 0.5;
			}
		}
		this.list = this.list.filter(({ age, life }) => age < life);
	}

	paint(brush: Brush) {
		for (const mote of this.list) if (mote.age >= 0) mote.paint(brush, mote, mote.age / mote.life);
	}
}
