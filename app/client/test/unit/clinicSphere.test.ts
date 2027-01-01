import type { UserProfile } from '@dinorpg/core/models/user/userProfile.js';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

import MyDinoz from '../../src/components/account/MyDinoz.vue';

vi.mock('../../src/store/dinozStore.js', () => ({ dinozStore: () => menu }));
vi.mock('../../src/components/modal/ReportModal.vue', () => ({ default: {} }));

const menu = reactive({
	getDinozList: [
		{ id: 1, display: 'before', clinic: { kind: 'surgery', readyAt: '' } },
		{ id: 2, display: 'treated', clinic: { kind: 'treatment', readyAt: '' } }
	],
	getDinoz(id: number) {
		return this.getDinozList.find(d => d.id === id);
	},
	refreshDinozMenu: vi.fn()
});

afterEach(() => {
	vi.useRealTimers();
});

it('only replaces the operated Dino and waits for the new display from the server', async () => {
	vi.useFakeTimers();
	const operated = menu.getDinozList[0]!;
	operated.clinic.readyAt = new Date(Date.now() + 3600000).toISOString();
	const profile = {
		dinoz: menu.getDinozList.map(({ id, display }) => ({
			id,
			display,
			level: 10,
			race: { raceId: 1 },
			life: 1,
			maxLife: 1
		}))
	} as unknown as UserProfile;
	const wrapper = mount(MyDinoz, {
		props: { profile, isOwner: true },
		global: {
			mocks: { $t: (key: string) => key },
			stubs: {
				DinozAnimation: { props: ['display'], template: '<img :alt="display" />' },
				Tippy: { template: '<div><slot /></div>' },
				Loading: true,
				DZSelect: true,
				RouterLink: true
			}
		}
	});
	await flushPromises();
	expect(wrapper.findAll('.sphere')).toHaveLength(1);
	expect(wrapper.find('img[alt="treated"]').exists()).toBe(true);
	await vi.advanceTimersByTimeAsync(3599999);
	expect(menu.refreshDinozMenu).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(1);
	// The page asks on its own: without the loading screen.
	expect(menu.refreshDinozMenu.mock.calls).toEqual([[{ silent: true }, { force: true }]]);
	expect(wrapper.find('.sphere').exists()).toBe(true);
	operated.display = 'after';
	operated.clinic.kind = '';
	await flushPromises();
	expect(wrapper.find('.sphere').exists()).toBe(false);
	expect(wrapper.find('img[alt="after"]').exists()).toBe(true);
	wrapper.unmount();
});
