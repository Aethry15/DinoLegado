import { afterEach, expect, it } from 'vitest';

import {
	mtDungeonKeyboardDirection,
	mtDungeonKeyDirection,
	preventMtButtonRepeat
} from '../../../src/components/dungeon/mtDungeonInput.js';

afterEach(() => document.body.replaceChildren());

function from(target: EventTarget, key: string, init: KeyboardEventInit = {}) {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init });
	let direction: ReturnType<typeof mtDungeonKeyboardDirection>;
	window.addEventListener(
		'keydown',
		e => {
			direction = mtDungeonKeyboardDirection(e);
		},
		{ once: true }
	);
	target.dispatchEvent(event);
	return direction;
}

it.each([
	['ArrowUp', 'north'],
	['W', 'north'],
	['z', 'north'],
	['s', 'south'],
	['a', 'west'],
	['q', 'west'],
	['ArrowLeft', 'west'],
	['d', 'east'],
	['ArrowRight', 'east'],
	['ArrowDown', 'south'],
	['Home', undefined]
])('maps %s to the historical movement', (key, expected) => {
	expect(from(document.body, key!)).toBe(expected);
});

const fixture =
	'<input><textarea></textarea><select></select><button><span></span></button><a href="#fixture"></a><div contenteditable></div><div role="slider"></div><div role="dialog"><span></span></div>';

it.each(['input', 'textarea', 'select', '[contenteditable]', '[role=slider]', '[role=dialog]'])(
	'leaves the movement keys to %s controls',
	selector => {
		document.body.innerHTML = fixture;
		const el = document.querySelector(selector)!;
		expect(from(el.firstElementChild ?? el, 'ArrowLeft')).toBeUndefined();
	}
);

it.each(['button', 'a'])('keeps moving after a click on a %s (it never scrolls the page)', selector => {
	document.body.innerHTML = fixture;
	const el = document.querySelector(selector)!;
	expect(from(el.firstElementChild ?? el, 'ArrowLeft')).toBe('west');
});

it('reports the repeats of a held key, so the page can cancel their scrolling', () => {
	expect(from(document.body, 'ArrowDown', { repeat: true })).toBe('south');
});

it.each([{ isComposing: true }, { ctrlKey: true }, { shiftKey: true }])(
	'ignores composing or modified movement',
	init => {
		expect(from(document.body, 'ArrowLeft', init)).toBeUndefined();
	}
);

it('names the direction of a released key whatever its case', () => {
	expect(mtDungeonKeyDirection('ArrowUp')).toBe('north');
	expect(mtDungeonKeyDirection('D')).toBe('east');
	expect(mtDungeonKeyDirection('Enter')).toBeUndefined();
});

it('cancels only repeated native button activation', () => {
	const button = document.createElement('button');
	button.addEventListener('keydown', preventMtButtonRepeat);
	for (const key of ['Enter', ' ']) {
		expect(button.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, repeat: true }))).toBe(false);
		expect(button.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))).toBe(true);
	}
});
