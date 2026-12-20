import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { DinozState } from '../../../prisma/index.js';

/** Un Dino en la mina no puede hacer nada más hasta que acaba su jornada. */
export function assertNotMining(states: readonly (string | null | undefined)[]) {
	if (states.some(state => state === DinozState.mining)) {
		throw new ExpectedError('mine.dinozMining', { statusCode: 409 });
	}
}
