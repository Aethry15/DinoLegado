import { z } from 'zod';

const predictionId = z.number().int().positive().max(2147483647);
export const predictionBody = z.strictObject({
	matchId: predictionId,
	clanId: predictionId,
	acceptedCost: z.number().int().nonnegative().optional()
});
export const predictionClaimBody = z.strictObject({ matchId: predictionId });

export const convertTreasureTicketsBodySchema = z.object({
	quantity: z.number().int().positive(),
	operationId: z.uuid()
});

export const claimBankSavingParamsSchema = z.object({
	id: z.string().uuid()
});

export const dojoBetBody = z.strictObject({ matchId: predictionId, pickLeft: z.boolean() });
