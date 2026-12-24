import type { FastifyReply, FastifyRequest } from 'fastify';

import { selectDialogLink } from './dialog.service.js';
import { assertDialogProof, signDialogPhase } from './dialogProof.js';

type SelectDialogLinkRequest = FastifyRequest<{
	Params: {
		dialogId: string;
		linkId: string;
	};
	Querystring: {
		dinozId: number;
	};
	Body: {
		phaseId: string;
		sequenceProof?: string;
	};
}>;

export async function selectDialogLinkHandler(req: SelectDialogLinkRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const step = {
		userId,
		dinozId: req.query.dinozId,
		dialogId: req.params.dialogId,
		phaseId: req.body.phaseId,
		linkId: req.params.linkId
	};
	assertDialogProof({ kind: 'link', ...step }, req.body.sequenceProof);
	const phase = await selectDialogLink({ ...step, sequenceProof: req.body.sequenceProof });
	return reply.status(200).send(signDialogPhase(phase, step));
}
