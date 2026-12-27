import { CLAN_CASTLE_WORKS } from '@dinorpg/core/models/clan/clanCastleWorks.js';
import { z } from 'zod';

const id = z.number().int().positive();

export const clanWarDinozSchema = z.object({ dinozId: id });

export const clanWarRivalSchema = z.object({ clanId: id });

export const clanWarAttackSchema = z.object({ dinozId: id, clanId: id });

export const clanWarGuardOrderSchema = z.object({ dinozIds: z.array(id) });

export const clanCastleWorkSchema = z.object({ work: z.enum(CLAN_CASTLE_WORKS) });

export const createClanWarSeasonSchema = z.object({ startAt: z.coerce.date() });
