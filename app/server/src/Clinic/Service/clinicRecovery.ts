import { canStartClinicSurgeryAgain } from '@dinorpg/core/models/clinic/clinicSurgery.js';
import type { RuntimeDialogPhase } from '@dinorpg/core/models/dialogs/dialogRuntime.js';

export function clinicRecoveryPhase(phase: RuntimeDialogPhase, startedAt: Date | undefined, now: Date): RuntimeDialogPhase {
	if (canStartClinicSurgeryAgain(startedAt, now)) return phase;
	return {
		...phase,
		id: 'surgeryRecovery',
		text: 'npc.clinic.dialog.services.surgeryRecovery',
		next: [],
		effects: [],
		special: []
	};
}
