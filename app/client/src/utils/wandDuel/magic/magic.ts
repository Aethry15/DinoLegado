import {
	band,
	between,
	type Brush,
	ease,
	fill,
	glow,
	type Ink,
	ink,
	line,
	type Mote,
	Motes,
	type Point,
	shade,
	sway,
	Trail,
	TURN,
	WHITE,
	within
} from './brush';
import { cloudy, dye, field, type Look, step } from './field';

/**
 * The magic of the duel, painted anew on every frame: a spell gathers at the tip of the wand, flies with a tail that
 * hangs from where it has been, bursts where it hits and leaves something behind. As in the rest of the fights, magic
 * is light: white in its heart, of its color around, and without a dark edge.
 */
export interface Magic {
	/** It answers false when there is nothing left of it. */
	move(frames: number): boolean;
	/** `back` is behind the fighters: what is on the ground, and what goes round them. */
	paint(front: Brush, back: Brush): void;
}
export interface Flight {
	/** The tip of the wand, which moves with who holds it. */
	from(): Point;
	to: Point;
	/** The ground under who casts it and under the target. */
	floors: readonly [number, number];
	/** Frames it takes to get there. */
	lasts: number;
	size: number;
	/** It finds nobody there and goes on. */
	miss?: boolean;
	/** Only if it does not miss. */
	onHit(): void;
}

/* What all of them have */

/** The light of a blow, and of a spell leaving the wand. */
export const flash =
	(color: Ink, force = 1): Mote['paint'] =>
	(brush, mote, t) => {
		glow(brush, mote, mote.size * (0.75 + 0.45 * t), color, 0.8 * force * (1 - t) ** 1.6);
		glow(brush, mote, mote.size * 0.5, WHITE, force * (1 - t) ** 2.2);
	};

/** Rays that open from a point and go out at once. */
export const gleam =
	(color: Ink, rays: number): Mote['paint'] =>
	(brush, { x, y, size, turn, seed }, t) => {
		for (let i = 0; i < rays; i++) {
			const angle = turn + (i / rays) * TURN + 0.35 * sway(seed + i * 5);
			const long = size * (0.75 + 0.4 * sway(seed * 2 + i * 7)) * (0.5 + 0.5 * ease(Math.min(1, t * 2)));
			const near = long * t * 0.8;
			const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
			const at = (far: number, half: number) => ({ x: x + cos * far, y: y + sin * far, half });
			band(brush, [at(near, 0), at(near + (long - near) * 0.3, size * 0.05 * (1 - t)), at(long, 0)]);
			fill(brush, ink(color, 1 - t * 0.6));
		}
	};

/** Light or shade lying on the ground. */
export const stain =
	(color: Ink, alpha: number, grow = 1.3): Mote['paint'] =>
	(brush, mote, t) =>
		glow(
			brush,
			mote,
			mote.size * (1 + (grow - 1) * Math.sqrt(t)),
			color,
			alpha * Math.min(1, t * 8) * (1 - t) ** 1.2,
			0.36
		);

/** A bit of light with the shape of its own speed. */
export const spark =
	(colors: readonly Ink[]): Mote['paint'] =>
	(brush, { x, y, vx, vy, size }, t) => {
		const color = shade(colors, t);
		const thick = size * (1 - t * 0.7);
		glow(brush, { x, y }, thick * 3.2, color, 0.45 * (1 - t));
		brush.beginPath();
		brush.moveTo(x, y);
		brush.lineTo(x - vx * 0.9, y - vy * 0.9);
		line(brush, thick, ink(color, 1 - t ** 3));
	};

/** A puff of a mass, which is not seen until the whole mass is painted. */
export const puff =
	(amount: number, thin = 0.72): Mote['paint'] =>
	(_brush, mote, t) =>
		field().add(mote, mote.size * (1 - thin * t), amount * (1 - t) ** 0.7);
/** One of smoke, spray or dust: it opens while it gets thinner. */
export const cloudlet =
	(amount: number): Mote['paint'] =>
	(_brush, mote, t) =>
		field().add(mote, mote.size * (0.6 + 0.9 * Math.sqrt(t)), amount * Math.min(1, t * 5) * (1 - t) ** 0.8);
/** It has a body with light on its top, and holes open in it until nothing is left. */
export const veiled =
	(dark: Ink, light: Ink, alpha: number) =>
	(time: number): Look =>
	(much, slopeX, slopeY, x, y) => {
		const thick = much * (0.08 + 1.7 * cloudy(x * 2 - time * 0.2, y * 2 + time * 0.7));
		const inside = step(0.2, 0.6, thick);
		if (!inside) return 0;
		const lit = within(0, 0.45 + 2.4 * (slopeY * 0.85 + slopeX * 0.35), 1);
		const part = (n: number) => dark[n] + (light[n] - dark[n]) * lit;
		return dye(part(0), part(1), part(2), 255 * alpha * inside);
	};

