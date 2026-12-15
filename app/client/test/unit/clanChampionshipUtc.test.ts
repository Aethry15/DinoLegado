import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';

import ClanChampionship from '../../src/components/clan/ClanChampionship.vue';

const getChampionship = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/clanBattle.service.js', () => ({ ClanBattleService: { getChampionship } }));
vi.mock('../../src/utils/errorHandler.js', () => ({ errorHandler: { handle: vi.fn() } }));
vi.mock('../../src/components/utils/DZDisclaimer.vue', () => ({ default: { template: '<span/>' } }));
vi.mock('../../src/components/clan/ChampionshipMatch.vue', () => ({ default: { template: '<span/>' } }));

it.each(['es', 'en', 'fr', 'de'])('uses server dates and 24-hour UTC times in %s', async locale => {
	const midnight = '2026-12-14T19:00:00-05:00';
	const startAt = '2026-12-15T20:00:00Z';
	const expected = (date: string, hour: string) =>
		new Date(date).toLocaleDateString(locale, { timeZone: 'UTC', dateStyle: 'medium' }) + ' · ' + hour + ' UTC';
	const championship = {
		phase: 'registration',
		startAt,
		serverTime: '2026-12-14T15:00:00Z',
		registrationEndAt: midnight,
		viewer: { clanId: 2 },
		matches: [],
		standings: []
	};
	for (const [data, text] of [
		[championship, expected(midnight, '00:00') + ' / ' + expected(startAt, '20:00')],
		[{ ...championship, serverTime: startAt }, expected(startAt, '20:00')],
		[null, expected(midnight, '00:00')]
	] as const) {
		getChampionship.mockResolvedValueOnce({ championship: data, nextRegistrationAt: midnight });
		const wrapper = mount(ClanChampionship, {
			global: {
				stubs: { RouterLink: true },
				mocks: {
					$route: { params: { id: '1' } },
					$i18n: { locale },
					$t: (_key: string, values = {}) => Object.values(values).join(' / ')
				}
			}
		});
		await flushPromises();
		expect(wrapper.get('.status').text()).toBe(text);
		wrapper.unmount();
	}
});
