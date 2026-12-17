import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

import { PlaceEnum as P } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { expect, it } from 'vitest';

import { resolveFightingPlace } from '../../src/fight/transpileFight';

const root = dirname(createRequire(import.meta.url).resolve('@eternaltwin/dinorpg_animations/package.json'));
const source = readFileSync(resolve(root, 'src/gfx/backgrounds.js'), 'utf8');
const bundled = new Set([...source.matchAll(/^\t(\w+): \{/gmu)].map(match => match[1]));

it.each([
	[P.PORT_MONSTRUEUX, 'm_port'],
	[P.AVANT_POSTE_FRUTOX, 'm_outpost_frutox'],
	[P.PALAIS_DU_GROTOX, 'm_grotox'],
	[P.FORET_KAZE_KAMI, 'm_kazekami'],
	[P.AVANT_POSTE_VEGETOX, 'm_outpost_vegetox'],
	[P.PALAIX_D_ANTRAXOV, 'm_antraxov'],
	[P.RUINES_DE_CUSCOUZ, 'm_cuzcous'],
	[P.CAMP_D_ELITE, 'm_campdelite']
] as const)('resuelve el fondo de %i en combate y repetición', (id, expected) => {
	expect(bundled.has(expected)).toBe(true);
	for (const input of [undefined, placeListv2[id].background, expected]) {
		expect(resolveFightingPlace(id, input)?.bg).toBe(expected);
	}
	expect(resolveFightingPlace(id, 'm_port')?.bg).toBe('m_port');
});
