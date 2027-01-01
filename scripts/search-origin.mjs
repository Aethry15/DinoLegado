// Transform the separately managed web service offline. Never open SPA or API prefixes.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const guides = ['/primeros-pasos.html', '/guia-de-dinos.html', '/clanes.html'];
export const icon = '/brand/favicon-192.png';

export const publicIcons = [
	icon, '/brand/favicon-180.png', '/brand/favicon-48.png', '/brand/favicon-32.png',
	'/brand/favicon-16.png', '/favicon.ico', '/brand/favicon-180.png?v=A7FE142F'
];
const previous = "if (req.url === '/brand/favicon-192.png') res.removeHeader('X-Robots-Tag');";
const rule = "if (" + JSON.stringify(publicIcons) + ".includes(req.url)) res.removeHeader('X-Robots-Tag');";

export function updateOrigin(source) {
	if (source.includes(previous)) {
		assert.equal(source.split(previous).length, 2, 'Review icon rule before updating');
		return source.replace(previous, rule);
	}
	const files = "const searchFile = route === '/robots.txt' || route === '/sitemap.xml';";
	const canonical = `if (req.url === '/') {
			res.removeHeader('X-Robots-Tag');
			res.setHeader('Link', '<https://www.dinolegado.com/>; rel="canonical"');
		}`;
	for (const marker of [files, canonical]) assert.equal(source.split(marker).length, 2, 'Review origin before updating');
	return source.replace(files, `const publicGuide = ${JSON.stringify(guides)}.includes(route);
		const searchFile = publicGuide || route === '/robots.txt' || route === '/sitemap.xml';`)
		.replace(canonical, `if (req.url === route && (route === '/' || publicGuide)) {
			res.removeHeader('X-Robots-Tag');
			res.setHeader('Link', '<https://www.dinolegado.com' + route + '>; rel="canonical"');
		}
		${rule}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [, , input, output] = process.argv;
	writeFileSync(output, updateOrigin(readFileSync(input, 'utf8')), { flag: 'wx' });
}
