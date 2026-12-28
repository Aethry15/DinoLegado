import {
	BIOSHA_QUEUE_SIZE,
	type BioshaAttackResult,
	type BioshaResponse
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';

import { api } from '../utils/http';

export const BioshaService = {
	/** With a Dinoz, the answer also says what its attack costs. */
	get(dinozId?: number): Promise<BioshaResponse> {
		return api.get<BioshaResponse>(dinozId ? `/biosha?dinozId=${dinozId}` : '/biosha');
	},
	attack(dinozId: number, potions: number): Promise<FightResult & { biosha: BioshaAttackResult }> {
		return api.post<FightResult & { biosha: BioshaAttackResult }>(
			`/biosha/fight/${dinozId}`,
			{ potions },
			// The attacks of the server go one by one: the last of the queue waits more than the usual limit.
			{ timeout: (BIOSHA_QUEUE_SIZE + 30) * 1000, silent: true }
		);
	}
};
