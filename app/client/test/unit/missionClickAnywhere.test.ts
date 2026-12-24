import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import MissionRewardModal from '../../src/components/modal/MissionRewardModal.vue';
import MissionTalkModal from '../../src/components/modal/MissionTalkModal.vue';

const global = {
	mocks: { $t: (key: string) => key, $te: () => false, $n: String, formatContent: (text: string) => text },
	stubs: { Transition: false }
};
const talk = () => mount(MissionTalkModal, { global, props: { textKey: 'text', nameKey: 'name' } });
const reward = () =>
	mount(MissionRewardModal, { global, props: { textKey: 'text', missionNameKey: 'name', rewards: [] } });

describe('Mission windows', () => {
	it.each([
		['talk, background', talk, '.modal-background'],
		['talk, text', talk, '.dialog'],
		['talk, button', talk, '.continue'],
		['reward, background', reward, '.modal-background'],
		['reward, text', reward, '.modal-box p'],
		['reward, button', reward, '.continue']
	])('closes once with a click anywhere: %s', async (_name, open, target) => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const modal = open();
		await modal.get(target).trigger('click');
		expect(modal.emitted('close')).toHaveLength(1);
	});
});
