import { DinozService } from '../../src/services/dinoz.service.js';
import { api } from '../../src/utils/http.js';
import { mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import ScenarioWaits from '../../src/components/dinoz/ScenarioWaits.vue';

afterEach(() => vi.useRealTimers());
it('counts past 24h, refreshes once per expiry and stops after the last wait', async () => {
	vi.useFakeTimers();
	const now = Date.now();
	const wrapper = mount(ScenarioWaits, {
		props: {
			waits: [
				{ key: 'kabuki', waitUntilMs: now + 70 * 3600000 },
				{ key: 'mayinca', waitUntilMs: now + 1500 }
			]
		},
		global: { mocks: { $t: (key: string) => key } }
	});
	expect(wrapper.text()).toContain('70:00:00');
	expect(wrapper.text()).toContain('00:00:02');
	vi.advanceTimersByTime(2000);
	await nextTick();
	expect(wrapper.findAll('[role=timer]')).toHaveLength(1);
	expect(wrapper.text()).toContain('69:59:58');
	expect(wrapper.emitted('expired')).toHaveLength(1);
	vi.setSystemTime(now + 71 * 3600000);
	vi.advanceTimersByTime(3000);
	await nextTick();
	expect(wrapper.text()).toBe('');
	expect(wrapper.emitted('expired')).toHaveLength(2);
	expect(vi.getTimerCount()).toBe(0);
	wrapper.unmount();
});
it('replaces stale timers on navigation and releases the interval', async () => {
	vi.useFakeTimers();
	const wrapper = mount(ScenarioWaits, {
		props: { waits: [{ key: 'caush', waitUntilMs: Date.now() + 1000 }] },
		global: { mocks: { $t: (key: string) => key } }
	});
	await wrapper.setProps({ waits: [{ key: 'fmedal', waitUntilMs: Date.now() + 5000 }] });
	vi.advanceTimersByTime(2000);
	await nextTick();
	expect(wrapper.text()).toContain('00:00:03');
	expect(wrapper.emitted('expired')).toBeUndefined();
	wrapper.unmount();
	expect(vi.getTimerCount()).toBe(0);
});

vi.mock('../../src/utils/http.js', () => ({ api: { get: vi.fn() } }));

it('anchors the server deadline once even when the device clock is ahead', async () => {
	vi.useFakeTimers();
	vi.setSystemTime(100000);
	vi.mocked(api.get).mockResolvedValue({ scenarioWaits: [{ key: 'alzaim', serverNowMs: 1000, waitUntilMs: 6000 }] });
	const fiche = await DinozService.getDinozFiche(1);
	expect(fiche.scenarioWaits).toEqual([{ key: 'alzaim', waitUntilMs: 105000 }]);
	vi.advanceTimersByTime(2000);
	const cached = await DinozService.getDinozFiche(1);
	expect(cached.scenarioWaits?.[0].waitUntilMs).toBe(105000);
});
