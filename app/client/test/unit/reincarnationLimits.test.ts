import { getSpecialReincarnationPrice } from '@dinorpg/core/models/dinoz/reincarnation.js';
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { expect, it, vi } from 'vitest';
import ReincarnateModal from '../../src/components/modal/ReincarnateModal.vue';
import { userStore } from '../../src/store/userStore.js';

vi.mock('../../src/services/index.js', () => ({ DinozService: {} }));

it.each([
	[39, 0, [], 0],
	[40, 0, [], 2],
	[50, 9, [DinozStatusId.BROKEN_LIMIT_1], 2],
	[50, 10, [], 1],
	[50, 11, [], 1],
	[51, 0, [], 1],
	[79, 0, [], 1],
	[80, 0, [], 1],
	[81, 0, [], 0],
	[50, 0, [DinozStatusId.ETHER_DROP], 0],
	[80, 0, [DinozStatusId.ETHER_DROP], 0],
	[40, 0, [DinozStatusId.SPECIAL_REINCARNATION], 0]
] as const)('level %i, used %i, status %j shows %i options', (level, used, marks, count) => {
	setActivePinia(createPinia());
	userStore().keepSeedReincarnationCount = used;
	const dinoz = { level, status: marks.map(statusId => ({ statusId })) } as unknown as DinozFiche;
	const view = mount(ReincarnateModal, {
		props: { enabled: true, dinoz },
		global: { mocks: { $t: (key: string) => key, $n: String, formatContent: (value: string) => value } }
	});
	expect(view.findAll('a.button')).toHaveLength(count);
	if (count === 1) expect(view.get('a.button').text()).toBe('reincarnate.choice2.action');
	view.unmount();
});

it('prices special reincarnation in pairs through the tenth use', () => {
	expect(Array.from({ length: 10 }, (_, used) => getSpecialReincarnationPrice(used))).toEqual([
		100_000, 100_000, 200_000, 200_000, 300_000, 300_000, 400_000, 400_000, 500_000, 500_000
	]);
});
