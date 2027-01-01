/** How every race carries the wand of the duel, over the real movements of the animation package. */
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import { DINOZ_HOLD, giveWand, type Hold, type Holder, type Shapes } from '../../src/utils/wandDuel/wandHold';

class Matrix {
	constructor(
		public a = 1,
		public b = 0,
		public c = 0,
		public d = 1,
		public tx = 0,
		public ty = 0
	) {}
	append({ a, b, c, d, tx, ty }: Matrix) {
		return new Matrix(
			this.a * a + this.c * b,
			this.b * a + this.d * b,
			this.a * c + this.c * d,
			this.b * c + this.d * d,
			this.a * tx + this.c * ty + this.tx,
			this.b * tx + this.d * ty + this.ty
		);
	}
	invert() {
		const { a, b, c, d, tx, ty } = this;
		const size = a * d - b * c;
		return new Matrix(d / size, -b / size, -c / size, a / size, (c * ty - d * tx) / size, (b * tx - a * ty) / size);
	}
}
class Container {
	parent?: Container;
	children: Container[] = [];
	rotation = 0;
	visible = true;
	transform = {
		localTransform: new Matrix(),
		setFromMatrix(matrix: Matrix) {
			this.localTransform = matrix;
		},
		updateLocalTransform() {}
	};
	addChildAt(child: Container, index: number) {
		if (child.parent) child.parent.children = child.parent.children.filter(one => one !== child);
		child.parent = this;
		this.children.splice(index, 0, child);
		return child;
	}
	addChild(child: Container) {
		return this.addChildAt(child, this.children.length);
	}
}
/** The edges of the mouths are drawn with it: here it is enough that they can be drawn. */
class Graphics extends Container {
	constructor() {
		super();
		const draw = () => this;
		const pens = [
			'beginFill',
			'drawRect',
			'drawPolygon',
			'beginHole',
			'endHole',
			'endFill',
			'lineStyle',
			'moveTo',
			'lineTo'
		];
		for (const name of pens) Object.assign(this, { [name]: draw });
	}
}
const shapes = { Container, Graphics, Matrix } as unknown as Shapes;

type Frame = Record<string, Partial<Matrix>>;
type Movement = { frames: Frame[] };
interface Drawing {
	parts: Record<string, unknown>;
	animations: Record<string, Movement | { anim: Movement }>;
}
const framesOf = (movement: Movement | { anim: Movement }) =>
	('anim' in movement ? movement.anim : movement).frames ?? [];
const matrixOf = ({ a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0 }: Partial<Matrix> = {}) =>
	new Matrix(a, b, c, d, tx, ty);

/** One of a race: some change completely when they grow up. */
class Dinoz {
	_body = { _scale: 1 };
	_animations: Drawing['animations'];
	private readonly parts: Record<string, Container>;
	constructor({ parts, animations }: Drawing) {
		this._animations = animations;
		this.parts = Object.fromEntries(Object.keys(parts).map(name => [name, new Container()]));
	}
	getPart(name: string) {
		return this.parts[name];
	}
	show(frame: Frame) {
		for (const [name, part] of Object.entries(this.parts)) {
			part.visible = name in frame;
			if (part.visible) part.transform.setFromMatrix(matrixOf(frame[name]));
		}
	}
}

const packageRoot = dirname(createRequire(import.meta.url).resolve('@eternaltwin/dinorpg_animations/package.json'));
const races: { name: string; drawing: Drawing; holds: Hold | readonly Hold[] }[] = [];
beforeAll(async () => {
	const { dinoz } = await import(/* @vite-ignore */ pathToFileURL(resolve(packageRoot, 'src/dino/dinoz.js')).href);
	(dinoz as { name: string; small: Drawing & { parts: Drawing[] } }[]).forEach(({ name, small }, race) => {
		const drawings: Drawing[] = small.animations ? [small] : small.parts;
		for (const drawing of drawings) races.push({ name, drawing, holds: DINOZ_HOLD[race] });
	});
}, 60_000);

