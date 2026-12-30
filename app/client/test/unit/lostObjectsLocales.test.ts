import { describe, expect, it } from 'vitest';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

function paths(value: unknown, prefix = ''): Map<string, string> {
	if (typeof value === 'string') return new Map([[prefix, value]]);
	const result = new Map<string, string>();
	for (const [k, child] of Object.entries(value ?? {})) {
		for (const [path, text] of paths(child, prefix ? prefix + '.' + k : k)) result.set(path, text);
	}
	return result;
}

describe('Lost objects', () => {
	const source = paths(FR.npc.joujou);
	it.each(Object.entries({ DE, ES, EN, FR }))('covers every scene and answer in %s', (lang, catalog) => {
		const local = paths(catalog.npc.joujou);
		expect([...local.keys()].sort()).toEqual([...source.keys()].sort());
		for (const [path, text] of local) {
			expect(text.trim(), path).not.toBe('');
			if (lang !== 'FR' && !path.startsWith('names.') && text.length > 14 && /[a-z]{3} [a-z]{3}/i.test(text)) {
				expect(text, path).not.toBe(source.get(path));
			}
		}
		expect(local.get('s21.dialog.diplome_8')).toMatch(/\b20\b/);
		expect(local.get('s21.choice.diplome_18')?.match(/\d+/g)).toEqual(['2', '2', '9']);
	});
});
