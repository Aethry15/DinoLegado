import { Item } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { shallowMount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import UserMenu from '../../src/components/tools/UserMenu.vue';
import ES from '../../src/i18n/locales/ES.json';
import { formatText } from '../../src/utils/formatText';
import { getImgURL } from '../../src/utils/getImgURL';

it('shows a plain-text notice above the rewards without changing ordinary gifts', async () => {
	const i18n = createI18n({ legacy: false, locale: 'ES', messages: { ES } });
	const wrapper = shallowMount(UserMenu, {
		global: { plugins: [createPinia(), i18n], mocks: { getImgURL, formatContent: formatText } }
	});
	try {
		const notice = 'Disculpas del equipo <b>CDC</b>';
		const rewards = [
			{ rewardType: 'item', value: Item.BOX_EPIC, quantity: 1, notice },
			{ rewardType: 'item', value: Item.TRICERAGNON_BABY, quantity: 1 }
		];
		const gift = { id: 'gift', userId: 'player', type: NotificationType.NEW_REWARD, content: rewards };
		wrapper.vm.nStore.notifications = [gift, { ...gift, id: 'regular', content: JSON.stringify(rewards.slice(1)) }];
		await wrapper.vm.$nextTick();
		const [special, regular] = wrapper.findAll('.notification');
		expect(special.find('.reward-notice').text()).toBe(notice);
		expect(special.find('.reward-notice b').exists()).toBe(false);
		expect(special.text()).toContain('Caja épica');
		expect(wrapper.vm.formatNotificationText(gift)).toContain(':triceragnon_baby:');
		expect(regular.find('.reward-notice').exists()).toBe(false);
	} finally {
		wrapper.unmount();
	}
});
