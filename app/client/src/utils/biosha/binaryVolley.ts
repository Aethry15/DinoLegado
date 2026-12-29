/**
 * «Ráfaga binaria», the attack only Biosha has: zeros and ones that fly to every Dinoz and bounce off it.
 * The animation package knows five projectiles and none of them is this one, so its acorn is thrown (it already
 * flies, bounces and vanishes) with other clothes. The package itself is not changed.
 */
export const BINARY_FX = 'binary';

/** «B» for Biosha, in ASCII. */
const BITS = [...'01000010'];
const GAP = 9;

interface Shape {
	x: number;
	y: number;
	alpha: number;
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

/** Takes the acorn out of the projectile and puts the row of digits in, waving as it flies. */
function dress(projectile: Projectile, { Container, Graphics }: Required<Drawing>) {
	const root = projectile._root;
	const digits = BITS.map((bit, index) => {
		const shape = digit(Graphics, bit);
		// The root is mirrored on one side of the scene: the tail stays behind, but a 1 is never read backwards.
		shape.x = index * GAP;
		shape.scale.set((1.5 - index * 0.09) * Math.sign(root.scale.x || 1), 1.5 - index * 0.09);
		shape.alpha = 1 - index * 0.08;
		return shape;
	});
	const row = new Container() as Shape;
	row.addChild(...digits);
	const acorn = root.children.at(-1);
	if (acorn) root.removeChild(acorn);
	root.addChild(row);

	const move = projectile.setCoefficient;
	projectile.setCoefficient = function (coef) {
		digits.forEach((shape, index) => (shape.y = 6 * Math.sin(coef * 14 - index * 0.8)));
		move.call(this, coef);
	};
}

/** Teaches one fight to draw the volley. A fight without it, or a stand-in of the tests, is left as it is. */
export function drawBinaryVolley(fight: object, { Container, Graphics }: Drawing): void {
	const history = (fight as { _history?: History })._history;
	const skill = history?.skill;
	if (!history || !skill || !Container || !Graphics) return;

	history.skill = function (action) {
		const state = skill.call(this, action);
		const getSkill = state?.getSkill;
		if (action.details?.fx !== BINARY_FX || !getSkill) return state;
		state.getSkill = function () {
			const volley = getSkill.call(this);
			const create = volley?.createProjectile;
			if (volley && create) {
				volley._fx = 'gland';
				volley.createProjectile = function (target) {
					const projectile = create.call(this, target);
					dress(projectile, { Container, Graphics });
					return projectile;
				};
			}
			return volley;
		};
		return state;
	};
}
