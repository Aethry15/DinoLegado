/**
 * Solves the registration puzzle served by the game itself (ALTCHA-style proof of work),
 * which replaces Cloudflare Turnstile so that players in Spain can register while
 * Cloudflare is blocked there. Nothing is loaded from a third party.
 */
export type ProofOfWorkChallenge = {
	algorithm: 'SHA-256';
	challenge: string;
	salt: string;
	signature: string;
	maxNumber: number;
};

const BATCH = 500;

async function sha256Hex(text: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Finds the number whose SHA-256(salt + number) is the challenge and returns the payload the
 * server expects (base64 JSON), or undefined when cancelled or not found.
 */
export async function solveProofOfWork(
	puzzle: ProofOfWorkChallenge,
	cancelled: () => boolean = () => false
): Promise<string | undefined> {
	if (puzzle.algorithm !== 'SHA-256' || !Number.isSafeInteger(puzzle.maxNumber) || puzzle.maxNumber < 0)
		return undefined;
	for (let start = 0; start <= puzzle.maxNumber; start += BATCH) {
		if (cancelled()) return undefined;
		const end = Math.min(puzzle.maxNumber, start + BATCH - 1);
		const numbers = Array.from({ length: end - start + 1 }, (_, i) => start + i);
		// Hashes run in batches: the browser stays responsive between them.
		const hashes = await Promise.all(numbers.map(n => sha256Hex(puzzle.salt + n)));
		const found = hashes.indexOf(puzzle.challenge);
		if (found >= 0) {
			const { algorithm, challenge, salt, signature } = puzzle;
			const solution = JSON.stringify({ algorithm, challenge, number: numbers[found], salt, signature });
			return btoa(solution);
		}
	}
	return undefined;
}
