const movementKeys = new Map([
	['arrowup', 'north'],
	['z', 'north'],
	['w', 'north'],
	['arrowdown', 'south'],
	['s', 'south'],
	['arrowleft', 'west'],
	['q', 'west'],
	['a', 'west'],
	['arrowright', 'east'],
	['d', 'east']
] as const);

export type MtDungeonKeyDirection = ReturnType<typeof movementKeys.get>;

/**
 * Controls that keep their own use of the arrow keys (typing, choosing a value, reading a dialog).
 * Buttons and links are not in the list: after clicking an arrow button of the board the arrow
 * keys must still move the Dinoz instead of scrolling the page.
 */
const keepsArrowKeys = [
	'input',
	'textarea',
	'select',
	'[contenteditable]:not([contenteditable="false"])',
	'dialog',
	'[role="dialog"]',
	'[role="alertdialog"]',
	'[role="textbox"]',
	'[role="combobox"]',
	'[role="slider"]',
	'[role="listbox"]',
	'[role="menu"]'
].join(',');

/** Direction of a movement key, whatever the modifiers: used to know which keys are held. */
export function mtDungeonKeyDirection(key: string): MtDungeonKeyDirection {
	return movementKeys.get(key.toLowerCase() as Parameters<typeof movementKeys.get>[0]);
}

/**
 * Direction of a key press meant for the board, repeats of a held key included (the page cancels
 * them so they never scroll it). Undefined for other keys, modified or composing input, and keys
 * typed in a control that uses them itself.
 */
export function mtDungeonKeyboardDirection(event: KeyboardEvent): MtDungeonKeyDirection {
	if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
		return undefined;
	if (event.composedPath().some(target => target instanceof Element && target.closest(keepsArrowKeys)))
		return undefined;
	return mtDungeonKeyDirection(event.key);
}

export function preventMtButtonRepeat(event: KeyboardEvent): void {
	if (
		event.repeat &&
		(event.key === 'Enter' || event.key === ' ') &&
		event.target instanceof Element &&
		event.target.closest('button')
	)
		event.preventDefault();
}
