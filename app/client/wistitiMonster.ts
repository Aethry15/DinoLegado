import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Adds the Wistiti, a monster of the Isla de Jazz that the animation package does not have. Its drawings are
 * compressed here the way the package keeps its own, and both stay in the chunk that loads on demand.
 */
export function wistitiMonster(): Plugin {
	let folder: string;
	return {
		name: 'dinolegado:wistiti-monster',
		configResolved(config) {
			folder = resolve(config.root, 'src/fight/wistiti').replaceAll('\\', '/');
		},
		transform(code, id) {
			const path = id.split('?')[0].replaceAll('\\', '/');
			if (!path.endsWith('/dinorpg_animations/src/smonster.js')) return;
			if (!code.includes("import { monsters, error } from './smonster/monsters.js'")) {
				this.error('Revisar cómo carga el paquete sus monstruos antes de añadir el Wistiti');
			}
			const { compressToBase64 } = createRequire(path)('lz-string');
			const file = `${folder}/pieces.json`;
			this.addWatchFile(file);
			const drawings: Record<string, { svg: string; x: number; y: number }> = JSON.parse(readFileSync(file, 'utf8'));
			const pieces = Object.fromEntries(
				Object.entries(drawings).map(([name, { svg, x, y }]) => [
					name,
					{ svg: compressToBase64(svg), offset: { x, y } }
				])
			);
			return {
				code: `${code}
import { installWistiti } from ${JSON.stringify(`${folder}/wistiti.ts`)};
installWistiti(smonster, monsters, ${JSON.stringify(pieces)});
`,
				map: null
			};
		}
	};
}
