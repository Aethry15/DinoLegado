import { describe, expect, it } from 'vitest';
import { replayTextKey, sceneLanguage } from '../../src/fight/sceneLanguage';
import { transpileFight } from '../../src/fight/transpileFight';
import FR from '../../src/i18n/locales/FR.json';
import ES from '../../src/i18n/locales/ES.json';
import EN from '../../src/i18n/locales/EN.json';
import DE from '../../src/i18n/locales/DE.json';

describe('scene localization', () => {
	it('uses the game language for regional locales and defaults to Spanish', () => {
		expect(['es-PE', 'en_US', 'DE', 'fr-FR', undefined, 'xx'].map(sceneLanguage))
			.toEqual(['es', 'en', 'de', 'fr', 'es', 'es']);
	});
	it('preserves keys and unknown messages', () => {
		for (const line of ['Cerbero !', 'scenarios.star.texts.eatStarFound']) expect(replayTextKey(line)).toBe(line);
	});
	for (const [language, catalog] of Object.entries({ ES, EN, DE, FR })) {
		it('renders old French bubbles and victory texts in ' + language, () => {
			const resolve = (key: string) => key.split('.').reduce((obj, k) => obj[k], catalog as any);
			const line = FR.missions.skully.skul2.aaa.begin;
			const history = transpileFight([], [
				{ action: 'fightText', text: { type: 'talk', text: '  ' + line.replaceAll("'", '’'), speakerFid: 7 } }
			], resolve, true, { type: 'message', text: 'unused' }, { type: 'message', text: FR.scenarios.star.texts.eatStarFound });
			expect(history[0]).toMatchObject({ fid: 7, message: catalog.missions.skully.skul2.aaa.begin });
			expect(history[1]).toMatchObject({ message: catalog.scenarios.star.texts.eatStarFound });
		});
	}
});
