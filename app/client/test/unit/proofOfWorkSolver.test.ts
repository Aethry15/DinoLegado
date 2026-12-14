import { describe, expect, it } from 'vitest';

import { solveProofOfWork } from '../../src/utils/proofOfWorkSolver.js';

async function sha256Hex(text: string) {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

describe('registration puzzle solved in the browser (no Cloudflare)', () => {
	it('finds the number and returns the payload the server checks', async () => {
		const salt = 'a'.repeat(24) + '?expires=9999999999999';
		const puzzle = {
			algorithm: 'SHA-256' as const,
			challenge: await sha256Hex(salt + 1234),
			salt,
			signature: 'f'.repeat(64),
			maxNumber: 2_000
		};
		const payload = await solveProofOfWork(puzzle);
		expect(JSON.parse(atob(payload!))).toEqual({
			algorithm: 'SHA-256',
			challenge: puzzle.challenge,
			number: 1234,
			salt,
			signature: puzzle.signature
		});
	});

	it('stops when cancelled or when the puzzle has no solution', async () => {
		const salt = 'b'.repeat(24) + '?expires=1';
		const puzzle = {
			algorithm: 'SHA-256' as const,
			challenge: '0'.repeat(64),
			salt,
			signature: 'f'.repeat(64),
			maxNumber: 1_500
		};
		expect(await solveProofOfWork(puzzle)).toBeUndefined();
		expect(await solveProofOfWork(puzzle, () => true)).toBeUndefined();
	});
});
