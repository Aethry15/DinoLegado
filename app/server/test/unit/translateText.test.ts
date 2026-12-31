import { capacity, limited, lookup, remember, segmentKey } from '../../src/Forum/Service/translationBudget.js';
import { afterEach, expect, it, vi } from 'vitest';
import { translateText } from '../../src/Forum/Service/translateText.js';

afterEach(() => {
	vi.unstubAllGlobals();
});
it.each(['es', 'fr', 'en', 'de'] as const)('translates to %s preserving markup, links, emotes and code', async lang => {
	const source = lang === 'es' ? 'fr' : 'es';
	const mock = vi
		.fn()
		.mockResolvedValueOnce(Response.json([{ language: source }]))
		.mockResolvedValueOnce(Response.json({ translatedText: ['Hello', 'world'] }));
	vi.stubGlobal('fetch', mock);
	expect(await translateText('> **Hola** :fire: mundo\n`foo` [Clan](https://dinolegado.com)', lang)).toBe(
		'> **Hello** :fire: world\n`foo` [Clan](https://dinolegado.com)'
	);
	expect(JSON.parse(mock.mock.calls[1][1].body)).toEqual({
		q: ['Hola', 'mundo'],
		source,
		target: lang,
		format: 'text'
	});
});
it('does not let translated text add markup and rejects partial results', async () => {
	const mock = vi
		.fn()
		.mockImplementation(async (url: string) =>
			Response.json(url.endsWith('detect') ? [{ language: 'es' }] : { translatedText: ['<img src=x> [a](https://x)'] })
		);
	vi.stubGlobal('fetch', mock);
	expect(await translateText('Hola', 'fr')).not.toMatch(/<img|\[a\]/);
	await expect(translateText('Hola **clan**', 'fr')).rejects.toThrow();
});
it('does not call a translator for code-only replies', async () => {
	const mock = vi.fn();
	vi.stubGlobal('fetch', mock);
	expect(await translateText('`abc` :fire:', 'en')).toBe('`abc` :fire:');
	expect(mock).not.toHaveBeenCalled();
});

it('shows the first translated section before completion and reuses identical text', async () => {
	const long = 'Hola mundo '.repeat(35).trim();
	const mock = vi
		.fn()
		.mockResolvedValueOnce(Response.json([{ language: 'es' }]))
		.mockResolvedValueOnce(Response.json({ translatedText: ['Hello'] }))
		.mockResolvedValueOnce(Response.json({ translatedText: ['Body'] }));
	vi.stubGlobal('fetch', mock);
	const preview = vi.fn();
	expect(await translateText('**Hola**\n' + long + '\nHola', 'en', preview)).toBe('**Hello**\nBody\nHello');
	expect(preview).toHaveBeenCalledWith('**Hello**\n' + long + '\nHola');
	expect(mock).toHaveBeenCalledTimes(3);
	expect(JSON.parse(mock.mock.calls[2][1].body).q).toEqual([long]);
});

