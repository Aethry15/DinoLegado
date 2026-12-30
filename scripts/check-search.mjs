// Run against the official origin or a local copy with the production headers.
import assert from 'node:assert/strict';

const home = 'https://www.dinolegado.com/';
const local = process.argv[2];
const headers = local ? { 'X-Forwarded-Proto': 'https', 'CF-Connecting-IP': '192.0.2.20', Host: 'www.dinolegado.com' } : {};
const get = (path, method = 'GET') => fetch(new URL(path, local || home), { headers, method, redirect: 'manual' });

for (const method of ['GET', 'HEAD']) {
	const page = await get('/', method);
	assert.equal(page.status, 200);
	assert.doesNotMatch(page.headers.get('x-robots-tag') || '', /noindex/i);
	assert.equal(page.headers.get('link'), '<' + home + '>; rel="canonical"');
	if (method === 'GET') {
		const html = await page.text();
		assert.match(html, /<title>DinoLegado – La aventura de DinoRPG continúa<\/title>/);
		assert.doesNotMatch(html, /dinorpg\.fr|noindex/i);
	}
}
const map = await get('/sitemap.xml');
assert.equal(map.status, 200);
assert.match(map.headers.get('content-type'), /application\/xml/);
assert.deepEqual((await map.text()).match(/<loc>.*?<\/loc>/g), ['<loc>' + home + '</loc>']);
const robots = await (await get('/robots.txt')).text();
assert.ok(robots.includes('Sitemap: ' + home + 'sitemap.xml'));
assert.ok(robots.includes('Disallow: /\nAllow: /$\n'));
assert.ok(robots.includes('Allow: /assets/'));
for (const route of ['/user', '/dinoz/1', '/market', '/admin', '/inventory', '/?private=1', '/api/version']) {
	const res = await get(route, 'HEAD');
	assert.match(res.headers.get('x-robots-tag') || '', /noindex/, route);
}
console.log('OK: public home, crawler files and excluded routes');

