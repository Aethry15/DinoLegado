/** La clasificación del dojo enseña de cada jugador su porcentaje de duelos ganados, contados solo los suyos. */
import { beforeEach, expect, it } from 'vitest';

import { prisma } from '../../src/prisma.js';
import { getDojoRanking } from '../../src/Ranking/Controller/getDojoRanking.controller.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(cleanDatabase);

async function fighter(name: string, points: number, duels?: boolean[]) {
	const user = await createTestUser({ name });
	await prisma.ranking.update({ where: { userId: user.id }, data: { dojo: points } });
	if (!duels) return;
	const dojo = await prisma.dojo.create({ data: { userId: user.id } });
	await prisma.dojoChallengeHistory.createMany({
		data: duels.map(victory => ({
			dojoId: dojo.id,
			myDinozId: 1,
			opponentId: 2,
			challenge: 'quick',
			victory,
			achieved: victory
		}))
	});
}

const shown = async (page: number) =>
	(await getDojoRanking(page)).map(({ dojo, user }) => [user.name, dojo, user.worth]);

it('ordena por puntos y nombre, con el porcentaje de victorias de cada uno', async () => {
	await fighter('Zoe', 50, [true, true, false]);
	await fighter('Ana', 50, [false, true, false]);
	await fighter('Campeona', 90, [true, true]);
	await fighter('Novato', 10, []);
	await fighter('SinDojo', 5);
	await fighter('Perdedor', 7, [false]);
	expect(await shown(1)).toEqual([
		['Campeona', 90, 100],
		['Ana', 50, 33.33],
		['Zoe', 50, 66.66],
		['Novato', 10, 0],
		['Perdedor', 7, 0],
		['SinDojo', 5, 0]
	]);
});

it('va de veinte en veinte', async () => {
	for (let i = 1; i <= 21; i += 1) await fighter(`Jugador ${i}`, 100 - i, [i % 2 === 0]);
	expect(await shown(1)).toHaveLength(20);
	expect(await shown(2)).toEqual([['Jugador 21', 79, 0]]);
	expect(await shown(3)).toEqual([]);
});
