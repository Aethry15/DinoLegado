import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { joujouDialogs } from '../../../src/models/dialogs/data/joujou.dialog.js';

it.each(['ES', 'FR', 'EN', 'DE'])('renders every speaker, phase and choice in %s without blank actions', lang => {
	const url = new URL('../../../../../app/client/src/i18n/locales/' + lang + '.json', import.meta.url);
	const locale = JSON.parse(readFileSync(url, 'utf8'));
	const keys = new Set(['scenarios.joujou.name', 'scenarios.joujou.texts.robot']);
	for (const dialog of joujouDialogs) {
		keys.add(dialog.name);
		for (const phase of Object.values(dialog.phases)) {
			keys.add(phase.text);
			if (phase.name) keys.add(phase.name);
		}
		for (const link of Object.values(dialog.links)) keys.add(link.text);
	}
	for (const key of keys) {
		const value = key.split('.').reduce((parent, part) => parent?.[part], locale);
		expect(value, key).toMatch(/\S/);
		expect(value, key).not.toContain('@/img/');
	}
});
