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

export async function translateText(content: string, target: ForumLanguage, onProgress?: (preview: string) => void) {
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
	const detection = await local('detect', { q: texts.join(' ').slice(0, 2000) }, signal);
	const source = detection?.[0]?.language;
	if (source === target) return content;
	if (typeof source !== 'string') throw new Error('Language not detected');
	// Use one detection for the whole post, including short formatted fragments.
	const done = new Map<string, string>();
	for (let start = 0; start < texts.length;) {
		let end = start;
		let size = 0;
		const budget = start === 0 ? 160 : 420;
		while (end < texts.length && end - start < 32 && (end === start || size + texts[end]!.length <= budget)) {
			size += texts[end++]!.length;
		}
		const q = [...new Set(texts.slice(start, end).filter(t => !done.has(t)))];
		if (q.length) {
			const { translatedText } = await local('translate', { source, target, q, format: 'text' }, signal);
			if (!Array.isArray(translatedText) || translatedText.length !== q.length)
				throw new Error('Incomplete translation');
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
		}
		for (; start < end; start++) {
			const i = indices[start]!;
			const original = texts[start]!;
			parts[i] = parts[i]!.replace(original, () => done.get(original)!);
		}
		if (start < texts.length) onProgress?.(parts.join(''));
	}
	return parts.join('');
}
