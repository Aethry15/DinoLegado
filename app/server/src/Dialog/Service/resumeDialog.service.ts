import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { dialogIdParamsSchema, dialogPhaseBodySchema, dialogQuerySchema } from '../Schema/dialog.schema.js';
import { isRecordedFightReturn, resumeDialogPhase } from './dialog.service.js';
import { assertDialogProof, signDialogPhase } from './dialogProof.js';

type ResumeDialogRequest = FastifyRequest<{
	Params: z.infer<typeof dialogIdParamsSchema>;
	Querystring: z.infer<typeof dialogQuerySchema>;
	Body: z.infer<typeof dialogPhaseBodySchema>;
}>;

export async function resumeDialogHandler(req: ResumeDialogRequest, reply: FastifyReply) {
	const step = {
		userId: req.user.id,
		dinozId: req.query.dinozId,
		dialogId: req.params.dialogId,
		phaseId: req.body.phaseId
	};
	// Only a conversation whose victory is written in the account can be resumed without the proof of the fight.
	if (!isRecordedFightReturn(step.dialogId, step.phaseId)) {
		assertDialogProof({ kind: 'afterFight', ...step }, req.body.sequenceProof);
	}
	const result = await resumeDialogPhase(step);
	return reply.send(signDialogPhase(result, step));
}
