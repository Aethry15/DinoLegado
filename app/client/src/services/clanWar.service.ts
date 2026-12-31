import type { ClanCastleWork } from '@dinorpg/core/models/clan/clanCastleWorks.js';
import type { ClanSpell } from '@dinorpg/core/models/clan/clanSpells.js';
import type { ClanWarView } from '@dinorpg/core/models/clan/clanWarView.js';

import { api } from '../utils/http';

export const ClanWarService = {
	async getWar(clanId: number): Promise<{ war: ClanWarView | null }> {
		return api.get<{ war: ClanWarView | null }>(`/clan-war/clan/${clanId}`);
	},
	async build(): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/castle', {});
	},
	async startWork(work: ClanCastleWork): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/works', { work });
	},
	async castSpell(spell: ClanSpell): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/spells', { spell });
	},
	async convertRecipe(): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/recipe', {});
	},
	async declare(clanId: number): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/declare', { clanId });
	},
	/** Asks a clan to become an ally, or accepts when it had asked first. */
	async askAlly(clanId: number): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/allies', { clanId });
	},
	/** Takes back a request, or turns one down. */
	async dropAlly(clanId: number): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/allies/drop', { clanId });
	},
	async repairAlly(dinozId: number, clanId: number): Promise<{ life: number }> {
		return api.post<{ life: number }>('/clan-war/allies/repair', { dinozId, clanId });
	},
	async addGuard(dinozId: number): Promise<ClanWarView> {
		return api.post<ClanWarView>('/clan-war/guards', { dinozId });
	},
	async removeGuard(dinozId: number): Promise<void> {
		await api.post('/clan-war/guards/leave', { dinozId });
	},
	async orderGuards(dinozIds: number[]): Promise<void> {
		await api.post('/clan-war/guards/order', { dinozIds });
	},
	async attack(dinozId: number, clanId: number): Promise<{ fightArchiveId: string }> {
		return api.post<{ fightArchiveId: string }>('/clan-war/attack', { dinozId, clanId });
	}
};
