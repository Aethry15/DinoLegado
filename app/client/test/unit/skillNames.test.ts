import { SkillType } from '@dinorpg/core/models/enums/SkillType.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { resolveSkillName } from '../../src/fight/transpileFight';
import DE from '../../src/i18n/locales/DE.json';
import EN from '../../src/i18n/locales/EN.json';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';

// Ataques y eventos: el combate muestra su nombre en un cartel. El Guardia Végétox lo anuncia en el puesto de Monis.
const announced = Object.values(skillList).filter(
	skill => skill.type === SkillType.A || skill.type === SkillType.E || skill.id === Skill.M_VEGETOX_DEFENDER
);

describe('Nombres de las habilidades que se anuncian en combate', () => {
	it.each(Object.entries({ DE, EN, ES, FR }))('%s: ninguna muestra su código interno', (_, locale) => {
		const names: Record<string, string> = locale.skill.name;
		expect(announced.filter(skill => names[skill.name] === undefined).map(skill => skill.name)).toEqual([]);
	});

	it('usa los nombres oficiales en español y no anuncia la curación del Guardián Demyom', () => {
		const names: Record<string, string> = ES.skill.name;
		const name = (id: Skill) => resolveSkillName(id, key => names[key.replace('skill.name.', '')] ?? key);
		expect(name(Skill.M_ALL_FOR_ONE)).toBe('Todos juntos');
		expect(name(Skill.M_FRUKOPTER_FLIGHT)).toBe('Vuelo');
		expect(name(Skill.M_DEMYOM_ATTACK)).toBe('Ataque Psiónico');
		expect(name(Skill.M_VEGETOX_DEFENDER)).toBe('Brote');
		expect(name(Skill.M_DEMYOM_HEAL)).toBe('');
	});
});
