import type { BioshaAttackResult, BioshaResponse } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';

import { api } from '../utils/http';

export const BioshaService = {
	/** With a Dinoz, the answer also says what its attack costs. */
	get(dinozId?: number): Promise<BioshaResponse> {
		return api.get<BioshaResponse>(dinozId ? `/biosha?dinozId=${dinozId}` : '/biosha');
	},
	attack(dinozId: number, potions: number): Promise<FightResult & { biosha: BioshaAttackResult }> {
		return api.post<FightResult & { biosha: BioshaAttackResult }>(`/biosha/fight/${dinozId}`, { potions });
	}
};
