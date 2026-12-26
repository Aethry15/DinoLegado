import { alzaimMissions } from '@dinorpg/core/models/missions/data/alzaim.missions.js';
import { shallowMount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import DinozMissionHUD from '../../src/components/dinoz/DinozMissionHUD.vue';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

const mission = alzaimMissions.find(m => m.key === 'alcool')!;
const progression = mission.goals.findIndex(goal => goal.type === 'DIG');

function hudText(locale: string) {
	const i18n = createI18n({ legacy: false, locale, messages: { ES, EN, FR, DE } });
	const wrapper = shallowMount(DinozMissionHUD, {
		props: {
			dinozName: 'Rex',
			dinozId: 1,
			currentMission: {
				key: mission.key,
				nameKey: mission.nameKey,
				beginKey: mission.beginKey,
				endKey: mission.endKey,
				progression,
				tracking: 0,
				currentGoalIndex: progression,
				currentGoal: mission.goals[progression]!
			} as never
		},
		global: { plugins: [i18n], stubs: { Tippy: { template: '<div><slot /></div>' } } }
	});
	return wrapper.find('.detail').text();
}

describe('la barra de misión cuando hay que excavar', () => {
	it.each([
		['ES', 'Excavar en: '],
		['EN', 'Dig in '],
		['FR', 'Creuser à : '],
		['DE', 'Graben in: ']
	])('dice dónde en %s', (locale, start) => {
		const { gorges } = { ES, EN, FR, DE }[locale as 'ES']!.place.name;
		expect(gorges).toBeTruthy();
		expect(hudText(locale)).toBe(`${start}${gorges}`);
	});
});
