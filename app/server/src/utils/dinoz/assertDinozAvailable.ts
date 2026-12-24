import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { DinozState } from '../../../../prisma/index.js';
import { assertNotMining } from '../../Mine/mineGuard.js';

/** Un Dino en venta, congelado, en la mina, en la clínica o descansando no puede hacer nada más. */
export function assertDinozAvailable(state: string | null | undefined) {
	assertNotMining([state]);
	if (state === DinozState.selling) throw new ExpectedError('isSelling', { statusCode: 409 });
	if (state) throw new ExpectedError('dinozGroupUnavailable', { statusCode: 409 });
}
