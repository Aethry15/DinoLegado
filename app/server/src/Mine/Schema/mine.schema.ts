import { z } from 'zod';

export const mineStartBodySchema = z.object({
	zone: z.enum(['dinoland', 'jungle', 'iles', 'gtc', 'steppe', 'nimbao', 'caush'])
});

export type MineStartInput = z.infer<typeof mineStartBodySchema>;

export const mineLeaveBodySchema = z.object({
	leaving: z.boolean()
});

export type MineLeaveInput = z.infer<typeof mineLeaveBodySchema>;
