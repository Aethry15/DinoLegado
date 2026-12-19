import { gulomDialogs } from '@dinorpg/core/models/dialogs/data/gulom.dialog.js';
import { gulomMissions } from '@dinorpg/core/models/missions/data/gulom.missions.js';
import { describe, expect, it } from 'vitest';

import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

const TEXT_FIELDS = new Set([
	'nameKey',
	'beginKey',
	'endKey',
	'textKey',
	'descriptionKey',
	'displayNameKey',
	'beginText',
	'winText',
	'lostText'
]);

/** Recorre una definición y junta cada clave de texto que el cliente traduce. */
function collectKeys(value: unknown, keys: Set<string>) {
	if (Array.isArray(value)) {
		for (const item of value) collectKeys(item, keys);
		return;
	}
	if (!value || typeof value !== 'object') return;
	for (const [field, child] of Object.entries(value)) {
		if (TEXT_FIELDS.has(field) && typeof child === 'string') keys.add(child);
		else collectKeys(child, keys);
	}
}

function lookup(locale: unknown, key: string): unknown {
	return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], locale);
}

const keys = new Set<string>(['place.name.gosomb']);
collectKeys(gulomMissions, keys);
for (const dialog of gulomDialogs) {
	keys.add(dialog.name);
	for (const phase of Object.values(dialog.phases)) if (phase.text) keys.add(phase.text);
	for (const link of Object.values(dialog.links)) keys.add(link.text);
}

describe('textos de Gulom', () => {
	it('junta las claves de las 5 misiones y los 2 diálogos', () => {
		expect(keys.size).toBeGreaterThan(50);
	});

	it.each([
		['ES', ES],
		['EN', EN],
		['FR', FR],
		['DE', DE]
	])('%s tiene todos los textos de las misiones, los diálogos y la entrada al Mundo Sombra', (_lang, locale) => {
		const missing = [...keys].filter(key => typeof lookup(locale, key) !== 'string' || !lookup(locale, key));
		expect(missing).toEqual([]);
	});
});
