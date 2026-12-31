import { missionList } from '@dinorpg/core/models/missions/data/index.js';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import de from '../../src/i18n/locales/DE.json';
import en from '../../src/i18n/locales/EN.json';
import es from '../../src/i18n/locales/ES.json';
import fr from '../../src/i18n/locales/FR.json';

describe('traducciones de misiones', () => {
	for (const [locale, messages] of Object.entries({ es, en, de, fr })) {
		it('identifica al guía también al volver a Dinovilla en ' + locale, () => {
			const goal = missionList.find(m => m.group === 'michel' && m.key === 'move')?.goals.at(-1);
			if (goal?.type !== 'TALK') throw Error('Falta la conversación de regreso');
			const { t } = createI18n({ legacy: false, locale, messages: { [locale]: messages } }).global;
			expect(t(goal.nameKey)).toBe(messages.npc.guideMichel.name);
			expect(t(goal.textKey)).not.toBe(goal.textKey);
		});
	}
	it.each([0, 10, 20])('muestra Gallos duros con progreso %i', current => {
		const goal = missionList.find(m => m.key === 'kilcoq')?.goals[0];
		if (goal?.type !== 'KILL' || !goal.kill.displayNameKey) throw Error('Falta el objetivo de Papy José');
		const { t } = createI18n({ legacy: false, locale: 'es', messages: { es } }).global;
		expect(t('missions.goals.kill', { current, count: goal.kill.count, nameKey: t(goal.kill.displayNameKey) })).toBe(
			'Matar ' + current + '/20 Gallos duros'
		);
	});
	it('localiza el cierre de la persecución', () => {
		expect(es.missions.madameX.mmex3.end).toMatch(/¿Capichi[?]$/);
		expect(fr.missions.madameX.mmex3.end).toMatch(/Compris [?]$/);
		expect(de.missions.madameX.mmex3.end).toMatch(/Verstanden[?]$/);
		expect(de.button.continue).toBe('Weiter');
		expect(es.missions.papy.fish.madameSeyche.name).toBe('Señora Seyche');
	});
});
