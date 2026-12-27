import type { RuntimeDialogPhase } from '@dinorpg/core/models/dialogs/dialogRuntime.js';
import { expect, it } from 'vitest';
import { clinicRecoveryPhase } from '../../src/Clinic/Service/clinicRecovery.js';

const start = new Date('2026-01-01T12:00:00Z');
const ready = new Date('2026-01-31T12:00:00Z');

it.each(['ope', 'oui'])('Anna explains recovery before %s without triggering surgery', id => {
	const phase = {
		id,
		next: ['oui', 'non'],
		effects: [{ type: 'clinicSurgery' }]
	} as RuntimeDialogPhase;
	expect(clinicRecoveryPhase(phase, undefined, start)).toBe(phase);
	expect(clinicRecoveryPhase(phase, start, new Date(ready.getTime() - 1))).toMatchObject({
		text: 'npc.clinic.dialog.services.surgeryRecovery',
		next: [],
		special: [],
		effects: []
	});
	expect(clinicRecoveryPhase(phase, start, ready)).toBe(phase);
	expect(phase.effects).toHaveLength(1);
});
