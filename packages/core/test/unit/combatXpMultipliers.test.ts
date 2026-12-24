import { describe, expect, it } from 'vitest';

import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { calculatePvExp, GENERAL_COMBAT_XP_MULTIPLIER, getCombatZoneXpMultiplier } from '../../src/utils/dinozUtils.js';

describe('combat XP multipliers', () => {
	it('applies the 4x general multiplier in calculatePvExp', () => {
		expect(GENERAL_COMBAT_XP_MULTIPLIER).toBe(4);
		// Level 40 of 80 (initialMaxLevel 50): xpFactor = max(1.2 + 0.8 * 0.5, 80 / 50) = 1.6
		// With 10 monster XP: 10 * 1.6 * 4 = 64
		expect(calculatePvExp(10, 40, 80, 50)).toBe(64);
		// Level 1 of 80: xpFactor = 1.2 + 0.8 * (79/80) = 1.99 -> 10 * 1.99 * 4 = 79.6 -> 80
		expect(calculatePvExp(10, 1, 80, 50)).toBe(80);
	});

	it.each([
		['the Jungle of Grumhel', 4, [PlaceEnum.FLEUVE_JUMIN, PlaceEnum.CAMP_KORGON, PlaceEnum.PORTE_DE_SYLVENOIRE]],
		['the Kingdom of Dinoville', 2, [PlaceEnum.DINOPLAZA, PlaceEnum.POSTE_DE_GARDE, PlaceEnum.CHATEAU_DE_DINOVILLE]],
		['the Great Volcano', 2, [PlaceEnum.PENTES_DE_BASALTE, PlaceEnum.FOSSELAVE, PlaceEnum.TUNNEL_SOUS_LA_BRANCHE]],
		['the Atlantean islands', 2, [PlaceEnum.ILE_WAIKIKI, PlaceEnum.MARAIS_COLLANT, PlaceEnum.BAO_BOB]],
		['the Steppes', 2, [PlaceEnum.FRONTIERE_CREPITANTE, PlaceEnum.PYLONES_DE_MAGNETITES]],
		['Monster Island', 2, [PlaceEnum.PORT_MONSTRUEUX, PlaceEnum.CAMP_D_ELITE]],
		['the Dark World', 2, [PlaceEnum.PORTAIL, PlaceEnum.TOUR_SOMBRE]],
		['the starting map', 1, [PlaceEnum.DINOVILLE, PlaceEnum.FORCEBRUT, PlaceEnum.FOUTAINE_DE_JOUVENCE]],
		['Nimbao', 1, [PlaceEnum.TETE_DE_L_ILE, PlaceEnum.CITE_ARBORIS]],
		['Caushemesh', 1, [PlaceEnum.CPORTE, PlaceEnum.CGRAV, PlaceEnum.CPYRA2]],
		['nowhere', 1, [null, undefined]]
	])('gives %s x%i combat XP', (_map, multiplier, places) => {
		for (const place of places) expect(getCombatZoneXpMultiplier(place)).toBe(multiplier);
	});
});
