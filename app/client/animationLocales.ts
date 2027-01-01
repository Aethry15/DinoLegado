import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const settings = {
	title: 'OPCIONES',
	fight_speed: 'Velocidad del combate',
	fight_display_speed: 'Mostrar la velocidad en pantalla',
	text_size: 'Tamaño de los diálogos',
	auto_skip: 'Avanzar los diálogos automáticamente',
	auto_skip_disabled: 'Desactivado',
	scale_size: 'Ajustar el tamaño de los Dinos según sus PV (requiere recargar)',
	auto_pause: 'Pausar después de cada acción',
	show_hitbox: 'Mostrar las zonas de impacto',
	copy_fight: 'Copiar el combate al portapapeles',
	copy_fight_done: '¡Copiado!'
};

// Retain only scripted lines for older replays. Do not bundle the entire French catalog.
function replayLines() {
	const fr = JSON.parse(readFileSync(new URL('./src/i18n/locales/FR.json', import.meta.url), 'utf8'));
	const lines: [string, string][] = [];
	function visit(value: unknown, key: string) {
		if (typeof value === 'string') {
			if (
				value.trim() &&
				!value.includes('{') &&
				(/\.texts\./.test(key) || /\.(begin|win|lost|lose|grotoxStart|grotoxEnd|outpostWarning)$/.test(key))
			) {
				lines.push([value, key]);
			}
		} else if (value && typeof value === 'object') {
			for (const [name, child] of Object.entries(value)) visit(child, key + '.' + name);
		}
	}
	visit(fr.missions, 'missions');
	visit(fr.scenarios, 'scenarios');
	visit(fr.npc.monislPeace, 'npc.monislPeace');
	visit(fr.npc.monislWar, 'npc.monislWar');
	return lines;
}

// Keep just the battle lines in the player so an outdated catalog cannot expose a key.
function bioshaLines() {
	return Object.fromEntries(
		['es', 'fr', 'en', 'de'].map(lang => {
			const { biosha } = JSON.parse(
				readFileSync(new URL('./src/i18n/locales/' + lang.toUpperCase() + '.json', import.meta.url), 'utf8')
			);
			const lines = Object.entries(biosha.taunts).map(([key, text]) => ['biosha.taunts.' + key, text]);
			return [lang, Object.fromEntries([...lines, ['biosha.rageOpening', biosha.rageOpening]])];
		})
	);
}

export function animationLocales(): Plugin {
	return {
		name: 'dinolegado-animation-locales',
		config: () => ({
			define: { __BIOSHA_LINES__: JSON.stringify(bioshaLines()), __REPLAY_LINES__: JSON.stringify(replayLines()) }
		}),
		transform(code, id) {
			if (!id.replaceAll('\\', '/').endsWith('/dinorpg_animations/src/fight/settings/Lang.js')) return;
			return { code: code + '\nObject.assign(lang.es, ' + JSON.stringify(settings) + ');', map: null };
		}
	};
}
