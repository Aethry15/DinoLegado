import type { Point } from './magic/brush';
import type { Pane } from './magic/sheets';
import type { Holder } from './wandHold';

/** What is used of the fighters of the animation package, which does not declare them in its types. */
export interface Timer {
	tmod: number;
}
export interface Layers {
	addContainer(container: unknown, layer: number): void;
	removeContainer(container: unknown, layer: number): void;
	addSprite(sprite: unknown, layer: number): void;
}
export interface Animator extends Holder, Pane {
	_callbacks: Record<string, unknown>;
	filters: unknown[];
	loaded: boolean;
	hasAnimEnded: boolean;
	flip(side: boolean): void;
	playAnim(name: string): void;
}
export interface Fighter {
	_animator: Animator;
	_skin: Pane;
	_size: number;
	_side: boolean;
	_height: number;
	_life: number;
	_maxLife: number;
	/** What pushes it sideways. */
	_vx: number;
	_currentAnim: string;
	loaded: boolean;
	/** 1 when it looks to the right and -1 when it looks to the left. */
	intSide: number;
	dm: Layers;
	getRootContainer(): Pane;
	update(timer: Timer): void;
	hit(attacker: Fighter, damages: number, lifeFx: { fx: number }, color?: number, size?: number): void;
	damages(...details: unknown[]): void;
	dodge(attacker: Fighter): void;
	die(): void;
	backToDefault(): void;
	playAnim(name: string): void;
	haveStatus(status: number): boolean;
}

/** Calls back on every frame of a fighter until it answers false. */
const everyFrame = new WeakMap<Fighter, Set<(frames: number) => boolean | void>>();
export function onFrame(fighter: Fighter, callback: (frames: number) => boolean | void) {
	let callbacks = everyFrame.get(fighter);
	if (!callbacks) {
		const all = new Set<(frames: number) => boolean | void>();
		callbacks = all;
		everyFrame.set(fighter, all);
		const update = fighter.update;
		fighter.update = function (timer) {
			update.call(this, timer);
			for (const call of all) if (call(timer.tmod) === false) all.delete(call);
		};
	}
	callbacks.add(callback);
}

/** The fight does not start until everything a fighter has on is drawn. */
export function waitFor(fighter: Fighter, part: { loaded: boolean }) {
	const own = Object.getOwnPropertyDescriptor(fighter, 'loaded')?.get;
	const before = own ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(fighter), 'loaded')?.get;
	Object.defineProperty(fighter, 'loaded', {
		configurable: true,
		get: () => part.loaded && (before?.call(fighter) ?? true)
	});
}

/** Between its feet, in the scene. It goes with the fighter when it shakes and when it jumps. */
export const feetOf = (fighter: Fighter): Point => {
	const { x, y } = fighter.getRootContainer();
	return { x: x + fighter._animator.x, y };
};
/** The ground under it: the package sorts the fighters by it. */
export const groundOf = (fighter: Fighter) => fighter.getRootContainer().zIndex;
