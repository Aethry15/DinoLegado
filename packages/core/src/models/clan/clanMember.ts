/**
 * This file contains code derived from or adapted from:
 * Eternaltwin DinoRPG
 * Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/core/src/models/clan/clanMember.mts
 *
 * Copyright in the original contributions remains with the respective
 * authors and contributors.
 *
 * Modified by DinoRPG Remastered contributors on 2026-06-13.
 * See NOTICE.md and the Git history for provenance and modification details.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import type { UserToolTip } from '../user/userToolTip.js';

export interface ClanMember {
	id: number;
	clanId: number;
	dateJoin: Date;
	nickname: string | null;
	rights: string[];
	/** Named by the leader to help run the clan. */
	officer: boolean;
	donation: number;
	userId: string;
	/**
	 * Sent with the members list, only when the viewer belongs to the clan:
	 * the player had the game open in the last few minutes.
	 */
	online?: boolean;
	/**
	 * Damage dealt and life lost by the player's Dinoz in the current championship. Only sent with the
	 * members list, to the clan's own members, while a championship it takes part in is running.
	 */
	championship?: { dealt: number; lost: number };
	clan?: any;
	user?: any;
}

export type ClanMemberLite = Pick<ClanMember, 'id' | 'nickname' | 'rights'>;

export type UpdateClanMemberRequestBody = {
	clanMember: ClanMemberLite;
};

export type GetClanMemberResponse = (ClanMemberLite & Pick<ClanMember, 'officer'> & { user: UserToolTip }) | null;
