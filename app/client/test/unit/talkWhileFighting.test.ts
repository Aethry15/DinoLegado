import { describe, expect, it, vi } from 'vitest';

import { talkWhileFighting } from '../../src/fight/talkWhileFighting';

/** The same steps as the Talk of the animation: wait for the actors, write, wait for the reader, vanish. */
class Talk {
	_casting: unknown[] = ['boss', 'dinoz'];
	_bubble?: {
		x: number;
		y: number;
		_width: number;
		children: { x: number }[];
		_index: number;
		_message: string;
		setText: (text: string) => void;
	};
	toDelete = false;
	step = 0;
	constructor(
		public _scene: { settings: { autoSkip: number }; setClick: () => void },
		public endCall: (() => void) | undefined,
		public message: string,
		public _fighter: { height: number; getRootContainer: () => { x: number; y: number } }
	) {}
	init() {
		this._bubble = {
			x: 0,
			y: 40,
			_width: 150,
			children: [{ x: 0 }],
			_index: 0,
			_message: this.message,
			setText: vi.fn()
		};
		this._scene.setClick();
	}
	update(_timer: unknown) {
		if (!this._bubble) this.init();
		else if (this.step === 0) {
			this.step = 1;
			if (this._scene.settings.autoSkip < 0) this._scene.setClick();
		}
	}
	endTalk() {
		this.step = 2;
	}
}

function fightWith(position = { x: 290, y: 140 }) {
	const scene = { settings: { autoSkip: -1 }, setClick: vi.fn() };
	const fighter = { height: 110, getRootContainer: () => position };
	const states: Talk[] = [];
	const history = {
		states,
		talk(action = { message: 'Biosha' }): Talk | undefined {
			return new Talk(scene, () => this.nextAction(), action.message, fighter);
		},
		registerState: (state: Talk) => void states.push(state),
		nextAction: vi.fn()
	};
	return { fight: { _history: history }, history, scene, states, position };
}

describe('words said while the fight goes on', () => {
	it('goes to the next blow at once, holding nobody and asking for no click', () => {
		const { fight, history, scene, states } = fightWith();
		talkWhileFighting(fight);
		expect(history.talk()).toBeUndefined();
		expect(history.nextAction).toHaveBeenCalledExactlyOnceWith(true);
		expect(states).toHaveLength(1);
		expect(states[0]._casting).toEqual([]);
		for (let frame = 0; frame < 5; frame++) states[0].update({});
		expect(scene.setClick).not.toHaveBeenCalled();
		// The delay is only of this phrase: the settings of the player are not touched.
		expect(scene.settings.autoSkip).toBe(-1);
		states[0].endCall?.();
		expect(history.nextAction).toHaveBeenCalledOnce();
	});

	it('follows who talks, inside the scene and without covering the face', () => {
		const { fight, history, states, position } = fightWith();
		talkWhileFighting(fight);
		history.talk();
		states[0].update({});
		const bubble = states[0]._bubble!;
		expect(bubble.x + bubble._width / 2).toBeLessThan(position.x - 60);
		position.x = 90;
		for (let frame = 0; frame < 60; frame++) states[0].update({});
		expect(bubble.x - bubble._width / 2).toBeGreaterThan(position.x + 20);
		expect(bubble.x + bubble._width / 2).toBeLessThan(400);
		expect(bubble.y).toBeGreaterThanOrEqual(40);
		expect(bubble.children[0].x).toBeLessThan(0);
	});

	it('shows the full line at once and lets only speech wait for the previous bubble', () => {
		const { fight, history, states } = fightWith();
		talkWhileFighting(fight);
		for (const message of ['first', 'second', 'third']) history.talk({ message });
		expect(history.nextAction).toHaveBeenCalledTimes(3);
		for (const state of states) state.update({});
		expect(states[0]._scene.settings.autoSkip).toBeGreaterThanOrEqual(4);
		expect(states[0]._bubble!.setText).toHaveBeenCalledWith('first');
		expect(states[0]._bubble!._index).toBe(5);
		expect(states[1]._bubble).toBeUndefined();
		states[0].endTalk();
		states[1].update({});
		expect(states[1]._bubble).toBeUndefined();
		states[0].toDelete = true;
		states[1].update({});
		expect(states[1]._bubble!.setText).toHaveBeenCalledWith('second');
		states[2].update({});
		expect(states[2]._bubble).toBeUndefined();
		states[1].toDelete = true;
		states[2].update({});
		expect(states[2]._bubble!.setText).toHaveBeenCalledWith('third');
	});
	it.each(['es', 'fr', 'de', 'en'] as const)('recovers all Biosha keys in %s', async lang => {
		const { default: catalog } = await import('../../src/i18n/locales/' + lang.toUpperCase() + '.json');
		const { fight, history, states } = fightWith();
		talkWhileFighting(fight, lang);
		for (const [key, value] of Object.entries(catalog.biosha.taunts)) {
			history.talk({ message: 'biosha.taunts.' + key });
			expect(states.at(-1)?.message).toBe(value);
		}
		history.talk({ message: 'biosha.rageOpening' });
		expect(states.at(-1)?.message).toBe(catalog.biosha.rageOpening);
		history.talk({ message: 'biosha.taunts.unknown' });
		expect(states).toHaveLength(27);
		expect(history.nextAction).toHaveBeenCalledTimes(28);
	});
	it('leaves alone a fight it does not know', () => {
		expect(() => talkWhileFighting({})).not.toThrow();
		expect(() => talkWhileFighting({ _history: {} })).not.toThrow();
	});
});
