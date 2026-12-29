import { missionList } from '@dinorpg/core/models/missions/data/index.js';
import { describe, expect, it } from 'vitest';
import de from '../../src/i18n/locales/DE.json';
import en from '../../src/i18n/locales/EN.json';
import es from '../../src/i18n/locales/ES.json';
import fr from '../../src/i18n/locales/FR.json';

function flatten(source: object, prefix = '', out: Record<string, string> = {}) {
	for (const [key, value] of Object.entries(source)) {
		const path = prefix + key;
		if (typeof value === 'string') out[path] = value;
		else if (value && typeof value === 'object') flatten(value, path + '.', out);
	}
	return out;
}
const reference = flatten(es);
const variables = (s: string) => [...new Set(s.match(/\{[\w.]+\}/g))].sort().join(',');
const uiKeys = [
	'modal.password.errors.oldPasswordRequired',
	'modal.password.errors.fieldsRequired',
	'modal.password.errors.passwordMismatch',
	'items.name.golden_napodino',
	'toast.noShop',
	'pageTitle.itinerant',
	'toast.error',
	'action.name.mission',
	'action.name.fight',
	'missions.goals.wait',
	'missions.goals.killUnknown',
	'toast.maxParticipantInThread',
	'forum.errors.deleteMessage',
	'news.noTranslation',
	'adminNews.previewPollTitle',
	'adminNews.emptyPollOption',
	'toast.missionWaitActive'
];
const missionKeys = Object.entries(flatten(missionList))
	.filter(([path, value]) => path.endsWith('Key') && !path.endsWith('npcKey') && value.includes('.'))
	.map(([, value]) => value);
for (const [language, messages] of Object.entries({ es, en, fr, de })) {
	describe(language + ' • catálogo del juego', () => {
		const catalog = flatten(messages);
		it('conserva claves, variables y silencios de la versión oficial', () => {
			// The three Nimbao placeholders are part of the locked quest catalog.
			expect(
				Object.keys(catalog)
					.filter(key => catalog[key] === '')
					.sort()
			).toEqual([
				'npc.nimbao.broc_workshop.dialog.missions',
				'npc.nimbao.chenShop.dialog.missions',
				'npc.nimbao.filouBase.dialog.view',
				'skill.name.DemyomHeal'
			]);
			expect(Object.keys(catalog).sort()).toEqual(Object.keys(reference).sort());
			expect(
				Object.keys(catalog).filter(
					k =>
						(catalog[k] !== '' && !catalog[k].trim()) ||
						variables(catalog[k]) !== variables(reference[k]) ||
						catalog[k].includes('\uFFFD')
				)
			).toEqual([]);
		});
		it('resuelve las referencias de la interfaz y de las misiones', () => {
			expect([...uiKeys, ...missionKeys].filter(k => !catalog[k]?.trim())).toEqual([]);
			expect(messages.missions.capture.companions.species.grom2).toBe(messages.fight.monster.grom2);
		});
	});
}
