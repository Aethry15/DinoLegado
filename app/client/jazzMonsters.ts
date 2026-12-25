import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import type { Plugin } from 'vite';

type Drawing = { svg: string; x: number; y: number; w?: number; h?: number };

/**
 * Adds the monsters of the Isla de Jazz that the animation package does not have: the Wistiti, the Cocodrino,
 * the mosquito of the swamp and the Pacífica.
 * Their drawings are compressed here the way the package keeps its own, and everything stays in the chunk that
 * loads on demand.
 */
export function jazzMonsters(): Plugin {
	let folder: string;
	return {
		name: 'dinolegado:jazz-monsters',
		configResolved(config) {
			folder = resolve(config.root, 'src/fight').replaceAll('\\', '/');
		},
		transform(code, id) {
			const path = id.split('?')[0].replaceAll('\\', '/');
			if (path.endsWith('/dinorpg_animations/src/fight/Fighter.js')) {
				if (!code.includes('export class Fighter ')) {
					this.error('Revisar cómo mueve el paquete a los luchadores: la Pacífica no debe saltar');
				}
				return {
					code: `${code}
import { keepPacificaOnTheGround } from ${JSON.stringify(`${folder}/pacifica/pacifica.ts`)};
keepPacificaOnTheGround(Fighter);
`,
					map: null
				};
			}
			if (!path.endsWith('/dinorpg_animations/src/smonster.js')) return;
			if (!code.includes("import { monsters, error } from './smonster/monsters.js'")) {
				this.error('Revisar cómo carga el paquete sus monstruos antes de añadir los de la Isla de Jazz');
			}
			const { compressToBase64 } = createRequire(path)('lz-string');
			const read = (monster: string) => {
				const file = `${folder}/${monster}/pieces.json`;
				this.addWatchFile(file);
				const drawings = Object.entries<Drawing>(JSON.parse(readFileSync(file, 'utf8')));
				const pieces = Object.fromEntries(
					drawings.map(([name, { svg, x, y }]) => [name, { svg: compressToBase64(svg), offset: { x, y } }])
				);
				return { drawings, pieces: JSON.stringify(pieces) };
			};
			/** Drawings that bend: their size is needed too. */
			const readBent = (monster: string) => {
				const { drawings, pieces } = read(monster);
				const strips = Object.fromEntries(drawings.map(([name, { x, y, w, h }]) => [name, { x, y, w, h }]));
				return `${pieces}, ${JSON.stringify(strips)}`;
			};
			return {
				code: `${code}
import { SimpleRope as JazzRope } from 'pixi.js';
import { installWistiti } from ${JSON.stringify(`${folder}/wistiti/wistiti.ts`)};
import { installCocodrino } from ${JSON.stringify(`${folder}/cocodrino/cocodrino.ts`)};
import { installMosquito } from ${JSON.stringify(`${folder}/mosquito/mosquito.ts`)};
import { installPacifica } from ${JSON.stringify(`${folder}/pacifica/pacifica.ts`)};
installWistiti(smonster, monsters, ${read('wistiti').pieces});
installCocodrino(smonster, monsters, ${readBent('cocodrino')}, JazzRope);
installMosquito(smonster, monsters, ${readBent('mosquito')}, JazzRope);
installPacifica(smonster, monsters, ${readBent('pacifica')}, JazzRope);
`,
				map: null
			};
		}
	};
}
