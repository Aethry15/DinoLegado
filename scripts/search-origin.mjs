// Transform the separately managed web service offline. Never open SPA or API prefixes.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const guides = ['/primeros-pasos.html', '/guia-de-dinos.html', '/clanes.html'];
export const icon = '/brand/favicon-192.png';

export function updateOrigin(source) {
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
		if (req.url === '${icon}') res.removeHeader('X-Robots-Tag');`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [, , input, output] = process.argv;
	writeFileSync(output, updateOrigin(readFileSync(input, 'utf8')), { flag: 'wx' });
}
