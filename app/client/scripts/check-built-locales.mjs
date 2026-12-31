import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const client = resolve(import.meta.dirname, '..');
const assets = resolve(process.argv[2] ?? resolve(client, 'dist'), 'assets');
const files = readdirSync(assets);

// Validate the compiled candidate against the checked-in dictionaries, even when
// an older release directory was used to build it. Extra production keys are OK.
function verify(source, built, key) {
	if (typeof source === 'string') {
		if (typeof built !== 'string' || (source.trim() && !built.trim())) throw new Error('Missing translation: ' + key);
		return;
	}
	for (const [name, value] of Object.entries(source ?? {})) verify(value, built?.[name], key + '.' + name);
}

for (const locale of ['ES', 'EN', 'FR', 'DE']) {
	const source = JSON.parse(readFileSync(resolve(client, 'src/i18n/locales', locale + '.json'), 'utf8'));
	const catalogs = [];
	for (const file of files.filter(name => name.startsWith(locale + '-') && name.endsWith('.js'))) {
		// Markdown pages are also emitted as language chunks.
		const { default: data } = await import(pathToFileURL(resolve(assets, file)).href);
		if (data?.npc && data?.items) catalogs.push(data);
	}
	if (catalogs.length !== 1) throw new Error(locale + ': expected one compiled dictionary, found ' + catalogs.length);
	verify(source, catalogs[0], locale);
	console.log(locale + ': compiled translations verified');
}
