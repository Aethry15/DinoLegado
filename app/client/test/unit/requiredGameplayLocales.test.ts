import { describe, expect, it } from 'vitest';

import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

// Keep this list independent of the dictionaries: all four previously lost the same keys.
const required = [
	'npc.clinic.dialog.services.surgeryRecovery',
	'missions.rewardDisplay.treasureTicket',
	'scenarios.fmedal.name',
	...['start', 'sections', 'allSections', 'pages', 'home', 'news'].map(key => 'pocketGuide.' + key),
	...['name', 'description'].flatMap(field => [...'abcdefg'].map(letter => 'items.' + field + '.fragment_' + letter))
];

describe.each(Object.entries({ ES, EN, FR, DE }))('Gameplay translations in %s', (locale, catalog) => {
	it.each(required)('provides %s', path => {
		const text = path.split('.').reduce<unknown>((node, key) => {
			if (!node || typeof node !== 'object') return undefined;
			return (node as Record<string, unknown>)[key];
		}, catalog);
		expect(text, locale + ': ' + path).toMatch(/\S/);
		expect(text).not.toBe(path);
	});

	it('keeps the recovery duration and plural placeholders', () => {
		expect(catalog.npc.clinic.dialog.services.surgeryRecovery).toMatch(/\b30\b/);
		expect(catalog.missions.rewardDisplay.treasureTicket).toMatch(/\{value\}[^|]+\|[^|]*\{value\}/);
		expect(catalog.pocketGuide.pages).toMatch(/\{n\}[^|]+\|[^|]*\{n\}/);
	});
});
