import { afterAll, vi } from 'vitest';

import { prisma } from '../src/prisma.js';
import { assertTestDatabase } from './helpers/assert-test-database.js';

/**
 * Vérification exécutée AVANT les tests
 * d'intégration.
 *
 * Aucun test d'intégration n'a le droit de
 * fonctionner sur une autre base que
 * dinorpg_test.
 */
await assertTestDatabase();

// Otherwise the suites that fight twice in a row would only fail in December. Its own suite unmocks it.
vi.mock(import('../src/Events/Service/christmasFightPace.service.js'), async original => ({
	...(await original()),
	atChristmasPace: (_userId, _readPlace, _operationId, fight) => fight()
}));

afterAll(async () => {
	await prisma.$disconnect();
});
