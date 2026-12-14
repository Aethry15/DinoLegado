import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { describe, expect, it } from 'vitest';

import { placeList } from '../../src/constants/place.js';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

/**
 * Destinos que el servidor ya define pero que el mapa todavía no dibuja.
 * Si se agrega uno al mapa, hay que sacarlo de esta lista.
 */
const PENDING_ON_MAP = new Set<number>([
	PlaceEnum.GOSOMB,
	PlaceEnum.ICEISL,
	PlaceEnum.ICEIS2,
	PlaceEnum.LABO,
	PlaceEnum.LABO2,
	PlaceEnum.GODW,
	PlaceEnum.GOTOST,
	PlaceEnum.GOTOCA
]);

const clientPlace = (placeId: number) => placeList.find(place => place.placeId === placeId);

describe('destinos del mapa', () => {
	it('cada destino al que el servidor deja ir tiene un punto en el mapa', () => {
		const missing = new Set<number>();
		for (const place of Object.values(placeListv2)) {
			for (const move of place.moves) {
				if (!clientPlace(move.target) && !PENDING_ON_MAP.has(move.target)) missing.add(move.target);
			}
		}
		expect([...missing].map(id => PlaceEnum[id])).toEqual([]);
	});

	it('el taller destruido de Broc aparece donde el taller, en las Islas', () => {
		const ruins = clientPlace(PlaceEnum.CHBRO2);
		const workshop = clientPlace(PlaceEnum.ATELIER_BROC);
		expect(ruins).toMatchObject({ name: 'chbro2', map: MapZone.ILES, hidden: true });
		expect([ruins?.posLeft, ruins?.posTop]).toEqual([workshop?.posLeft, workshop?.posTop]);
	});

	it('el taller destruido de Broc tiene nombre y descripción en todos los idiomas', () => {
		for (const locale of [ES, FR, EN, DE]) {
			expect(locale.place.name.chbro2).toBeTruthy();
			expect(locale.place.description.chbro2).toBeTruthy();
		}
	});
});
