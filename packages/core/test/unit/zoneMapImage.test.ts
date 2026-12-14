import { describe, expect, it } from 'vitest';

import { MapZone } from '../../src/models/enums/MapZone.js';
import { getZoneMapImage, GTOUTCHAUD_TOWER_MAP } from '../../src/models/place/zoneMapImage.js';

describe('mapa de la zona según lo que construyó el clan', () => {
	it('el volcán muestra la Torre de Karinbao cuando el clan la terminó', () => {
		expect(getZoneMapImage(MapZone.GTOUTCHAUD, ['tour'])).toBe(GTOUTCHAUD_TOWER_MAP);
	});

	it('mientras se construye, el volcán queda sin torre', () => {
		expect(getZoneMapImage(MapZone.GTOUTCHAUD, [])).toBe(MapZone.GTOUTCHAUD);
		expect(getZoneMapImage(MapZone.GTOUTCHAUD, ['hopita'])).toBe(MapZone.GTOUTCHAUD);
	});

	it('las demás zonas no cambian', () => {
		expect(getZoneMapImage(MapZone.NIMBAO, ['tour'])).toBe(MapZone.NIMBAO);
		expect(getZoneMapImage(MapZone.ILES, ['tour', 'hopita'])).toBe(MapZone.ILES);
	});
});
