/**
 * How each one carries the wand of the duel: in the hand, in the mouth, with the trunk or with the tail. The
 * animation package moves every part of a Dinoz on its own, so the wand goes inside one of them and follows it
 * everywhere: it swings with the arm, nods with the head and falls with its owner.
 *
 * The points are where they are when he stands still (first frame), in the units of the drawings.
 */
interface Grip {
	part: string;
	/** Where the handle is held. */
	x: number;
	y: number;
	/** How it leans, in radians: 0 is upright and under 0 to the front. */
	turn: number;
	size?: number;
	/** The part closes over the handle, like fingers. */
	behind?: boolean;
	/** Edge of what covers the handle when its part is a single drawing, like the lip over a stick. */
	lip?: readonly number[];
	/** The handle sinks under that edge instead of going behind what is over it. */
	sunk?: boolean;
	/** It is held by a hand, or by the trunk: it turns around the handle when its arm swings too far. */
	wrist?: boolean;
	/** The part that carries it while `open` is drawn: the hands that open are other drawings. */
	raised?: { part: string; open: string };
}
/** `own` is for the drawings of ours that already have a part that is the wand, with its own movement. */
export type Hold = Grip | { part: string; own: true };

/** By race, in the order of the first letter of the drawing of a Dinoz. */
export const DINOZ_HOLD: readonly (Grip | readonly Grip[])[] = [
	{ part: 'r_arm', x: -13.5, y: -9.5, turn: -1, size: 0.9, behind: true, wrist: true }, // moueffe
	{ part: 'head', x: -7.5, y: 4.6, turn: -1.2, size: 0.75, lip: [-9.3, 2.4, -8, 4.1, -5.6, 5, -3, 4.8] }, // pigmou
	{ part: 'body', x: -2.5, y: -1, turn: -1.2, size: 0.85, lip: [-4, -3.4, -2.6, -1.4, 0.4, -0.9, 3, -2, 5, -4.4] }, // winks
	{ part: 'r_hand', x: -10, y: 6, turn: -0.35, size: 0.8, behind: true, wrist: true }, // planaile
	{ part: 'mouth', x: -14, y: 3.4, turn: -1.2, size: 0.8, behind: true }, // castivore
	{ part: 'r_hand', x: -14, y: 0, turn: -0.15, behind: true, wrist: true }, // rocky
	{ part: 'r_hand', x: -6, y: 6, turn: -0.4, size: 0.75, behind: true, wrist: true }, // pteroz
	{
		part: 'body',
		x: -6,
		y: 2,
		turn: -0.5,
		size: 0.85,
		sunk: true,
		lip: [-9.8, 2.4, -8.6, 0.5, -6.8, 1.5, -5, 0, -3.4, 1.7]
	}, // nuagoz
	{ part: 'head', x: -7.5, y: 3.7, turn: -1.2, size: 0.7, lip: [-10.2, 1.2, -8.4, 3.2, -6, 3.9, -4, 3.6] }, // sirain
	{ part: 'head', x: -9.3, y: 1, turn: -0.95, size: 0.7, behind: true }, // hippoclamp
	{
		part: 'r_hand',
		x: -1,
		y: 4,
		turn: -0.6,
		size: 0.8,
		behind: true,
		wrist: true,
		raised: { part: 'r_arm', open: 'r_o_hand' }
	}, // gorilloz
	{ part: 'head', x: -3.5, y: 2.8, turn: -1.2, size: 0.7, lip: [-5.9, 0.4, -4.6, 2, -2, 2.9, -0.2, 2.9] }, // wanwan
	{ part: 'nose', x: -9, y: 7.4, turn: -1.2, size: 0.6, behind: true }, // santaz
	{
		part: 'head',
		x: -10.6,
		y: 9.4,
		turn: -1.25,
		size: 0.62,
		sunk: true,
		lip: [-14, 9.4, -12.4, 9.8, -10.8, 9.8, -10.1, 9.5, -9.7, 8.6]
	}, // feross
	{ part: 'l_foot', x: -7, y: 3, turn: -0.3, size: 0.65, behind: true, wrist: true }, // kabuki
	{ part: 'trunk_end', x: -13, y: 11, turn: -0.5, size: 0.65, behind: true, wrist: true }, // mahamuti
	[
		{ part: 'r_arm', x: -4.3, y: 0.6, turn: -1.3, size: 0.65, behind: true, wrist: true }, // soufflet
		{ part: 'head', x: -8, y: 8, turn: -1.2, size: 0.8 } // its larva
	],
	{ part: 'r_hand', x: 2, y: 19, turn: -0.35, size: 0.75, behind: true, wrist: true }, // toufufu
	{ part: 'tail_end', x: 0, y: 25, turn: -0.3, size: 0.65, behind: true }, // quetzu
	{ part: 'r_arm', x: 3.1, y: 18.1, turn: -1.1, size: 0.6, behind: true, wrist: true }, // smog
	{ part: 'tail', x: 9, y: 2, turn: 0.1, size: 0.75, behind: true } // triceragon
];

