import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { expect, it } from 'vitest';

import { resolveFightingPlace } from '../../src/fight/transpileFight';

const cinema = PlaceEnum.CINEMA_PARADINO;

it('uses the bundled Cinema Paradino artwork for battles and saved replays', () => {
	const root = dirname(createRequire(import.meta.url).resolve('@eternaltwin/dinorpg_animations/package.json'));
	expect(readFileSync(resolve(root, 'src/gfx/backgrounds.js'), 'utf8')).toMatch(/^\s*s_cinema: \{/m);
	for (const input of [undefined, placeListv2[cinema].background, 'dw_cine', 's_cinema']) {
		expect(resolveFightingPlace(cinema, input)?.bg).toBe('s_cinema');
	}
});

it('preserves explicit encounter backgrounds at Cinema Paradino', () => {
	expect(resolveFightingPlace(cinema, 'cave2')?.bg).toBe('cave2');
});
