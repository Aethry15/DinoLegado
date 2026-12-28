import { expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import { raceList } from '../../src/constants/race.js';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

const messages = { DE, EN, ES, FR };
it.each(Object.keys(messages))('renders all Demon tooltips and the ticket cap in %s', locale => {
	const { t, te } = createI18n({ legacy: false, locale, fallbackLocale: false, messages }).global;
	const demons = Object.values(raceList).filter(name => name.endsWith('_demon'));
	expect(demons).toHaveLength(7);
	for (const race of demons) {
		const key = 'race.description.' + race;
		expect(te(key)).toBe(true);
		expect(t(key)).not.toBe(key);
		expect(t(key).trim().length).toBeGreaterThan(20);
	}
	expect(t('demonShop.ticketCapacity').replace(/\D/g, '')).toBe('12000');
});
