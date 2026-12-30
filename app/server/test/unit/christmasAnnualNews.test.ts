import { expect, it, vi } from 'vitest';
import { withOfficialEventNews } from '../../src/News/Service/officialEventNews.service.js';
import { checkEventNews } from '../../src/jobs/handlers/eventNews.js';

const rows = vi.hoisted(() => new Map<string, { lang: string; title: string; content: string }[]>());
vi.mock('../../src/prisma.js', () => ({
	prisma: {
		$transaction: async (fn: Function) => {
			let slug = '';
			return fn({
				$queryRaw: async (sql: TemplateStringsArray, key: string) => {
					expect(sql.join('')).toContain('ON CONFLICT (slug) DO NOTHING');
					slug = key;
					return rows.has(key) ? [] : [{ id: rows.size + 1 }];
				},
				newsTranslation: {
					createMany: ({ data }: { data: { lang: string; title: string; content: string }[] }) => rows.set(slug, data)
				}
			});
		}
	}
}));
vi.mock('../../src/News/Service/news.service.js', () => ({ newsService: {} }));
vi.mock('../../src/Events/Service/eventChristmasRewards.service.js', () => ({
	distributeChristmasRewards: vi.fn()
}));
vi.mock('../../src/config/game.config.js', () => ({
	default: {
		general: { gameTimeZone: 'UTC' },
		events: [
			{
				event: 'CHRISTMAS',
				start: { month: 12, day: 1 },
				end: { month: 12, day: 25 }
			}
		]
	}
}));
it('publishes one Christmas opening and closing per year in four languages despite retries', async () => {
	for (const year of [2027, 2028]) {
		for (const day of [1, 1, 24, 25, 25, 26]) {
			await withOfficialEventNews(['christmas'], () => checkEventNews(new Date(Date.UTC(year, 11, day, 0, 1))));
		}
		for (const stage of ['start', 'end']) {
			const translations = rows.get('official-event-christmas-' + stage + '-' + year)!;
			expect(translations.map((t) => t.lang).sort()).toEqual(['DE', 'EN', 'ES', 'FR']);
			for (const t of translations) {
				expect(t.content).toContain('UTC');
				expect(t.content).not.toMatch(/2026|desfase|confusión/);
				expect(t.content.split('\n').filter((s) => s.startsWith('- '))).toHaveLength(stage === 'start' ? 9 : 0);
			}
		}
	}
	expect(rows.size).toBe(4);
});
