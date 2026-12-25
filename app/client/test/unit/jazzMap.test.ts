import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { describe, expect, it } from 'vitest';

import { placeList } from '../../src/constants/place.js';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

const asset = (path: string) => resolve(process.cwd(), 'src/assets', path);
const island = placeList.filter(place => place.map === MapZone.JAZZ && place.alias === undefined);
const texts = (record: object, key: string) => (record as Record<string, string | undefined>)[key];

describe('mapa de la Isla de Jazz', () => {
	it('dibuja los ocho lugares del servidor, con su imagen y sus textos en todos los idiomas', () => {
		expect(existsSync(asset('map/map/zone_jazz.webp'))).toBe(true);
		expect(island).toHaveLength(8);
		for (const place of island) {
			expect(placeListv2[place.placeId as PlaceEnum]).toMatchObject({ name: place.name, map: MapZone.JAZZ });
			expect(existsSync(asset(`place/${place.name}.webp`)), place.name).toBe(true);
			for (const locale of [ES, FR, EN, DE]) {
				expect(texts(locale.place.name, place.name), place.name).toBeTruthy();
				expect(texts(locale.place.description, place.name), place.name).toBeTruthy();
			}
		}
	});

	it('las dos puertas están ocultas y dejan al Dino donde lo deja el servidor', () => {
		for (const [door, map] of [
			[PlaceEnum.GOJAZZ, MapZone.ILES],
			[PlaceEnum.GOMARA, MapZone.JAZZ]
		] as const) {
			const drawn = placeList.find(place => place.placeId === door);
			expect(drawn).toMatchObject({ map, hidden: true, alias: placeListv2[door].gotoPlaceId });
			for (const locale of [ES, FR, EN, DE]) expect(texts(locale.place.name, drawn!.name)).toBeTruthy();
		}
	});

	it('el pantano se llama igual en las dos épocas', () => {
		for (const locale of [ES, FR, EN, DE]) expect(locale.place.name.jmarai).toBe(locale.place.name.marais);
	});
});
