import { GameEvent, GameTheme } from '@dinorpg/core/models/game/gameEvents.js';
import fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { configRoutes } from '../../src/config/Routes/config.routes.js';
import { getBrandVariant, selectBrandVariant } from '../../src/config/Service/brandVariant.service.js';
import { getActiveGameEvents, getCurrentGameTheme } from '../../src/GameEvent/Service/gameEvent.service.js';

const calendar = vi.hoisted(() => ({ zone: 'UTC', championshipEnabled: false }));
vi.mock(import('../../src/config/game.config.js'), async original => {
	const { default: config } = await original();
	return {
		default: {
			...config,
			general: {
				...config.general,
				get gameTimeZone() {
					return calendar.zone;
				}
			},
			world: {
				...config.world,
				get clanChampionshipEnabled() {
					return calendar.championshipEnabled;
				}
			}
		}
	};
});

beforeEach(() => {
	calendar.zone = 'UTC';
	calendar.championshipEnabled = false;
});

describe('brand variant priorities', () => {
	it.each([
		[{ globalWar: true, anniversary: true, halloween: true, christmasSeason: true }, 'war'],
		[{ globalWar: false, anniversary: true, halloween: true, christmasSeason: true }, 'anniversary'],
		[{ globalWar: false, anniversary: false, halloween: true, christmasSeason: true }, 'halloween'],
		[{ globalWar: false, anniversary: false, halloween: false, christmasSeason: true }, 'christmas'],
		[{ globalWar: false, anniversary: false, halloween: false, christmasSeason: false }, 'classic']
	])('selects the highest ratified brand for %j', (signals, variant) => {
		expect(selectBrandVariant(signals)).toBe(variant);
	});

	it('uses the classic brand on April 1 and Halloween when neither event is scheduled', () => {
		for (const date of [new Date('2027-04-01T12:00:00Z'), new Date('2027-10-31T12:00:00Z')]) {
			expect(getActiveGameEvents(date)).toEqual([]);
			expect(getCurrentGameTheme(date)).toBe(GameTheme.DEFAULT);
			expect(getBrandVariant(date)).toBe('classic');
		}
	});

	it('uses the anniversary brand from June 1 through June 30 in server time', () => {
		expect(getBrandVariant(new Date('2027-01-07T00:00:00Z'))).toBe('christmas');
		expect(getBrandVariant(new Date('2027-05-31T23:59:59.999Z'))).toBe('classic');
		for (const date of [new Date('2027-06-01T00:00:00Z'), new Date('2027-06-30T23:59:59.999Z')]) {
			expect(getActiveGameEvents(date).map(e => e.event)).toEqual([GameEvent.BIRTHDAY]);
			expect(getCurrentGameTheme(date)).toBe(GameTheme.BIRTHDAY);
			expect(getBrandVariant(date)).toBe('anniversary');
		}
		expect(getBrandVariant(new Date('2027-07-01T00:00:00Z'))).toBe('classic');
	});
});

describe('brand seasonal calendar', () => {
	it('starts at midnight in the server zone and continues across the year boundary', () => {
		calendar.zone = 'Europe/Paris';
		expect(getBrandVariant(new Date('2026-11-30T22:59:59.999Z'))).toBe('classic');
		expect(getBrandVariant(new Date('2026-11-30T23:00:00Z'))).toBe('christmas');
		expect(getBrandVariant(new Date('2026-12-26T12:00:00Z'))).toBe('christmas');
		expect(getBrandVariant(new Date('2026-12-31T23:00:00Z'))).toBe('christmas');
		calendar.zone = 'UTC';
		expect(getBrandVariant(new Date('2026-11-30T23:00:00Z'))).toBe('classic');
		expect(getBrandVariant(new Date('2026-12-01T00:00:00Z'))).toBe('christmas');
	});

	it('includes Easter Sunday in a local date while leaving the game event active through Monday', () => {
		calendar.zone = 'Europe/Paris';
		const sunday = new Date('2027-03-28T21:59:59.999Z');
		const monday = new Date('2027-03-28T22:00:00Z');
		expect(getBrandVariant(sunday)).toBe('christmas');
		expect(getBrandVariant(monday)).toBe('classic');
		expect(getActiveGameEvents(monday).map(event => event.event)).toContain(GameEvent.EASTER);
		expect(getCurrentGameTheme(monday)).toBe(GameTheme.EASTER);
	});

	it('uses the changing Easter date in the calendar year of the server', () => {
		expect(getBrandVariant(new Date('2028-03-29T12:00:00Z'))).toBe('christmas');
		expect(getBrandVariant(new Date('2028-04-16T23:59:59.999Z'))).toBe('christmas');
		expect(getBrandVariant(new Date('2028-04-17T00:00:00Z'))).toBe('classic');
	});
});

it('serves only the server-selected brand without shared caching or a client override', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
	const server = fastify();
	try {
		await server.register(configRoutes, { prefix: '/api' });
		const response = await server.inject('/api/brand?variant=war&date=2026-10-31');
		expect(response.statusCode).toBe(200);
		expect(response.headers['cache-control']).toBe('no-store');
		expect(response.json()).toEqual({ variant: 'christmas' });
		for (const enabled of [false, true]) {
			calendar.championshipEnabled = enabled;
			const config = await server.inject('/api/config');
			expect(config.statusCode).toBe(200);
			expect(config.json()).toStrictEqual({
				appearance: { theme: GameTheme.CHRISTMAS },
				activeEvents: [{ event: GameEvent.CHRISTMAS, theme: GameTheme.CHRISTMAS }],
				isEventLockActive: false,
				clanChampionshipEnabled: enabled,
				clanWarEnabled: false
			});
		}
	} finally {
		await server.close();
		vi.useRealTimers();
	}
});
