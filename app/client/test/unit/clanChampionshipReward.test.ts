import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { shallowMount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import UserMenu from '../../src/components/tools/UserMenu.vue';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import { formatText } from '../../src/utils/formatText';
import { getImgURL } from '../../src/utils/getImgURL';

it.each(['ES', 'EN', 'FR', 'DE'])('shows the gold amount and icon in the championship notification in %s', locale => {
	const i18n = createI18n({ legacy: false, locale, messages: { ES, EN, FR, DE } });
	const wrapper = shallowMount(UserMenu, {
		global: { plugins: [createPinia(), i18n], mocks: { getImgURL, formatContent: formatText } }
	});
	try {
		const text = wrapper.vm.formatNotificationText({
			id: 'reward',
			userId: 'member',
			type: NotificationType.CLAN_CHAMPIONSHIP_REWARD,
			content: JSON.stringify([
				{ rewardType: 'gold', value: 350000, quantity: 350000 },
				{ rewardType: 'treasureTicket', value: 200, quantity: 200 }
			])
		});
		expect(text).toContain(new Intl.NumberFormat(locale).format(350000) + ' :gold:');
		expect(text).toContain('200 :ticket:');
		expect(formatText(text)).toContain('alt="gold"');
	} finally {
		wrapper.unmount();
	}
});
