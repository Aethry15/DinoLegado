import { describe, it, expect } from 'vitest';
import { clanPrefix, encodeClanContent, clanText, readClanContent } from '@dinorpg/core/models/clan/pageDocument.js';
import { createClanPageSchema, updateClanPageSchema } from '../../src/Clan/Schema/clan.schema.js';
describe('clan pages', () => {
	for (const schema of [createClanPageSchema, updateClanPageSchema]) {
		const ok = (content: string) => schema.safeParse({ content, clanId: 1, isPublic: false, name: 'Tests' }).success;
		it('preserves plain pages and formatted paragraphs', () => {
			const plain = '[b]abc[/b]\n\n<script>test</script>';
			expect(encodeClanContent(readClanContent(plain))).toBe(plain);
			expect(ok(plain)).toBe(true);
			const rich = encodeClanContent([
				{
					center: true,
					runs: [{ text: 'Hola', color: '#ABCDEF', href: 'https://example.org', b: true, u: true, i: true }]
				}
			]);
			expect(ok(rich)).toBe(true);
			expect(clanText(readClanContent(rich))).toBe('Hola');
			expect(ok('x'.repeat(5000))).toBe(true);
			expect(ok('x'.repeat(5001))).toBe(false);
		});
		it('rejects unknown nodes, malformed documents, unsafe URLs and oversized data', () => {
			for (const href of [
				'javascript:alert(1)',
				'http://example.org',
				'https://a@evil.test',
				'//evil.test',
				'https://x\\evil.test',
				'data:text/html,x',
				'https://x\ny',
				'https:///evil.test'
			])
				expect(ok(clanPrefix + JSON.stringify([{ runs: [{ text: 'x', href }] }]))).toBe(false);
			for (const run of [
				{ image: 'x' },
				{ onclick: 'alert()' },
				{ color: 'url(x)' },
				{ b: 1 },
				{ text: 'x'.repeat(5001) }
			])
				expect(ok(clanPrefix + JSON.stringify([{ runs: [{ text: 'X', ...run }] }]))).toBe(false);
			expect(ok(clanPrefix + '{')).toBe(false);
			expect(ok(clanPrefix + ' '.repeat(64000))).toBe(false);
		});
	}
});
