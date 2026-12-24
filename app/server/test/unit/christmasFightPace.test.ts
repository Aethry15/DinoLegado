import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { atChristmasPace, createFightPace } from '../../src/Events/Service/christmasFightPace.service.js';

const won = async () => 'won';
const tooSoon = (ms: number) => ({ code: 'fightTooSoon', statusCode: 429, params: { ms } });

describe('fight pace', () => {
	it('allows one fight per account every two seconds', async () => {
		let time = 0;
		const pace = createFightPace(2_000, () => time);
		await expect(pace('a', 'op-1', won)).resolves.toBe('won');
		time = 500;
		await expect(pace('a', 'op-2', won)).rejects.toMatchObject(tooSoon(1_500));
		await expect(pace('b', 'op-3', won)).resolves.toBe('won');
		time = 2_000;
		await expect(pace('a', 'op-2', won)).resolves.toBe('won');
	});

	it('lets only one of many simultaneous clicks fight', async () => {
		const pace = createFightPace(2_000, () => 0);
		const fight = vi.fn(won);
		const clicks = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => pace('a', 'op-' + i, fight)));
		expect(clicks.filter(click => click.status === 'fulfilled')).toHaveLength(1);
		expect(fight).toHaveBeenCalledTimes(1);
	});

	it('answers again the request it already accepted, without delaying the next fight', async () => {
		let time = 0;
		const pace = createFightPace(2_000, () => time);
		await pace('a', 'op-1', won);
		time = 1_900;
		await expect(pace('a', 'op-1', won)).resolves.toBe('won');
		time = 2_000;
		await expect(pace('a', 'op-2', won)).resolves.toBe('won');
	});

	it('does not make the player wait after a refused fight', async () => {
		const pace = createFightPace(2_000, () => 0);
		await expect(pace('a', 'op-1', () => Promise.reject(new Error('missingIrma')))).rejects.toThrow('missingIrma');
		await expect(pace('a', 'op-2', won)).resolves.toBe('won');
	});
});

describe('Christmas hunt', () => {
	afterEach(() => vi.useRealTimers());

	const twice = async (user: string, date: string, placeId: PlaceEnum) => {
		vi.useFakeTimers({ now: new Date(date), toFake: ['Date'] });
		await atChristmasPace(user, () => placeId, undefined, won);
		return atChristmasPace(user, () => placeId, undefined, won);
	};

	it.each(['2026-12-01T00:00:00Z', '2026-12-25T23:59:59Z'])(
		'spaces out the fights where the Piglous live on %s',
		date => expect(twice('hunt' + date, date, PlaceEnum.DINOVILLE)).rejects.toMatchObject(tooSoon(2_000))
	);

	it.each(['2026-11-30T23:59:59Z', '2026-12-26T00:00:00Z'])('changes nothing outside the event, on %s', date =>
		expect(twice('off' + date, date, PlaceEnum.DINOVILLE)).resolves.toBe('won')
	);

	it.each([PlaceEnum.FORGES_DU_GTC, PlaceEnum.PORT_MONSTRUEUX, PlaceEnum.DINOPLAZA])(
		'changes nothing on the other maps (%i)',
		placeId => expect(twice('map' + placeId, '2026-12-24T12:00:00Z', placeId)).resolves.toBe('won')
	);
});
