import { missionList } from '@dinorpg/core/models/missions/data/index.js';
import type { MissionGoal } from '@dinorpg/core/models/missions/missionGoal.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { describe, expect, it } from 'vitest';

import de from '../../src/i18n/locales/DE.json';
import en from '../../src/i18n/locales/EN.json';
import es from '../../src/i18n/locales/ES.json';
import fr from '../../src/i18n/locales/FR.json';

// La barra de misión (DinozMissionHUD) y el Petit Missionnaire traducen `place.name.<nombre del motor>`
// (placeListv2), no el nombre del mapa de constants/place.ts. Si falta, el jugador ve «Ir a: place.name.x».
function goalPlace(goal: MissionGoal): number | null | undefined {
	switch (goal.type) {
		case 'AT':
		case 'TALK':
		case 'ACTION':
		case 'USE_ITEM':
		case 'USE_MONEY':
		case 'USE_INGREDIENT':
		case 'DIG':
		case 'VALIDATE':
			return goal.place;
		case 'FIGHT_ACTION':
			return goal.fightAction.place;
		default:
			return null;
	}
}

const usedPlaces = new Map<string, string>();
for (const mission of missionList) {
	for (const goal of mission.goals) {
		const placeId = goalPlace(goal);
		if (placeId == null) continue;
		const name = placeListv2[placeId]?.name;
		if (name && !usedPlaces.has(name)) usedPlaces.set(name, mission.key);
	}
}

describe('nombres de lugar de las misiones', () => {
	for (const [lang, messages] of Object.entries({ ES: es, EN: en, FR: fr, DE: de })) {
		it(`todos los destinos de misión tienen texto en ${lang}`, () => {
			const names = (messages as { place: { name: Record<string, string> } }).place.name;
			const missing = [...usedPlaces].filter(([name]) => !names[name]).map(([name, key]) => `${name} (${key})`);
			expect(missing).toEqual([]);
		});
	}

	it('la Plaza del Mercado de «Invento caliente» se muestra en español', () => {
		expect((es as { place: { name: Record<string, string> } }).place.name.marche).toBe('Plaza del Mercado');
	});
});
