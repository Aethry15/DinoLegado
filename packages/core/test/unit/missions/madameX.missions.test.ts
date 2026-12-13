import { describe, expect, it } from 'vitest';

import { MADAMEX_MAX_WAIT_SECONDS, madameXMissions } from '../../../src/models/missions/data/madameX.missions.js';

const waits = madameXMissions.flatMap(mission =>
	mission.goals.flatMap(goal => (goal.type === 'WAIT' ? [{ mission: mission.key, duration: goal.duration }] : []))
);

describe('Madame X — mission waits', () => {
	it('makes every wait last half an hour', () => {
		expect(MADAMEX_MAX_WAIT_SECONDS).toBe(1800);
		expect(waits).toEqual([
			{ mission: 'mmex3', duration: 1800 },
			{ mission: 'mmex4', duration: 1800 },
			{ mission: 'mmex5', duration: 1800 },
			{ mission: 'mmex5', duration: 1800 }
		]);
	});
});
