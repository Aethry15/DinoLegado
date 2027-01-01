import { prisma } from '../../prisma.js';

export async function getDojoRanking(page: number) {
	const pageSize = 20;

	const rank = await prisma.ranking.findMany({
		select: {
			dojo: true,
			user: {
				select: {
					id: true,
					name: true,
					dojo: { select: { id: true } }
				}
			}
		},
		orderBy: [{ dojo: 'desc' }, { user: { name: 'asc' } }],
		take: pageSize,
		skip: (page - 1) * pageSize
	});
	// Los duelos se cuentan aparte, solo los de esta página. Pedidos junto con la clasificación, la base de datos
	// prepara los de todos los jugadores antes de quedarse con 20.
	const duels = await prisma.dojoChallengeHistory.groupBy({
		by: ['dojoId', 'victory'],
		where: { dojoId: { in: rank.flatMap(p => p.user?.dojo?.id ?? []) } },
		_count: true
	});

	return rank.map(p => {
		const own = duels.filter(duel => duel.dojoId === p.user?.dojo?.id);
		const victory = own.find(duel => duel.victory)?._count ?? 0;
		const totalMatch = own.reduce((total, duel) => total + duel._count, 0);

		const worthRatio = totalMatch > 0 ? victory / totalMatch : 0;

		return {
			dojo: p.dojo,
			user: {
				id: p.user?.id,
				name: p.user?.name,
				worth: Math.trunc(worthRatio * 10000) / 100
			}
		};
	});
}
