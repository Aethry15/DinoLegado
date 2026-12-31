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
