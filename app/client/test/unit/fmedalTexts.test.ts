import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { itemNameList } from '@dinorpg/core/models/items/itemNameList.js';
import { describe, expect, it } from 'vitest';

import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

const fragments = [
	Item.FRAGMENT_A,
	Item.FRAGMENT_B,
	Item.FRAGMENT_C,
	Item.FRAGMENT_D,
	Item.FRAGMENT_E,
	Item.FRAGMENT_F,
	Item.FRAGMENT_G
].map(item => itemList[item].name);

describe('Textos de los fragmentos del medallón', () => {
	it.each(Object.entries({ DE, EN, ES, FR }))('%s: los 7 tienen nombre y su propia descripción', (_, locale) => {
		const names: Record<string, string> = locale.items.name;
		const descriptions: Record<string, string> = locale.items.description;
		for (const fragment of fragments) expect(names[fragment], fragment).toBeTruthy();
		expect(new Set(fragments.map(fragment => descriptions[fragment]).filter(Boolean)).size).toBe(7);
	});

	it('la tabla de nombres del inventario conoce los 7 fragmentos', () => {
		for (const fragment of Object.values(itemList).filter(item => fragments.includes(item.name)))
			expect(itemNameList[fragment.itemId]).toBe(fragment.name);
	});
});
