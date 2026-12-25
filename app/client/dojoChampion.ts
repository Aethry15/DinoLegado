import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const jazzPlaces = ['jmarai', 'jmarch', 'jfount', 'jjungl', 'jcaver', 'jburde', 'jsabio', 'jacade'];

// Keep the renderer's own compressed texture format and lazy-loading boundary.
export function dojoChampion(): Plugin {
	let assets: string;
	return {
		name: 'dinolegado:dojo-champion',
		enforce: 'pre',
		configResolved(config) {
			assets = resolve(config.root, 'src/assets');
		},
		transform(code, id) {
			const path = id.split('?')[0].replaceAll('\\', '/');
			// Pixi's Canvas fallback can retain a tint after discarding the cached sprite.
			// Rebuild it on first use instead of aborting the entire frame.
			if (/\/@pixi\/canvas-sprite\/lib\/CanvasSpriteRenderer\.m?js$/.test(path)) {
				const lookup = 'sprite._tintedCanvas.tintId';
				if (!code.includes(lookup)) return;
				return { code: code.replace(lookup, 'sprite._tintedCanvas?.tintId'), map: null };
			}
			if (!path.endsWith('/dinorpg_animations/src/gfx/backgrounds.js')) return;
			const { compressToBase64 } = createRequire(path)('lz-string');
			const texture = (asset: string) => {
				const file = resolve(assets, asset);
				this.addWatchFile(file);
				return { webp: compressToBase64(readFileSync(file).toString('base64')) };
			};
			const entry = /dojo_champion:\s*\{\s*png:\s*'[^']+'\s*\}/;
			if (!entry.test(code)) this.error('Revisar el formato del escenario dojo_champion');
			// The original 420 × 320 place images include the renderer's 10 px margins.
			const backgrounds = {
				dojo_champion: texture('background/dojo-champion.webp'),
				tourbt: texture('place/tourbt.webp'),
				gorges: texture('place/gorges.webp'),
				// The Isla de Jazz: one painted scene per place, keyed by the name of the place.
				...Object.fromEntries(jazzPlaces.map(name => [name, texture(`background/jazz/${name}.webp`)]))
			};
			const entries = Object.entries(backgrounds).map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
			return { code: code.replace(entry, () => entries.join(',\n')), map: null };
		}
	};
}
