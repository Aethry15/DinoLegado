import type { DialogPhaseResponse } from '@dinorpg/core/models/dialogs/dialogResponse.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	assertDialogProof,
	createDialogProof,
	type DialogStep,
	signDialogPhase
} from '../../src/Dialog/Service/dialogProof.js';

vi.mock('../../src/context.js', () => ({ GLOBAL: { config: { secrets: { jwt: 'unit-test-secret' } } } }));

const owner = { userId: 'user-1', dinozId: 7 };
const step: DialogStep = { ...owner, kind: 'link', dialogId: 'caush_sofia', phaseId: 'niveau', linkId: 'yes' };
const phase = {
	dialogId: 'caush_sofia',
	phaseId: 'niveau',
	links: [{ id: 'yes', text: '', confirm: true }],
	actions: {}
} as unknown as DialogPhaseResponse;

afterEach(() => void vi.useRealTimers());

describe('pasos de una conversación', () => {
	it('acepta la respuesta que el servidor ofreció', () => {
		const [link] = signDialogPhase(phase, owner).links;
		expect(() => assertDialogProof(step, link!.sequenceProof)).not.toThrow();
	});

	it.each<[string, Partial<DialogStep>]>([
		['otra cuenta', { userId: 'user-2' }],
		['otro dinoz', { dinozId: 8 }],
		['otra conversación', { dialogId: 'bao_bob' }],
		['otra fase', { phaseId: 'ether' }],
		['otra respuesta', { linkId: 'newskill' }],
		['una pelea', { kind: 'fight' }]
	])('no sirve para %s', (_, change) => {
		expect(() => assertDialogProof({ ...step, ...change }, createDialogProof(step))).toThrow('dialogNotAvailable');
	});

	it('rechaza una petición sin ella, inventada o vencida', () => {
		vi.useFakeTimers();
		const proof = createDialogProof(step);
		for (const wrong of [undefined, '', 'x', `${Date.now() + 1000}.${'A'.repeat(43)}`])
			expect(() => assertDialogProof(step, wrong)).toThrow('dialogNotAvailable');
		vi.advanceTimersByTime(25 * 60 * 60_000);
		expect(() => assertDialogProof(step, proof)).toThrow('dialogNotAvailable');
	});

	it('solo entrega la de la pelea cuando la fase empieza una', () => {
		expect(signDialogPhase(phase, owner).actions.fightProof).toBeUndefined();
		// The player arrives through a link: its data must not end up in the proof of the fight.
		const fight = signDialogPhase({ ...phase, phaseId: 'fight', actions: { startFight: 'fight' } }, step);
		const started: DialogStep = { ...owner, kind: 'fight', dialogId: 'caush_sofia', phaseId: 'fight' };
		expect(() => assertDialogProof(started, fight.actions.fightProof)).not.toThrow();
	});

	it('no toca las conversaciones que ya firman sus propias respuestas', () => {
		const guard = { ...phase, dialogId: 'monisl_vegeguard' };
		expect(signDialogPhase(guard, owner)).toBe(guard);
	});
});
