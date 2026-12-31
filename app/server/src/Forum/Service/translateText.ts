import { spareSlot, limited, lookup, remember, segmentKey } from './translationBudget.js';
export type ForumLanguage = 'fr' | 'de' | 'es' | 'en';

// Keep the entire Markdown link (including its destination), code, icons and delimiters verbatim.
const protectedSyntax =
	/(```[\s\S]*?```|`[^`\n]*`|!?\[[^\]\n]+\]\([^)\n]+\)|https?:\/\/[^\s]+|www\.[^\s]+|:[a-zA-Z0-9_]+:|^> |\*+|~~|==|\|\||\/\/|\r?\n)/gm;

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
	background = false
) {
	const parts = content.split(protectedSyntax).flatMap((part, i) => {
		if (i % 2 || part.length < 320) return [part];
		// Prefer sentence boundaries in long paragraphs. Keep markup tokens intact.
		const sentences = part.split(/(?<=[.!?])(?=\s+\S)/u);
		return sentences.flatMap((sentence, j) => (j ? ['', sentence] : [sentence]));
	});
	const indices = parts.map((_, i) => i).filter(i => i % 2 === 0 && /\p{L}/u.test(parts[i]!));
	if (!indices.length) return content;
	const texts = indices.map(i => parts[i]!.trim());
	const signal = AbortSignal.timeout(300_000);
	const detection = await limited(
		() => local('detect', { q: texts.join(' ').slice(0, 2000) }, signal),
		signal,
		background
	);
	const source = detection?.[0]?.language;
	if (source === target) return content;
	if (typeof source !== 'string') throw new Error('Language not detected');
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
			background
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
		if (background)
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
			const parallel = !background && spareSlot();
			if (parallel) await Promise.all([worker(), worker()]);
			else await worker();
		}
	} finally {
		controller.abort();
	}
	for (const [text, key] of keys) remember(key, done.get(text)!);
	return parts.join('');
}
