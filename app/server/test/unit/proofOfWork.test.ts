import { createHash, randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
	createOfficialProofOfWork,
	createProofOfWork,
	type ProofOfWorkChallenge,
	proofOfWorkFromEnv
} from '../../src/Admission/proofOfWork.js';

function solve(puzzle: ProofOfWorkChallenge, overrides: Record<string, unknown> = {}) {
	for (let n = 0; n <= puzzle.maxNumber; n++) {
		if (
			createHash('sha256')
				.update(puzzle.salt + n)
				.digest('hex') === puzzle.challenge
		) {
			const { algorithm, challenge, salt, signature } = puzzle;
			return Buffer.from(JSON.stringify({ algorithm, challenge, number: n, salt, signature, ...overrides })).toString(
				'base64'
			);
		}
	}
	throw new Error('no solution');
}

describe('registration proof of work (no Cloudflare)', () => {
	it('accepts a solved puzzle exactly once', async () => {
		const pow = createProofOfWork({ key: randomBytes(32), maxNumber: 2_000 });
		const payload = solve(pow.issue());
		expect(await pow.verify(payload)).toBe(true);
		expect(await pow.verify(payload)).toBe(false);
	});

	it('rejects a wrong number, a forged signature or a puzzle of another key', async () => {
		const pow = createProofOfWork({ key: randomBytes(32), maxNumber: 2_000 });
		const other = createProofOfWork({ key: randomBytes(32), maxNumber: 2_000 });
		const puzzle = pow.issue();
		const right = JSON.parse(Buffer.from(solve(puzzle), 'base64').toString());
		expect(await pow.verify(solve(puzzle, { number: (right.number + 1) % 2_001 }))).toBe(false);
		expect(await pow.verify(solve(puzzle, { signature: 'a'.repeat(64) }))).toBe(false);
		expect(await other.verify(solve(puzzle))).toBe(false);
		expect(await pow.verify('not base64 json')).toBe(false);
		expect(await pow.verify('x'.repeat(3_000))).toBe(false);
	});

	it('rejects an expired puzzle', async () => {
		let clock = 1_000_000;
		const pow = createProofOfWork({ key: randomBytes(32), maxNumber: 2_000, ttlMs: 60_000, now: () => clock });
		const payload = solve(pow.issue());
		clock += 60_001;
		expect(await pow.verify(payload)).toBe(false);
	});

	it('cannot extend the expiry written in the signed salt', async () => {
		const pow = createProofOfWork({ key: randomBytes(32), maxNumber: 2_000 });
		const puzzle = pow.issue();
		// An attacker writes a later expiry, builds the matching puzzle and reuses a real signature.
		const salt = puzzle.salt.replace(/expires=\d+/u, `expires=${Date.now() + 9 * 60 * 1000}`);
		const challenge = createHash('sha256')
			.update(salt + 5)
			.digest('hex');
		expect(await pow.verify(solve({ ...puzzle, salt, challenge }))).toBe(false);
	});

	it('reads its key from ADMISSION_POW_KEY and refuses a weak one', () => {
		expect(() => proofOfWorkFromEnv({ ADMISSION_POW_KEY: 'abc' })).toThrow();
		expect(proofOfWorkFromEnv({ ADMISSION_POW_KEY: randomBytes(32).toString('hex') }).issue().maxNumber).toBe(100_000);
	});
});

describe('official registration challenge', () => {
	it('requires an address, limits attempts per IP and rejects replays across addresses and restarts', async () => {
		let time = 1_000_000;
		const service = createOfficialProofOfWork(() => time);
		const token = solve(service.issue());
		expect(await service.verify(token)).toBe(false);
		for (let n = 0; n < 24; n++) expect(await service.verify(String(n), '192.0.2.1')).toBe(false);
		expect(await service.verify(token, '192.0.2.1')).toBe(false);
		expect(await service.verify(token, '192.0.2.2')).toBe(true);
		time += 300_001;
		expect(await service.verify(token, '192.0.2.1')).toBe(false);
		expect(await createOfficialProofOfWork(() => time).verify(token, '192.0.2.1')).toBe(false);
		expect(await service.verify(solve(service.issue()), '192.0.2.1')).toBe(true);
	});
});