it('caps concurrent work globally and refuses speculative work during requests', async () => {
	expect(capacity(0.1, 0.1, 0.6)).toBe(3);
	expect(capacity(0.1, 0.25, 0.6)).toBe(2);
	expect(capacity(0.1, 0.35, 0.6)).toBe(1);
	expect(capacity(0.1, 0.55, 0.6)).toBe(1);
	expect(capacity(0.75, 0.2, 0.6)).toBe(1);
	expect(capacity(0.1, 0.75, 0.6)).toBe(1);
	expect(capacity(0.1, 0.2, 0.05)).toBe(1);
	const signal = new AbortController().signal;
	let active = 0,
		peak = 0;
	const run = async () => {
		peak = Math.max(peak, ++active);
		await new Promise(r => setTimeout(r, 15));
		active--;
	};
	const jobs = Array.from({ length: 5 }, () => limited(run, signal, false));
	await expect(limited(run, signal, true)).rejects.toThrow('Defer');
	await Promise.all(jobs);
	expect(peak).toBeLessThanOrEqual(2);
	expect(peak).toBeGreaterThan(0);
});
it('reuses only unchanged fragments within the same message and language pair', async () => {
	const fetchMock = vi.fn(async (url: string, options: RequestInit) =>
		Response.json(
			url.endsWith('detect') ? [{ language: 'es' }] : { translatedText: JSON.parse(String(options.body)).q }
		)
	);
	vi.stubGlobal('fetch', fetchMock);
	await translateText('Hola\nMundo', 'fr', undefined, 123);
	await translateText('Hola\nAmigo', 'fr', undefined, 123);
	expect(JSON.parse(String(fetchMock.mock.calls[3][1].body)).q).toEqual(['Amigo']);
	await translateText('Hola', 'de', undefined, 123);
	await translateText('Hola', 'fr', undefined, 124);
	expect(fetchMock).toHaveBeenCalledTimes(8);
	const key = segmentKey(120, 'es', 'fr', 'hola');
	remember(key, 'bonjour');
	expect(lookup(key)).toBe('bonjour');
	expect(lookup(segmentKey(120, 'en', 'fr', 'hola'))).toBeUndefined();
});

it('delivers the first preview before starting any further batch', async () => {
	const order: string[] = [];
	const mock = vi.fn(async (url: string, opts: RequestInit) => {
		if (url.endsWith('detect')) return Response.json([{ language: 'es' }]);
		order.push('translate');
		return Response.json({ translatedText: JSON.parse(String(opts.body)).q });
	});
	vi.stubGlobal('fetch', mock);
	await translateText('Inicio\n' + 'a'.repeat(350) + '\n' + 'b'.repeat(350), 'de', () => order.push('preview'));
	expect(order.slice(0, 3)).toEqual(['translate', 'preview', 'translate']);
	expect(order.filter(step => step === 'translate')).toHaveLength(3);
});

it.each(['fr', 'es', 'en', 'de'] as const)(
	'keeps native names, time, emoji sequences and punctuation in %s',
	async lang => {
		const mock = vi.fn(async (url: string, opts: RequestInit) =>
			Response.json(
				url.endsWith('detect')
					? [{ language: lang === 'es' ? 'fr' : 'es' }]
					: { translatedText: JSON.parse(String(opts.body)).q.map(() => 'OK') }
			)
		);
		vi.stubGlobal('fetch', mock);
		const input =
			'**🌍 Ana Tomía 🧑🏽‍🚀 ❤️ :fire: 🇵🇪 1️⃣ @Élodie Quetzu DinoLegado Aethry kakashi96 Shuramone 00:00 UTC**, texto 12:34:56 GMT+1';
		expect(await translateText(input, lang, undefined, undefined, false, 'Shuramone')).toBe(
			input.replace('texto', 'OK')
		);
		expect(JSON.parse(String(mock.mock.calls[1][1].body)).q).toEqual(['texto']);
	}
);
it('uses game terms in both directions without translating link text or code', async () => {
	expect(
		await translateText(
			'¡Buenas, maestros! **Tienda Demonio** [Dino](https://example.org) 1 de enero a las 00:00 UTC',
			'fr'
		)
	).toBe('Bonjour, maîtres ! **Boutique des démons** [Dino](https://example.org) 1er janvier à 00:00 UTC');
	expect(await translateText('Demon Shop :fire: `skill`', 'es')).toBe('Tienda Demonio :fire: `skill`');
	expect(await translateText('Pergamino D', 'de')).toBe('Schriftrolle D');
	expect(await translateText('Compétences', 'en')).toBe('Skills');
});

it('translates the official signature as a team, never equipment', async () => {
	for (const [lang, signature] of [
		['fr', 'L’équipe de DinoLegado'],
		['en', 'The DinoLegado team'],
		['de', 'Das DinoLegado-Team'],
		['es', 'El equipo de DinoLegado']
	] as const) {
		expect(await translateText('**El equipo de DinoLegado**', lang)).toBe('**' + signature + '**');
		expect(await translateText(signature, 'es')).toBe('El equipo de DinoLegado');
	}
});
