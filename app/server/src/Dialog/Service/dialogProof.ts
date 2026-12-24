import { createHmac, timingSafeEqual } from 'node:crypto';

import { isMbeginJourneyDialog } from '@dinorpg/core/models/dialogs/data/mbeginJourney.dialog.js';
import { MBEGIN_OFFER_DIALOG_ID } from '@dinorpg/core/models/dialogs/data/mbeginOffer.dialog.js';
import { MONISL_VEGETOX_GUARD } from '@dinorpg/core/models/dialogs/data/monislGuards.dialog.js';
import { isMonislPeaceDialog } from '@dinorpg/core/models/dialogs/data/monislPeace.dialog.js';
import { isMonislResearchDialog } from '@dinorpg/core/models/dialogs/data/monislResearch.dialog.js';
import { isMonislWarDialog } from '@dinorpg/core/models/dialogs/data/monislWar.dialog.js';
import type { DialogPhaseResponse } from '@dinorpg/core/models/dialogs/dialogResponse.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { GLOBAL } from '../../context.js';

/** Long enough to leave a conversation open for a while and come back to it. */
const PROOF_TTL_MS = 24 * 60 * 60_000;

/**
 * A step the server offered to a player: an answer of a phase, the fight a phase starts or the
 * phase that follows a won fight. The browser sends the proof back, so nobody can ask for a phase
 * the conversation never showed them.
 */
export type DialogStep = {
	kind: 'link' | 'fight' | 'afterFight';
	userId: string;
	dinozId: number;
	dialogId: string;
	phaseId: string;
	linkId?: string;
};

function sign(step: DialogStep, expiresAt: number): string {
	const payload = JSON.stringify([
		'dialog-step-v1',
		step.kind,
		step.userId,
		step.dinozId,
		step.dialogId,
		step.phaseId,
		step.linkId ?? null,
		expiresAt
	]);
	return createHmac('sha256', GLOBAL.config.secrets.jwt).update(payload).digest('base64url');
}

export function createDialogProof(step: DialogStep): string {
	const expiresAt = Date.now() + PROOF_TTL_MS;
	return `${expiresAt}.${sign(step, expiresAt)}`;
}

export function assertDialogProof(step: DialogStep, proof: string | undefined): void {
	if (hasOwnProof(step.dialogId)) return;
	const match = proof?.match(/^(\d{13})\.([A-Za-z0-9_-]{43})$/);
	const expiresAt = Number(match?.[1]);
	if (
		!match ||
		expiresAt <= Date.now() ||
		!timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(step, expiresAt)))
	) {
		throw new ExpectedError('dialogNotAvailable');
	}
}

/** These conversations already sign and check their own answers. */
function hasOwnProof(dialogId: string): boolean {
	return (
		dialogId === MONISL_VEGETOX_GUARD ||
		dialogId === MBEGIN_OFFER_DIALOG_ID ||
		isMbeginJourneyDialog(dialogId) ||
		isMonislResearchDialog(dialogId) ||
		isMonislWarDialog(dialogId) ||
		isMonislPeaceDialog(dialogId)
	);
}

/** Adds the proofs of everything this phase offers to the player. */
export function signDialogPhase(
	response: DialogPhaseResponse,
	owner: Pick<DialogStep, 'userId' | 'dinozId'>
): DialogPhaseResponse {
	const { dialogId, phaseId, links, actions } = response;
	if (hasOwnProof(dialogId)) return response;
	const step = { userId: owner.userId, dinozId: owner.dinozId, dialogId, phaseId };
	return {
		...response,
		links: links.map(link => ({
			...link,
			sequenceProof: createDialogProof({ ...step, kind: 'link', linkId: link.id })
		})),
		actions: actions.startFight ? { ...actions, fightProof: createDialogProof({ ...step, kind: 'fight' }) } : actions
	};
}
