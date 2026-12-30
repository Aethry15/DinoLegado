import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = file => readFileSync(resolve(root, file), 'utf8').replaceAll('\r', '');
const repo = 'https://github.com/Aethry15/DinoLegado';
const credits = 'app/client/src/constants/helpers.ts';
const failures = [];
const files = execFileSync('git', ['ls-files', '-z', '--',
	'app/client/src', 'app/client/public', 'app/client/index.html', 'app/server/src',
	'packages/core/src', 'packages/bot/src', 'package.json', 'app/*/package.json',
	'packages/*/package.json', 'README.md', 'CODE_OF_CONDUCT.md', 'CONTRIBUTING.md', '.github/ISSUE_TEMPLATE'
], { cwd: root, maxBuffer: 16 * 1024 * 1024 }).toString().split('\0');

function stale(file, line) {
	if (/dinorpg\.fr\b|dinocore-labs\/dinorpg-remastered/i.test(line)) return true;
	if (!/\bremaster(?:ed)?\b/i.test(line)) return false;
	// Preserve upstream comments, authorship, and the acknowledgements displayed in the footer.
	if (/^\s*(?:\/\/|\/\*|\* |(?:Modified|Substantially refactored) by DinoRPG Remastered contributors)/.test(line)) return false;
	if (file === credits && line.startsWith('export const helpers = [')) return false;
	if (file === 'package.json' && line.includes('"author": "DinoRPG Remastered Contributors"')) return false;
	if (file.includes('/content/legal-notices/') && /(?:aportes de|contributions (?:from|de)|Beiträgen aus) DinoRPG Remastered/.test(line)) return false;
	return true;
}
for (const file of files) {
	if (!/\.(?:[cm]?[jt]sx?|vue|json|md|html|webmanifest|xml|txt|ya?ml|css|scss)$/i.test(file)) continue;
	if (/\/(?:LICENSE|NOTICE|CHANGELOG)(?:\.|$)|\/licenses\//i.test(file)) continue;
	let content = read(file);
	if (file === 'README.md') content = content.split('## Origin and Attribution')[0];
	content.split('\n').forEach((line, i) => {
		if (stale(file, line)) failures.push(file + ':' + (i + 1));
	});
}
assert.deepEqual(failures, [], 'Check outdated project references: ' + failures.join(', '));
assert.equal(JSON.parse(read('package.json')).repository.url, repo + '.git');
assert.ok(read('app/client/src/components/common/Footer.vue').includes(repo));
for (const name of ['DinoRPG Remastered', 'Eternaltwin DinoRPG contributors', 'DinoRPG WebGamesArchives Motion Twin']) {
	assert.ok(read(credits).includes(name), 'Missing credit: ' + name);
}
for (const lang of ['DE', 'ES', 'FR', 'EN']) {
	const locale = JSON.parse(read('app/client/src/i18n/locales/' + lang + '.json'));
	assert.match(locale.news.event.birthday.start.content, /DinoLegado/);
	const legal = read('app/client/src/content/legal-notices/' + lang + '.md');
	for (const token of ['DinoRPG Remastered', 'Eternaltwin', 'Motion Twin', 'AGPL', 'BY-NC-SA', repo]) assert.ok(legal.includes(token));
}
assert.ok(stale('robots.txt', 'Sitemap: https://dinorpg.fr/sitemap.xml'));
assert.ok(stale('ES.json', 'El equipo de DinoRPG Remastered'));
assert.ok(stale(credits, 'https://github.com/DinoCore-Labs/DinoRPG-Remastered'));
console.log('DinoLegado: identity, links and acknowledgements OK');
