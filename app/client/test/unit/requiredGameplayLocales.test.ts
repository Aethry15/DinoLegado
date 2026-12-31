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

it.each([
	['Fosalava', ES],
	['Fosselave', FR],
	['Lavapit', EN],
	['Lavagrube', DE]
] as const)('keeps the volcano destination consistent with the map (%s)', (name, catalog) => {
	expect(catalog.place.name.fosslv).toBe(name);
	for (const value of [
		catalog.npc.shamanMou.dialog.begin,
		catalog.missions.shaman.shipmt.courier.text3,
		catalog.trainingCenter.title,
		catalog.trainingCenter.errors.wrongPlace,
		catalog.npc.venerable.intro.dialog.force,
		catalog.npc.venerable.hurt.dialog.force2,
		catalog.scenarios.nimba2.texts.dig_salt,
		catalog.missions.amazon.npc.fosseMerchant
	])
		expect(value).toContain(name);
	const aliases = JSON.stringify(catalog).match(/Fosalava|Fosselave|Lavapit|Lavagrube|WashGap|Lavaloch/gi);
	expect([...new Set(aliases)]).toEqual([name]);
});
