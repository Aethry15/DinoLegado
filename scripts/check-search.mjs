import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guides, icon, publicIcons } from './search-origin.mjs';

const home = 'https://www.dinolegado.com/';
const local = process.argv[2];
const source = local === '--source';
const headers = local ? { 'X-Forwarded-Proto': 'https', 'CF-Connecting-IP': '192.0.2.20', Host: 'www.dinolegado.com' } : {};
const get = (path, method = 'GET') => fetch(new URL(path, local || home), { headers, method, redirect: 'manual' });
const pages = ['/', ...guides];
async function load(path) {
	if (source) {
		const file = path === '/' ? 'index.html' : 'public' + path;
		return readFileSync(new URL('../app/client/' + file, import.meta.url));
	}
	const response = await get(path);
	assert.equal(response.status, 200, path);
	if (pages.includes(path) || publicIcons.includes(path)) {
		assert.doesNotMatch(response.headers.get('x-robots-tag') || '', /noindex|nofollow/i, path);
		if (pages.includes(path)) assert.equal(response.headers.get('link'), '<' + new URL(path, home) + '>; rel="canonical"');
	}
	if (path === icon) assert.match(response.headers.get('content-type'), /image\/png/);
	if (path === '/sitemap.xml') assert.match(response.headers.get('content-type'), /application\/xml/);
	return Buffer.from(await response.arrayBuffer());
}

const titles = new Set();
for (const path of pages) {
	const html = (await load(path)).toString();
	assert.doesNotMatch(html, /dinorpg\.fr|noindex/i);
	assert.ok(html.includes('href="' + icon + '"'));
	assert.match(html, /<h1>.+<\/h1>/);
	titles.add(html.match(/<title>(.+)<\/title>/)[1]);
	for (const other of pages.filter(p => p !== path)) assert.ok(html.includes('href="' + other + '"'), other);
	if (path === '/') {
		assert.match(html, /<title>[^<]*DinoRPG[^<]*<\/title>/);
		assert.match(html, /<h1>[^<]*DinoRPG en español[^<]*<\/h1>/);
		assert.match(html, /name="description"\s+content="[^"]*DinoRPG en español/);
	} else if (path === '/primeros-pasos.html') {
		assert.match(html, /<title>Cómo jugar a DinoRPG en español con DinoLegado<\/title>/);
	}
	if (path !== '/') {
		assert.ok(html.includes('href="' + new URL(path, home) + '"'));
		assert.doesNotMatch(html, /<script|<form|\/api\//i);
	}
}
assert.equal(titles.size, pages.length);
for (const path of publicIcons) {
	const file = path.split('?')[0];
	const data = await load(source ? file : path);
	if (file.endsWith('.ico')) {
		assert.equal(data.readUInt32LE(0), 65536);
	} else {
		assert.equal(data.toString('ascii', 1, 4), 'PNG');
		const size = Number(file.match(/favicon-([0-9]+)/)[1]);
		for (const offset of [16, 20]) assert.equal(data.readUInt32BE(offset), size);
	}
	if (!source) {
		const response = await get(path, 'HEAD');
		assert.equal(response.status, 200, path);
		assert.doesNotMatch(response.headers.get('x-robots-tag') || '', /noindex|nofollow/i, path);
		assert.match(response.headers.get('content-type'), /^image[/](png|x-icon|vnd.microsoft.icon)/, path);
	}
}
const map = (await load('/sitemap.xml')).toString();
assert.deepEqual(map.match(/<loc>.*?<\/loc>/g), pages.map(p => '<loc>' + new URL(p, home) + '</loc>'));
const robots = (await load('/robots.txt')).toString().replaceAll('\r', '').trim();
assert.deepEqual(robots.split('\n'), ['User-agent: *', 'Disallow: /',
	...[...pages, '/robots.txt', '/sitemap.xml'].map(p => 'Allow: ' + p + '$'),
	...['assets/', 'brand/', 'img/', 'ruffle/', 'drpg.png', 'favicon.ico', 'manifest.json'].map(p => 'Allow: /' + p),
	'', 'Sitemap: ' + home + 'sitemap.xml']);
if (!source) {
	for (const route of ['/brand/favicon-180.png?private=1', '/brand/guias.css', '/user', '/dinoz/1', '/market', '/admin', '/inventory', '/forum', '/?private=1',
		'/api/version', '/clanes.html?x=1', '/clanes.html/privado', '/login', '/ranking/player/1']) {
		const res = await get(route, 'HEAD');
		assert.match(res.headers.get('x-robots-tag') || '', /noindex/i, route);
	}
}
console.log('OK: guides, home, sitemap, icon and privacy rules');
