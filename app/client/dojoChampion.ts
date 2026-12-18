import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

// Keep the renderer's own compressed texture format and lazy-loading boundary.
export function dojoChampion(): Plugin {
	let file: string;
	return {
		name: 'dinolegado:dojo-champion',
		enforce: 'pre',
		configResolved(config) {
			file = resolve(config.root, 'src/assets/background/dojo-champion.webp');
		},
		transform(code, id) {
			const path = id.split('?')[0].replaceAll('\\', '/');
			if (!path.endsWith('/dinorpg_animations/src/gfx/backgrounds.js')) return;
			this.addWatchFile(file);
			const { compressToBase64 } = createRequire(path)('lz-string');
			const encoded = compressToBase64(readFileSync(file).toString('base64'));
			const entry = /dojo_champion:\s*\{\s*png:\s*'[^']+'\s*\}/;
			if (!entry.test(code)) this.error('Revisar el formato del escenario dojo_champion');
			return { code: code.replace(entry, "dojo_champion: { webp: '" + encoded + "' }"), map: null };
		}
	};
}
