import { expect, it, vi } from 'vitest';
import { interdojoClosing } from '../../src/News/Service/interdojoClosing.js';

const id = 'c2157656-2d0c-44c9-b20c-7727463de7e5';
const finalId = 'c2157656-2d0c-44c9-b20c-7727463de7e6';

function fixture(result: boolean, steps = '[{}]') {
	const team = vi.fn().mockResolvedValue({
		representative: { id: 3 },
		dinoz: [
			{ id: 1, name: 'Sol', raceId: 17 },
			{ id: 2, name: 'Luna', raceId: 1 },
			{ id: 3, name: 'Estrella', raceId: 25 }
		]
	});
	const tx = {
		fightArchive: {
			findFirst: vi
				.fn()
				.mockResolvedValue({
					id: finalId,
					result,
					steps,
					seed: 'fight',
					leftUser: { name: 'Norte' },
					rightUser: { name: 'Sur' },
					tournamentTeamLeftId: 'left',
					tournamentTeamRightId: 'right'
				}),
			findMany: vi.fn().mockResolvedValue([
				{ result: true, leftUser: { name: 'Norte' }, rightUser: { name: 'Este' } },
				{ result: false, leftUser: { name: 'Oeste' }, rightUser: { name: 'Sur' } }
			])
		},
		tournamentTeam: { findFirst: team }
	};
	return tx;
}
it.each([true, false])('uses the actual finalists and winning team in all languages (left wins %s)', async result => {
	const tx = fixture(result);
	const article = await interdojoClosing(tx as unknown as Parameters<typeof interdojoClosing>[0], id);
	expect(tx.fightArchive.findFirst).toHaveBeenCalledWith(
		expect.objectContaining({ where: { tournamentId: id, tournamentStep: 14 } })
	);
	expect(tx.fightArchive.findMany).toHaveBeenCalledWith(
		expect.objectContaining({ where: { tournamentId: id, tournamentStep: 13 } })
	);
	expect(tx.tournamentTeam.findFirst).toHaveBeenCalledWith(
		expect.objectContaining({ where: { id: result ? 'left' : 'right', tournamentId: id } })
	);
	for (const lang of ['ES', 'EN', 'FR', 'DE'] as const) {
		const [title, body] = article!(lang);
		expect(title).toContain(result ? 'Norte' : 'Sur');
		for (const n of ['Norte', 'Sur', 'Este', 'Oeste', 'Sol', 'Luna', 'Estrella']) expect(body).toContain(n);
		expect(body.indexOf('Estrella')).toBeLessThan(body.indexOf('Sol'));
		expect(body).toContain('/dojo/share/' + finalId);
		expect(body).not.toContain('???');
		if (lang === 'ES') expect(body).toContain('Estrella — Tufufu');
	}
});
it.each(['[]', 'invalid'])('omits the link for an unusable archive (%s)', async steps => {
	const tx = fixture(true, steps);
	const article = await interdojoClosing(tx as unknown as Parameters<typeof interdojoClosing>[0], id);
	expect(article!('ES')[1]).not.toContain('/dojo/share/');
});
it('keeps the general announcement if no final was played', async () => {
	const tx = fixture(true);
	tx.fightArchive.findFirst.mockResolvedValue(null);
	expect(await interdojoClosing(tx as unknown as Parameters<typeof interdojoClosing>[0], id)).toBeUndefined();
});
