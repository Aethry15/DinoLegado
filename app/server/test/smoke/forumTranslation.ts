import assert from 'node:assert/strict';
import { translateText } from '../../src/Forum/Service/translateText.js';

const examples = {
	es: 'Gracias a todos los jugadores por participar en el campeonato de clanes.',
	en: 'Thank you to all the players who took part in the clan championship.',
	fr: 'Merci à tous les joueurs qui ont participé au championnat des clans.',
	de: 'Vielen Dank an alle Spieler, die an der Clanmeisterschaft teilgenommen haben.'
};
for (const [source, text] of Object.entries(examples)) {
	for (const target of ['es', 'fr', 'de', 'en'] as const) {
		if (source === target) continue;
		const translated = await translateText(text, target);
		assert.ok(translated.trim() && translated !== text);
		console.log(source, target, translated);
	}
}
