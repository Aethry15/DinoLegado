/**
 * What only Biosha throws: «Ráfaga binaria», zeros and ones, and in his final phase «Plaga de virus», small
 * robot spiders like him. They go to every Dinoz and bounce off it.
 * The animation package knows five projectiles and none of them is one of these, so its acorn is thrown (it already
 * flies, bounces and vanishes) with other clothes. The package itself is not changed.
 */
export const BINARY_FX = 'binary';
export const VIRUS_FX = 'virus';

/** «B» for Biosha, in ASCII. */
const BITS = [...'01000010'];
const GAP = 9;

interface Shape {
	x: number;
	y: number;
	alpha: number;
	rotation: number;
	scale: { x: number; set(x: number, y?: number): void };
	children: Shape[];
	addChild(...children: Shape[]): unknown;
	removeChild(...children: Shape[]): unknown;
}
interface Pen extends Shape {
	lineStyle(style: { width: number; color: number; cap: string; join: string }): Pen;
	drawEllipse(x: number, y: number, width: number, height: number): Pen;
	moveTo(x: number, y: number): Pen;
	lineTo(x: number, y: number): Pen;
}
export interface Drawing {
	Container?: new () => unknown;
	Graphics?: new () => unknown;
}

interface Projectile {
	_root: Shape;
	setCoefficient(coef: number): void;
}
interface Volley {
	_fx?: string;
	createProjectile?(target: unknown): Projectile;
}
interface SkillState {
	getSkill?(): Volley | undefined;
}
interface SkillAction {
	details?: { fx?: string };
}
interface History {
	skill?(action: SkillAction): SkillState;
}

function digit(Graphics: new () => unknown, bit: string): Pen {
	const pen = new Graphics() as Pen;
	// A dark edge first, so that the green is read over the grass and over the sand.
	for (const [width, color] of [
		[5.5, 0x04250f],
		[2.2, 0x8dffa6]
	]) {
		pen.lineStyle({ width, color, cap: 'round', join: 'round' });
		if (bit === '0') pen.drawEllipse(0, 0, 3.4, 5.6);
		else pen.moveTo(-2.6, -3.2).lineTo(0.6, -5.6).lineTo(0.6, 5.6);
	}
	return pen;
}

/** What is thrown, and how it moves on the way: `coef` goes from 0 to 1. */
interface Load {
	shapes: Shape[];
	move(coef: number): void;
}

/** The row of digits, waving as it flies. */
function binary({ Graphics }: Required<Drawing>, side: number): Load {
	const digits = BITS.map((bit, index) => {
		const shape = digit(Graphics, bit);
		// The root is mirrored on one side of the scene: the tail stays behind, but a 1 is never read backwards.
		shape.x = index * GAP;
		shape.scale.set((1.5 - index * 0.09) * side, 1.5 - index * 0.09);
		shape.alpha = 1 - index * 0.08;
		return shape;
	});
	return {
		shapes: digits,
		move: coef => digits.forEach((shape, index) => (shape.y = 6 * Math.sin(coef * 14 - index * 0.8)))
	};
}

/** Where each spider goes behind the first one, and its size. */
const SWARM = [
	[0, 0, 1.25],
	[24, -13, 0.95],
	[30, 12, 1.05]
] as const;
/** Knee and foot of the legs of one side, from the front one to the back one. */
const SPIDER_LEGS = [
	[-8, -8, -14, 6],
	[-2, -10, -5, 8],
	[5, -9, 11, 7]
] as const;

/** A few small spiders of black steel with a red eye, running and jumping one after another. */
function virus({ Container, Graphics }: Required<Drawing>): Load {
	const legs: { leg: Pen; phase: number }[] = [];
	const spiders = SWARM.map(([x, y, size]) => {
		const spider = new Container() as Shape;
		SPIDER_LEGS.forEach(([kneeX, kneeY, footX, footY], index) => {
			const leg = new Graphics() as Pen;
			for (const [width, color] of [
				[4.6, 0x110d12],
				[2, 0x86797b]
			])
				leg
					.lineStyle({ width, color, cap: 'round', join: 'round' })
					.moveTo(0, 0)
					.lineTo(kneeX, kneeY)
					.lineTo(footX, footY);
			legs.push({ leg, phase: index * 2.1 });
			spider.addChild(leg);
		});
		const body = new Graphics() as Pen;
		// The same shape from the edge to the light: only lines are drawn, as with the digits.
		for (const [width, color, left, top] of [
			[14, 0x110d12, 0, 0],
			[10.5, 0x544b51, 0, 0],
			[4, 0x86797b, 0.5, -2.6]
		])
			body
				.lineStyle({ width, color, cap: 'round', join: 'round' })
				.moveTo(left - 2, top)
				.lineTo(left + 5, top);
		for (const [width, color] of [
			[6, 0x7d0a05],
			[3.8, 0xf0230f],
			[1.6, 0xfff0d0]
		])
			body.lineStyle({ width, color, cap: 'round', join: 'round' }).moveTo(-4, 0.5).lineTo(-3.9, 0.5);
		spider.addChild(body);
		// Its eye goes in front: the root is mirrored on one side of the scene, and the spider with it.
		spider.x = x;
		spider.y = y;
		spider.scale.set(size, size);
		return spider;
	});
	return {
		shapes: spiders,
		move(coef) {
			spiders.forEach((spider, index) => {
				spider.y = SWARM[index][1] - 16 * Math.abs(Math.sin(coef * 7 + index * 0.9));
			});
			for (const { leg, phase } of legs) leg.rotation = 0.38 * Math.sin(coef * 40 + phase);
		}
	};
}

const LOADS: Record<string, (drawing: Required<Drawing>, side: number) => Load> = {
	[BINARY_FX]: binary,
	[VIRUS_FX]: virus
};

/** Takes the acorn out of the projectile and puts the load in. */
function dress(projectile: Projectile, drawing: Required<Drawing>, fx: string) {
	const root = projectile._root;
	const load = LOADS[fx](drawing, Math.sign(root.scale.x || 1));
	const row = new drawing.Container() as Shape;
	row.addChild(...load.shapes);
	const acorn = root.children.at(-1);
	if (acorn) root.removeChild(acorn);
	root.addChild(row);

	const move = projectile.setCoefficient;
	projectile.setCoefficient = function (coef) {
		load.move(coef);
		move.call(this, coef);
	};
}

/** Teaches one fight to draw what Biosha throws. A fight without it, or a stand-in of the tests, is left as it is. */
export function drawBinaryVolley(fight: object, { Container, Graphics }: Drawing): void {
	const history = (fight as { _history?: History })._history;
	const skill = history?.skill;
	if (!history || !skill || !Container || !Graphics) return;

	history.skill = function (action) {
		const state = skill.call(this, action);
		const getSkill = state?.getSkill;
		const fx = action.details?.fx ?? '';
		if (!Object.hasOwn(LOADS, fx) || !getSkill) return state;
		state.getSkill = function () {
			const volley = getSkill.call(this);
			const create = volley?.createProjectile;
			if (volley && create) {
				volley._fx = 'gland';
				volley.createProjectile = function (target) {
					const projectile = create.call(this, target);
					dress(projectile, { Container, Graphics }, fx);
					return projectile;
				};
			}
			return volley;
		};
		return state;
	};
}
