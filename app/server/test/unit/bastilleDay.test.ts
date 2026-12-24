import { GameEvent, GameTheme } from '@dinorpg/core/models/game/gameEvents.js';
import { NewsType } from '@dinorpg/core/models/news/news.js';
import { describe, expect, it } from 'vitest';

import gameConfig from '../../src/config/game.config.js';
import { getActiveGameEvents, getCurrentGameTheme } from '../../src/GameEvent/Service/gameEvent.service.js';

describe('Bastille Day (14th of July) server configuration', () => {
	it('keeps Bastille Day and its theme out of the current event schedule', () => {
		expect(gameConfig.events.map(e => e.event)).not.toContain(GameEvent.BASTILLE_DAY);
		expect(gameConfig.events.map(e => e.theme)).not.toContain(GameTheme.BASTILLE_DAY);
	});

	it('defines NewsType.EVENT_BASTILLE_DAY', () => {
		expect(NewsType.EVENT_BASTILLE_DAY).toBe('event_bastille_day');
	});

	it('keeps the default theme throughout the former July 14–28 window and on adjacent days', () => {
		for (let day = 13; day <= 29; day++) {
			const date = new Date(Date.UTC(2026, 6, day, 12));
			expect(getActiveGameEvents(date).map(e => e.event)).not.toContain(GameEvent.BASTILLE_DAY);
			expect(getCurrentGameTheme(date)).toBe(GameTheme.DEFAULT);
		}
	});
});
