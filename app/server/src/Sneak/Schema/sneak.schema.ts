import { SNEAK_MAX_TICKS } from '@dinorpg/core/models/sneak/sneakLevel.js';
import { z } from 'zod';

export const sneakParamsSchema = z.object({
	id: z.coerce.number().int().positive()
});

export const sneakStartBodySchema = z.object({
	sneak: z.string().min(1).max(20)
});

const step = z.number().int().min(-1).max(1);

/** The steps played since the last checkpoint, and the tick at which the client stopped. */
export const sneakReportBodySchema = z.object({
	tick: z.number().int().min(0).max(SNEAK_MAX_TICKS),
	moves: z.array(z.object({ dx: step, dy: step, tick: z.number().int().min(0).max(SNEAK_MAX_TICKS) })).max(20_000),
	autoReequip: z.boolean().optional()
});

export type SneakParams = z.infer<typeof sneakParamsSchema>;
export type SneakStartBody = z.infer<typeof sneakStartBodySchema>;
export type SneakReportBody = z.infer<typeof sneakReportBodySchema>;