/** The ones of the duel that are not Dinoz, by the first word of their drawing. */
export const MONSTER_HOLD: Record<string, Hold> = {
	kmask: { part: 'r_arm', x: -9.4, y: 3.2, turn: -0.5, size: 0.7, behind: true },
	pistache: { part: 'wand', own: true }
};

interface Linear {
	a: number;
	b: number;
	c: number;
	d: number;
}
interface Transform {
	localTransform: Linear;
	setFromMatrix(matrix: unknown): void;
	updateLocalTransform(): void;
}
interface Node {
	children: Node[];
	transform: Transform;
	rotation: number;
	visible: boolean;
	mask: unknown;
	addChild(child: Node): Node;
	addChildAt(child: Node, index: number): Node;
}
interface Drawing extends Node {
	beginFill(color: number): Drawing;
	drawRect(x: number, y: number, width: number, height: number): Drawing;
	drawPolygon(points: number[]): Drawing;
	beginHole(): Drawing;
	endHole(): Drawing;
	endFill(): Drawing;
	lineStyle(style: { width: number; color: number; cap: string; join: string }): Drawing;
	moveTo(x: number, y: number): Drawing;
	lineTo(x: number, y: number): Drawing;
}
interface PartMatrix {
	a?: number;
	b?: number;
	c?: number;
	d?: number;
	tx?: number;
	ty?: number;
}
type Movement = { frames: Record<string, PartMatrix>[] };
/** What the animation package gives us of a fighter, of the ones that are not in its types. */
export interface Holder {
	getPart(name: string): Node | undefined;
	_animations: Record<string, Movement | { anim: Movement }>;
	_body: { _scale: number };
}
export interface Shapes {
	Container: new () => Node;
	Graphics: new () => Drawing;
	Matrix: new (
		a: number,
		b: number,
		c: number,
		d: number,
		tx: number,
		ty: number
	) => { invert(): { append(matrix: unknown): unknown } };
}

/** How far an arm leans the wand, in radians, before its hand makes up for the rest. */
const SWING = 0.5;
/**
 * What a hand turns for the wand to go on looking to the front, or to the back when its arm is drawn the other way
 * round, seen from the arm as it is when he stands still.
 */
const makeUpFor = (still: Linear, now: Linear, turn: number) => {
	const size = now.a * now.d - now.b * now.c;
	const way = size * (still.a * still.d - still.b * still.c) < 0 ? -1 : 1;
	const [x, y] = [way * Math.sin(turn), -Math.cos(turn)];
	const [along, down] = [(now.d * x - now.c * y) / size, (now.a * y - now.b * x) / size];
	const wanted = Math.atan2(still.a * along + still.c * down, -still.b * along - still.d * down) - turn;
	const bend = Math.atan2(Math.sin(wanted), Math.cos(wanted));
	return Math.sign(bend) * Math.max(0, Math.abs(bend) - SWING);
};

/** The thin line of the drawings of the Dinoz. */
const LINE = 0x7a3c2a;

/** More points between the ones given, so that the edge has no corners. */
const smooth = (points: readonly number[], steps = 6) => {
	const count = points.length / 2;
	const at = (i: number, axis: number) => points[Math.max(0, Math.min(count - 1, i)) * 2 + axis];
	const edge: number[] = [];
	for (let i = 0; i < count - 1; i++) {
		for (let step = 0; step < steps; step++) {
			const t = step / steps;
			for (const axis of [0, 1]) {
				const [before, from, to, after] = [-1, 0, 1, 2].map(next => at(i + next, axis));
				const bend = 2 * before - 5 * from + 4 * to - after;
				const twist = 3 * (from - to) + after - before;
				edge.push(from + (t * (to - before + t * (bend + t * twist))) / 2);
			}
		}
	}
	return [...edge, at(count - 1, 0), at(count - 1, 1)];
};

