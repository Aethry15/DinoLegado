import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { expect, it } from 'vitest';

import { resolveFightingPlace } from '../../src/fight/transpileFight';

const root = dirname(createRequire(import.meta.url).resolve('@eternaltwin/dinorpg_animations/package.json'));
const source = readFileSync(resolve(root, 'src/gfx/backgrounds.js'), 'utf8');
const bundled = new Set([...source.matchAll(/^\t(\w+): \{/gmu)].map(match => match[1]));
const places = Object.values(placeListv2).filter(place => place.map === MapZone.DARKWORLD);

it.each(places)('resolves a bundled background for $name in battles and replays', place => {
	const { placeId, background } = place;
	const bg = resolveFightingPlace(placeId)?.bg;
	expect(bundled.has(bg ?? '')).toBe(true);
	expect(resolveFightingPlace(placeId, background)?.bg).toBe(bg);
	expect(resolveFightingPlace(placeId, 'cave2')?.bg).toBe('cave2');
	if (background && bundled.has(background)) expect(bg).toBe(background);
});
