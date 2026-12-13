import { describe, expect, it } from 'vitest';

import {
	CAUSH_ROCK_ACROP,
	CAUSH_ROCK_PUITS,
	CAUSH_ROCK_PYRA,
	CAUSH_ROCK_TECNO,
	getCaushRockDirection
} from '../../src/models/place/caushRock.js';

// Fechas en hora local: el Peñasco usa la hora local del servidor, como day(...).
function at(year: number, month: number, day: number, hour: number, minute: number): Date {
	return new Date(year, month - 1, day, hour, minute);
}

describe('getCaushRockDirection', () => {
	it('sigue el horario del lunes cuarto a cuarto', () => {
		// 2026-12-14 es lunes: Acrópolis, Pirámide, Pozo, Tecnodomo.
		expect(getCaushRockDirection(at(2026, 12, 14, 10, 0))).toBe(CAUSH_ROCK_ACROP);
		expect(getCaushRockDirection(at(2026, 12, 14, 10, 15))).toBe(CAUSH_ROCK_PYRA);
		expect(getCaushRockDirection(at(2026, 12, 14, 10, 44))).toBe(CAUSH_ROCK_PUITS);
		expect(getCaushRockDirection(at(2026, 12, 14, 10, 59))).toBe(CAUSH_ROCK_TECNO);
	});

	it('cambia de orden según el día', () => {
		// 2026-12-13 es domingo: el primer cuarto va al Pozo; el último, a la Pirámide.
		expect(getCaushRockDirection(at(2026, 12, 13, 3, 5))).toBe(CAUSH_ROCK_PUITS);
		expect(getCaushRockDirection(at(2026, 12, 13, 3, 50))).toBe(CAUSH_ROCK_PYRA);
		// 2026-12-12 es sábado: 15–30 va a la Pirámide.
		expect(getCaushRockDirection(at(2026, 12, 12, 23, 20))).toBe(CAUSH_ROCK_PYRA);
	});

	it('pasa por los cuatro destinos en una hora, todos los días', () => {
		for (let day = 13; day <= 19; day++) {
			const seen = new Set([0, 15, 30, 45].map(minute => getCaushRockDirection(at(2026, 12, day, 8, minute))));
			expect(seen.size).toBe(4);
		}
	});
});