export interface Held {
	/** Turning it flicks the wand. */
	grip: Node;
	/** For every frame, when it is held by a hand: how much strength is left in it, from 0 to 1. */
	steady?(strength: number): void;
}

/** Puts a wand where the hold says. */
export const giveWand = (
	holder: Holder,
	wand: unknown,
	holds: Hold | readonly Hold[],
	shapes: Shapes
): Held | undefined => {
	const hold = [holds].flat().find(one => holder.getPart(one.part));
	if (!hold) return undefined;
	const scale = holder._body._scale;
	const stand = holder._animations.stand;
	const [pose] = ('anim' in stand ? stand.anim : stand).frames;
	/** A part of the body and how it is drawn when he stands still. */
	const partOf = (name: string) => {
		const still = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0, ...pose[name] };
		const { a, b, c, d, tx, ty } = still;
		const toPart = () => new shapes.Matrix(a, b, c, d, tx * scale, ty * scale).invert();
		return { node: holder.getPart(name)!, still, toPart };
	};
	const usual = partOf(hold.part);

	const place = new shapes.Container();
	const wrist = new shapes.Container();
	const grip = new shapes.Container();
	grip.addChild(wand as Node);
	wrist.addChild(grip);
	place.addChild(wrist);

	// The parts warn when something is added to them by hand: these are not drawings of theirs to wait for.
	const add = shapes.Container.prototype;
	if ('own' in hold) {
		const size = 1 / Math.hypot(usual.still.a, usual.still.b);
		place.transform.setFromMatrix(new shapes.Matrix(size, 0, 0, size, 0, 0));
		add.addChild.call(usual.node, place);
		return { grip };
	}
	const size = hold.size ?? 1;
	const [cos, sin] = [Math.cos(hold.turn) * size, Math.sin(hold.turn) * size];
	const hang = (from: ReturnType<typeof partOf>) => {
		place.transform.setFromMatrix(
			from.toPart().append(new shapes.Matrix(cos, sin, -sin, cos, hold.x * scale, hold.y * scale))
		);
		if (hold.behind) add.addChildAt.call(from.node, place, 0);
		else add.addChild.call(from.node, place);
	};
	hang(usual);
	if (hold.lip) {
		const lip = smooth(hold.lip).map(point => point * scale);
		const [first, last] = [lip[0], lip[lip.length - 2]];
		const away = (hold.sunk ? 30 : -30) * scale;
		const all = 90 * scale;
		const cover = new shapes.Graphics();
		cover
			.beginFill(0xffffff)
			.drawRect(-all, -all, 2 * all, 2 * all)
			.beginHole();
		// What sinks does not come out again further on.
		const end = hold.sunk ? all : last;
		cover
			.drawPolygon([...lip, end, lip[lip.length - 1], end, lip[lip.length - 1] + away, first, lip[1] + away])
			.endHole()
			.endFill();
		cover.transform.setFromMatrix(usual.toPart());
		add.addChild.call(usual.node, cover);
		place.mask = cover;
		// Only where it crosses the handle: the face keeps its own lines.
		const line = new shapes.Graphics();
		line.lineStyle({ width: 0.34 * scale, color: LINE, cap: 'round', join: 'round' });
		line.moveTo(lip[0], lip[1]);
		for (let i = 2; i < lip.length; i += 2) line.lineTo(lip[i], lip[i + 1]);
		line.transform.setFromMatrix(usual.toPart());
		add.addChild.call(usual.node, line);
	}
	if (!hold.wrist) return { grip };

	const raised = hold.raised && { ...partOf(hold.raised.part), open: holder.getPart(hold.raised.open) };
	let holding = usual;
	const steady = (strength: number) => {
		const now = raised?.open?.visible ? raised : usual;
		if (now !== holding) hang((holding = now));
		const { transform } = now.node;
		transform.updateLocalTransform();
		wrist.rotation = strength * makeUpFor(now.still, transform.localTransform, hold.turn);
	};
	return { grip, steady };
};
