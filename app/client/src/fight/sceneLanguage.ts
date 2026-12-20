declare const __REPLAY_LINES__: [string, string][];

export function sceneLanguage(locale?: string) {
	const language = locale?.trim().toLowerCase().split(/[-_]/)[0];
	return language === 'de' || language === 'en' || language === 'fr' ? language : 'es';
}

function normalizeLine(text: string) {
	return text.normalize('NFKC').trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/ (?=[!?:;])/g, '');
}

const lines = new Map<string, string | null>();
for (const [text, key] of __REPLAY_LINES__) {
	const line = normalizeLine(text);
	// Ambiguous phrases must never be mapped to an unrelated scene.
	lines.set(line, lines.has(line) ? null : key);
}

export function replayTextKey(text: string) {
	return lines.get(normalizeLine(text)) ?? text;
}