export const around = (speed: number, angle = between(0, TURN)) => ({
	vx: Math.cos(angle) * speed,
	vy: Math.sin(angle) * speed
});
export const near = ({ x, y }: Point, far: number): Point => ({
	x: x + between(-far, far),
	y: y + between(-far, far)
});
export const times = (count: number, each: (i: number) => void) => {
	for (let i = 0; i < count; i++) each(i);
};

/* Shots that fly */

export interface Flying {
	head: Point;
	/** Where it is going. */
	angle: number;
	speed: number;
	trail: Trail;
	time: number;
	size: number;
	/** 1 when it is whole: it grows as it leaves the wand, and where it hits its tail goes in after it. */
	whole: number;
	hit: boolean;
}
/** What is left behind. */
export interface Left {
	/** On the ground and behind the target. */
	back: Motes;
	/** Smoke, spray or dust. */
	veil: Motes;
	/** What the spell is made of. */
	mass: Motes;
	/** Over everything else. */
	loose: Motes;
}
export interface Element {
	/** How high it rises on its way, in parts of the way. */
	arc: number;
	/** What it casts on the ground as it passes: a light or a shade. */
	ground: readonly [Ink, number];
	veil(time: number): Look;
	/** The spell itself. It goes on being painted after it hits, until nothing is left. */
	paint(brush: Brush, shot: Flying, left: Left): void;
	/** What it leaves behind in each frame. */
	shed(shot: Flying, left: Left): void;
	burst(at: Point, shot: Flying, left: Left, floor: number): void;
}

/** With part of the speed of the shot, and some of its own. */
export const leave = ({ angle, speed }: Flying, part: number, loose: number) => ({
	vx: Math.cos(angle) * speed * part + between(-loose, loose),
	vy: Math.sin(angle) * speed * part + between(-loose, loose)
});

/** Goes from the wand to the target with its tail behind, and bursts there. */
export const shot =
	(element: Element) =>
	({ from, to, floors, lasts, size, miss, onHit }: Flight): Magic => {
		const start = from();
		const way = Math.hypot(to.x - start.x, to.y - start.y) || 1;
		const bend = between(-3.5, 3.5);
		const left: Left = { back: new Motes(), veil: new Motes(), mass: new Motes(), loose: new Motes() };
		const all = Object.values(left) as Motes[];
		const flying: Flying = {
			head: start,
			angle: Math.atan2(to.y - start.y, to.x - start.x),
			speed: way / lasts,
			trail: new Trail(),
			time: 0,
			size,
			whole: 0,
			hit: false
		};
		flying.trail.add(start);
		let inside = 0;
		let shed = 0;

		const go = (frames: number) => {
			flying.time += frames;
			for (const motes of all) motes.move(frames);
			if (flying.hit) {
				inside += frames;
				flying.whole = Math.max(0, 1 - inside / 4);
				return;
			}
			const t = flying.time / lasts;
			const far = miss ? t : Math.min(1, t);
			const before = flying.head;
			flying.head = {
				x: start.x + (to.x - start.x) * far,
				// Past the target it goes on straight, as it was going.
				y:
					start.y +
					(to.y - start.y) * far -
					element.arc * way * 4 * Math.min(1, far) * (1 - far) +
					bend * Math.sin(far * Math.PI * 1.7)
			};
			flying.angle = Math.atan2(flying.head.y - before.y, flying.head.x - before.x);
			flying.trail.add(flying.head);
			flying.whole = ease(Math.min(1, flying.time / 4));
			for (shed += frames; shed >= 1; shed--) element.shed(flying, left);
			if (!miss && t >= 1) {
				flying.hit = true;
				element.burst(flying.head, flying, left, floors[1]);
				onHit();
			}
		};
		return {
			move(frames) {
				for (let rest = frames; rest > 0; rest--) go(Math.min(1, rest));
				if (miss) return flying.time < lasts * 2.2;
				return !flying.hit || inside < 4 || all.some(motes => motes.any);
			},
			paint(front, back) {
				const far = within(0, flying.time / lasts, 1);
				const ground = { x: flying.head.x, y: floors[0] + (floors[1] - floors[0]) * far };
				glow(back, ground, 24 * size, element.ground[0], element.ground[1] * flying.whole, 0.34);
				left.back.paint(back);
				left.veil.paint(front);
				field().paint(front, element.veil(flying.time));
				element.paint(front, flying, left);
				left.loose.paint(front);
			}
		};
	};