/** Gives the wand to one of them and tells who has it in his hands now, and where it looks: 0 is up and under 0, to the front. */
const arm = ({ drawing, holds }: (typeof races)[number]) => {
	const dinoz = new Dinoz(drawing);
	const wand = new Container();
	const held = giveWand(dinoz as unknown as Holder, wand, holds, shapes)!;
	const wrist = (held.grip as unknown as Container).parent!;
	const place = wrist.parent!;
	const looks = () => {
		const { a, b, c, d } = place.parent!.transform.localTransform.append(place.transform.localTransform);
		const [x, y] = [Math.sin(wrist.rotation), -Math.cos(wrist.rotation)];
		const area = a * d - b * c;
		return { angle: Math.atan2(a * x + c * y, -(b * x + d * y)), mirrored: area < 0, width: Math.abs(area) };
	};
	return { dinoz, held, wrist, place, looks };
};

describe('the wand in the hands of the Dinoz', () => {
	it('can be carried by every race, and from every one of its drawings', () => {
		expect(new Set(races.map(({ name }) => name)).size).toBe(DINOZ_HOLD.length);
		for (const race of races) {
			const { dinoz, held, looks } = arm(race);
			for (const [name, movement] of Object.entries(race.drawing.animations)) {
				for (const frame of framesOf(movement)) {
					dinoz.show(frame);
					held.steady?.(1);
					expect(looks().angle, `${race.name} ${name}`).not.toBeNaN();
				}
			}
		}
	});

	it('never hangs from a hand that is still strong, nor looks back over it', () => {
		const withHands = races.filter(race => arm(race).held.steady);
		expect(withHands.length).toBeGreaterThan(5);
		for (const race of withHands) {
			const { dinoz, held, looks } = arm(race);
			dinoz.show(framesOf(race.drawing.animations.stand)[0]);
			held.steady?.(1);
			const { angle: still } = looks();
			expect(still, race.name).toBeLessThan(0);
			for (const [name, movement] of Object.entries(race.drawing.animations)) {
				for (const frame of framesOf(movement)) {
					dinoz.show(frame);
					held.steady?.(1);
					const { angle, mirrored, width } = looks();
					// For an instant, when an arm turns round, it is seen from its edge, and so is the wand.
					if (width < 0.1) continue;
					// The arms that are drawn the other way round swing the wand to the back.
					const swing = Math.abs(angle - (mirrored ? -still : still));
					expect(Math.min(swing, 2 * Math.PI - swing), `${race.name} ${name}`).toBeLessThan(0.75);
				}
			}
		}
	});

	it('falls with the arm of who is beaten', () => {
		const kabuki = races.find(({ name }) => name === 'kabuki')!;
		const { dinoz, held, wrist, looks } = arm(kabuki);
		const frames = framesOf(kabuki.drawing.animations.dead);
		dinoz.show(frames[20]);
		held.steady?.(0);
		expect(wrist.rotation).toBeCloseTo(0);
		// To the ground.
		expect(Math.abs(looks().angle)).toBeGreaterThan(Math.PI / 2);
	});

	it('goes up with the hands of the Gorilloz when they open, and comes back to the ground with them', () => {
		const gorilloz = races.find(({ name }) => name === 'gorilloz')!;
		const { dinoz, held, place } = arm(gorilloz);
		const { stand, release } = gorilloz.drawing.animations;
		const open = framesOf(release).findIndex(frame => 'r_o_hand' in frame);
		expect(open).toBeGreaterThanOrEqual(0);
		for (const [frame, part] of [
			[framesOf(stand)[0], 'r_hand'],
			[framesOf(release)[open], 'r_arm'],
			[framesOf(stand)[0], 'r_hand']
		] as const) {
			dinoz.show(frame);
			held.steady?.(1);
			expect(place.parent).toBe(dinoz.getPart(part));
			expect(dinoz.getPart(part).children).toContain(place);
		}
	});
});
