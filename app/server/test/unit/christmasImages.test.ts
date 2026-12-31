import { expect, it, vi } from 'vitest';
import { getPublicNewsImage, listOfficialNews } from '../../src/News/Service/officialNewsPublic.service.js';
import { createHash } from 'node:crypto';
const query = vi.hoisted(() => vi.fn());
vi.mock('../../src/prisma.js', () => ({
	prisma: {
		$queryRaw: query,
		$transaction: (fn: Function) => fn({ $queryRaw: query, poll: { findMany: async () => [] } })
	}
}));
it('serves both annual images, preserves uploads and does not disclose slugs', async () => {
	const rows = ['start', 'end'].map((phase, i) => ({
		id: i + 1,
		type: 'event_christmas',
		slug: 'official-event-christmas-' + phase + '-2027',
		imageVersion: null
	}));
	const uploaded = { ...rows[0], id: 3, imageVersion: 'custom', image: Buffer.from('custom') };
	query.mockResolvedValueOnce([...rows, uploaded]);
	const results = await listOfficialNews(1, 'ES', ['christmas']);
	for (const row of rows) {
		query.mockResolvedValueOnce([row]);
		const bytes = await getPublicNewsImage(row.id, ['christmas']);
		expect(bytes).toBeDefined();
		expect(createHash('sha256').update(bytes!).digest('hex')).toBe(results[row.id - 1].imageVersion);
		expect(results[row.id - 1]).not.toHaveProperty('slug');
	}
	expect(results[0].imageVersion).not.toBe(results[1].imageVersion);
	expect(results[2].imageVersion).toBe('custom');
	query.mockResolvedValueOnce([uploaded]);
	expect(await getPublicNewsImage(3, ['christmas'])).toBe(uploaded.image);
	query.mockResolvedValueOnce([{ ...rows[0], slug: 'other' }]);
	expect(await getPublicNewsImage(4, ['christmas'])).toBeUndefined();
});
