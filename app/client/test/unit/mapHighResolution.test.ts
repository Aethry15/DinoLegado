import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { getImgSrcset } from '../../src/utils/getImgURL.js';

const maps = resolve(__dirname, '../../src/assets/map/map');
/** Ancho y alto de un WebP con pérdida (cabecera VP8). */
const size = (name: string) => {
	const file = readFileSync(resolve(maps, `${name}.webp`));
	expect(file.toString('latin1', 12, 16)).toBe('VP8 ');
	return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
};

describe('mapas en alta resolución', () => {
	it.each([
		['zone_ileatl', 650, 350],
		['zone_monisl', 398, 280],
		['zone_magnet', 1000, 500]
	])('%s conserva su tamaño y su copia mide justo el doble', (name, width, height) => {
		expect(size(name)).toEqual([width, height]);
		expect(size(`${name}_2x`)).toEqual([width * 2, height * 2]);
		expect(getImgSrcset('map/map', name)).toMatch(/zone_\w+_2x\S*\.webp\S* 2x$/);
	});

	it('no ofrece copia doble en los mapas que no la tienen', () => {
		expect(getImgSrcset('map/map', 'zone_roydin')).toBeUndefined();
	});
});
