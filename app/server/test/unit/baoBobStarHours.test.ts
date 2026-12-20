import { expect, it } from 'vitest';

import { baoBobDialog as dialog } from '../../../../packages/core/src/models/dialogs/data/baoBob.dialog.js';
import type { DialogContext } from '../../src/Dialog/Controller/dialog.context.js';
import { checkDialogCondition } from '../../src/utils/conditions/checkDialogCondition.js';

it.each(Array.from({ length: 24 }, (_, h) => h))('offers the sixth star only during its quest step at %i UTC', hour => {
	for (const progression of [5, 6, 7, 9]) {
		const context = {
			now: new Date(Date.UTC(2026, 8, 22, hour, 30)),
			user: { role: 'USER', scenarios: new Map([['star', { progression }]]) }
		} as unknown as DialogContext;
		expect(checkDialogCondition(dialog.cond, context)).toBe(true);
		expect(dialog.phases.begin.next).toEqual(expect.arrayContaining(['askStar', 'question', 'nothing']));
		for (const link of [dialog.links.askStar, dialog.links.starOk, dialog.links.takeStar]) {
			expect(checkDialogCondition(link.cond, context)).toBe(progression === 6);
		}
	}
});
