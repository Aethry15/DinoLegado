import { CLAN_CASTLE_MAX_GUARDS } from '@dinorpg/core/models/clan/clanWar.js';
import { z } from 'zod';

const id = z.number().int().positive();

export const clanWarDinozSchema = z.object({ dinozId: id });

export const clanWarRivalSchema = z.object({ clanId: id });

export const clanWarAttackSchema = z.object({ dinozId: id, clanId: id });

export const clanWarGuardOrderSchema = z.object({ dinozIds: z.array(id).max(CLAN_CASTLE_MAX_GUARDS) });

export const createClanWarSeasonSchema = z.object({ startAt: z.coerce.date() });
