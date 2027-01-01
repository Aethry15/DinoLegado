declare const __BIOSHA_LINES__: Record<'es' | 'en' | 'de' | 'fr', Record<string, string>>;
// The animation uses a wall-clock timeout, independent of battle speed.
const READING_SECONDS = 4.2;
const SCENE_WIDTH = 400;

interface Point {
	x: number;
	y: number;
}
interface Bubble extends Point {
	_width: number;
	children: Point[];
	_message: string;
	_index: number;
	setText(message: string): void;
}
interface TalkState {
	_scene: object;
	_casting: unknown[];
	_fighter?: { height: number; getRootContainer(): Point };
	_bubble?: Bubble;
	endCall?: () => void;
	toDelete: boolean;
	init(): void;
	update(timer: unknown): void;
	endTalk(): void;
}
interface History {
	talk?(action: unknown): TalkState;
	registerState(state: TalkState): void;
	nextAction(ignorePause: boolean): void;
}

/** Beside the face of who talks, on the side with room, so that it covers neither the face nor the edge. */
function besideFace({ _fighter, _bubble }: TalkState, highest: number): Point {
	const { x, y } = _fighter!.getRootContainer();
	const half = _bubble!._width / 2 + 8;
	const left = x - 62 - half;
	return {
		x: left >= half ? left : Math.min(x + 20 + half, SCENE_WIDTH - half),
		y: Math.max(highest, y - _fighter!.height * 0.7)
	};
}

/**
 * In the animation, whoever talks stops the fight: everybody stands still until the player clicks. Here the
 * phrase goes on its own: it follows the fighter and vanishes, while the blows keep falling. A fight without the
 * parts this needs is left as it was.
 */
export function talkWhileFighting(fight: object, lang: keyof typeof __BIOSHA_LINES__ = 'es'): void {
	const history = (fight as { _history?: History })._history;
	const talk = history?.talk;
	if (!history || !talk) return;
	let last: TalkState | undefined;

	history.talk = function (action) {
		if (
			action &&
			typeof action === 'object' &&
			'message' in action &&
			typeof action.message === 'string' &&
			action.message.startsWith('biosha.')
		) {
			const message = __BIOSHA_LINES__[lang][action.message];
			if (!message) {
				this.nextAction(true);
				return undefined as unknown as TalkState;
			}
			action = { ...action, message };
		}
		const state = talk.call(this, action);
		if (!state.toDelete) {
			const previous = last;
			last = state;
			// Nobody is held, the click of the scene is not taken and no step waits for the end of the phrase.
			state._casting = [];
			state.endCall = undefined;
			const scene = state._scene as { settings: object };
			state._scene = Object.create(scene, {
				settings: { value: Object.create(scene.settings, { autoSkip: { value: READING_SECONDS } }) },
				setClick: { value: () => undefined },
				removeClick: { value: () => undefined }
			}) as object;

			const { init, update } = state;
			let highest = 0;
			state.init = function () {
				init.call(this);
				const bubble = this._bubble;
				if (!bubble) return;
				highest = bubble.y;
				Object.assign(bubble, besideFace(this, highest));
				bubble._index = bubble._message.length;
				bubble.setText(bubble._message);
			};
			state.update = function (timer) {
				// Wait only inside the speech state. The history already advanced to the next attack.
				if (previous && !previous.toDelete) return;
				update.call(this, timer);
				const bubble = this._bubble;
				if (!bubble || this.toDelete) return;
				const { x, y } = besideFace(this, highest);
				bubble.x += (x - bubble.x) * 0.25;
				bubble.y += (y - bubble.y) * 0.25;
				// The point of the bubble, on the side of who talks.
				const point = bubble.children.at(-1);
				const side = Math.sign(this._fighter!.getRootContainer().x - bubble.x) || 1;
				if (point) point.x = side * (bubble._width / 2 - 8);
			};
			this.registerState(state);
		}
		this.nextAction(true);
		return undefined as unknown as TalkState;
	};
}
