import { spareSlot, limited, lookup, remember, segmentKey } from './translationBudget.js';
export type ForumLanguage = 'fr' | 'de' | 'es' | 'en';

// The order is Spanish, French, English, German. Only complete terms are substituted.
const languages = ['es', 'fr', 'en', 'de'] as const;
const dictionary = [
	['El equipo de DinoLegado', 'L’équipe de DinoLegado', 'The DinoLegado team', 'Das DinoLegado-Team'],
	[
		'Recuperación anual de reencarnaciones especiales',
		'Récupération annuelle des réincarnations spéciales',
		'Annual reset of special reincarnation uses',
		'Jährliche Wiederherstellung spezieller Reinkarnationen'
	],
	[
		'Las operaciones estéticas de Ana Tomía',
		'Les opérations esthétiques d’Ana Tomía',
		'Ana Tomía’s cosmetic surgery',
		'Schönheitsoperationen bei Ana Tomía'
	],
	['Cada 1 de enero a las', 'Chaque 1er janvier à', 'Every January 1 at', 'Jedes Jahr am 1. Januar um'],
	['¡Buenas, maestros!', 'Bonjour, maîtres !', 'Hello, Masters!', 'Hallo, Meister!'],
	['maestros', 'maîtres', 'masters', 'Meister'],
	['maestro', 'maître', 'master', 'Meister'],
	['Tienda Demonio', 'Boutique des démons', 'Demon Shop', 'Dämonenladen'],
	['Pergamino D', 'Parchemin D', 'Scroll D', 'Schriftrolle D'],
	['Bono Demonio', 'Ticket-Démon', 'Demon Ticket', 'Dämonenschein'],
	['Bonos Demonio', 'Tickets-Démons', 'Demon Tickets', 'Dämonenscheine'],
	['Cementerio del Crepúsculo', 'Cimetière du Crépuscule', 'Twilight Cemetery', 'Friedhof der Dämmerung'],
	['reencarnación especial', 'réincarnation spéciale', 'special reincarnation', 'spezielle Reinkarnation'],
	['reencarnaciones especiales', 'réincarnations spéciales', 'special reincarnations', 'spezielle Reinkarnationen'],
	['competencia', 'compétence', 'skill', 'Fähigkeit'],
	['competencias', 'compétences', 'skills', 'Fähigkeiten'],
	['Dino', 'Dinoz', 'Dino', 'Dino'],
	['Dinos', 'Dinos', 'Dinos', 'Dinos'],
	['1 de enero a las', '1er janvier à', 'January 1 at', '1. Januar um']
] as const;
const terms = new Map<string, readonly string[]>();
for (const row of dictionary) for (const word of row) terms.set(word.toLowerCase(), row);
const names = [
	'DinoLegado',
	'DinoRPG',
	'Dinoland',
	'Dinovilla',
	'Dinotown',
	'Dinoville',
	'Ana Tomía',
	'Anna Tomie',
	'Papy José',
	'Guía Michel',
	'Sofía',
	'Mayinca',
	'Gulom',
	'Biosha Attack',
	'Biosha',
	'Belius el Ilustre',
	'Cinema Paradino',
	'Templo Celeste',
	'Quetzu',
	'Moueffe',
	'Mouffete',
	'Pigmou',
	'Winks',
	'Kabuki',
	'Wanwan',
	'Castivore',
	'Gorilos',
	'Teroz',
	'Rokky',
	'Smog',
	'Sirain',
	'Triceratumps',
	'Aethry',
	'CDC',
	'TID',
	'Dojo',
	'Interdojo'
];
const words = [...names, ...terms.keys()].sort((a, b) => b.length - a.length).join('|');
const named = new RegExp('(?<![\\p{L}\\p{N}_])(?:' + words.replaceAll('.', '\\.') + ')(?![\\p{L}\\p{N}_])', 'iu');
const symbols =
	/```[\s\S]*?```|`[^`\n]+`|!?\[[^\]\n]*\]\([^)\n]+\)|https?:\/\/[^\s]+|www\.[^\s]+|\b\d{1,2}:\d{2}(?::\d{2})?(?:[ \t]?(?:UTC|GMT)(?:[+-]\d{1,2}(?::\d{2})?)?)?|:[a-zA-Z0-9_]+:|(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?)*)|@[\p{L}\p{N}_-]+|^> |\*+|~~|==|\|\||\/\/|\r?\n/u;
const handles = /(?<![\p{L}\p{N}_])(?:\p{L}+[\d_][\p{L}\p{N}_]*|\p{L}*\p{Ll}\p{Lu}\p{L}+)(?![\p{L}\p{N}_])/u;

function splitMessage(content: string, author: string) {
	const user =
		author && /^[\p{L}\p{N}_ -]{1,64}$/u.test(author) ? '(?<![\\p{L}\\p{N}_])' + author + '(?![\\p{L}\\p{N}_])|' : '';
	const tokens = new RegExp('(' + symbols.source + '|' + user + named.source + ')', 'gimu');
	return content.split(tokens).flatMap((part, i) => {
		if (i % 2) return [part];
		return part.split(new RegExp('(' + handles.source + ')', 'gu'));
	});
}

function glossary(word: string, target: ForumLanguage) {
	const row = terms.get(word.toLowerCase());
	if (!row) return word;
	const translated = row[languages.indexOf(target)]!;
	if (translated.toLowerCase() === word.toLowerCase()) return word;
	return /^\p{Lu}/u.test(word) ? translated.charAt(0).toUpperCase() + translated.slice(1) : translated;
}
async function local(path: string, payload: object, signal: AbortSignal) {
	const port = Number(process.env.FORUM_TRANSLATOR_PORT ?? '5000');
	if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid translation port');
	const response = await fetch('http://127.0.0.1:' + port + '/' + path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(payload),
		signal,
		redirect: 'error'
	});
	if (!response.ok) throw new Error('Translation unavailable');
	return response.json();
}

export async function translateText(
	content: string,
	target: ForumLanguage,
	onProgress?: (preview: string) => void,
	messageId?: number,
	background: boolean | (() => boolean) = false,
	author = ''
) {
	const speculative = () => (typeof background === 'function' ? background() : background);
	const parts = splitMessage(content, author).flatMap((part, i) => {
		if (i % 2 || part.length < 320) return [part];
		// Prefer sentence boundaries in long paragraphs. Keep markup tokens intact.
		const sentences = part.split(/(?<=[.!?])(?=\s+\S)/u);
		return sentences.flatMap((sentence, j) => (j ? ['', sentence] : [sentence]));
	});
	const indices = parts.map((_, i) => i).filter(i => i % 2 === 0 && /\p{L}/u.test(parts[i]!));
	const applyTerms = () => {
		for (let i = 1; i < parts.length; i += 2)
			if (!author || parts[i]!.toLowerCase() !== author.toLowerCase()) parts[i] = glossary(parts[i]!, target);
	};
	if (!indices.length) {
		applyTerms();
		return parts.join('');
	}
	const texts = indices.map(i =>
		parts[i]!.trim()
			.replace(/^[,.;:!?]+\s*|[,;:]+$/gu, '')
			.trim()
	);
	const signal = AbortSignal.timeout(300_000);
	const detection = await limited(
		() => local('detect', { q: texts.join(' ').slice(0, 2000) }, signal),
		signal,
		speculative()
	);
	const source = detection?.[0]?.language;
	if (source === target) return content;
	if (typeof source !== 'string') throw new Error('Language not detected');
	applyTerms();
	// Use one detection for the whole post, including short formatted fragments.

	const done = new Map<string, string>();
	const missing: string[] = [];
	const keys = new Map<string, string>();
	for (const text of new Set(texts)) {
		if (messageId !== undefined) {
			const key = segmentKey(messageId, source, target, text);
			keys.set(text, key);
			const hit = lookup(key);
			if (hit) {
				done.set(text, hit);
				continue;
			}
		}
		missing.push(text);
	}
	let cursor = 0,
		next = 0;
	const render = () => {
		const before = cursor;
		while (cursor < texts.length) {
			const original = texts[cursor]!;
			const literal = done.get(original);
			if (literal === undefined) break;
			const i = indices[cursor++]!;
			parts[i] = parts[i]!.replace(original, () => literal);
		}
		if (cursor > before && cursor < texts.length) onProgress?.(parts.join(''));
	};
	render();
	const controller = new AbortController();
	const batchSignal = AbortSignal.any([signal, controller.signal]);
	async function worker() {
		if (next >= missing.length) return;
		const start = next;
		let size = 0;
		const limit = start === 0 ? 160 : 420;
		while (next < missing.length && next - start < 32 && (next === start || size + missing[next]!.length <= limit))
			size += missing[next++]!.length;
		const q = missing.slice(start, next);
		const { translatedText } = await limited(
			() => local('translate', { source, target, q, format: 'text' }, batchSignal),
			batchSignal,
			speculative()
		);
		if (!Array.isArray(translatedText) || translatedText.length !== q.length) throw new Error('Incomplete translation');
		for (const [offset, text] of translatedText.entries()) {
			if (typeof text !== 'string' || !text.trim() || text.length > q[offset]!.length * 6 + 128)
				throw new Error('Invalid translation');

			// Translations are literal text, never new markup or game icons. The client also sanitizes the result.
			const literal = text
				.trim()
				.replace(/[\r\n]+/g, ' ')
				.replace(/[&<>\[\]()*`~=:|/§]/gu, c => '&#' + c.charCodeAt(0) + ';');
			done.set(q[offset]!, literal);
		}
		// Resume deferred background work from validated fragments, never a partial database row.
		if (speculative())
			for (const text of q) {
				const key = keys.get(text);
				if (key) remember(key, done.get(text)!);
			}
		render();
	}
	try {
		// Let the reader see the start before sharing CPU with a second batch.
		if (!cursor) await worker();
		while (next < missing.length) {
			const parallel = !speculative() && spareSlot();
			if (parallel) await Promise.all([worker(), worker()]);
			else await worker();
		}
	} finally {
		controller.abort();
	}
	for (const [text, key] of keys) remember(key, done.get(text)!);
	return parts.join('');
}
