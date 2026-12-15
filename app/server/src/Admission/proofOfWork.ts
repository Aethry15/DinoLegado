import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * Registration challenge served by the game itself (ALTCHA-style proof of work).
 *
 * Players in Spain cannot reach Cloudflare while operators block its addresses, so the
 * registration form must not load Turnstile from challenges.cloudflare.com. The server
 * signs a puzzle (SHA-256 of salt + secret number), the browser searches the number,
 * and the server checks the signature, the expiry and that each puzzle is used once.
 * No third party sees the player.
 */
export type ProofOfWorkChallenge = {
	algorithm: 'SHA-256';
	challenge: string;
	salt: string;
	signature: string;
	maxNumber: number;
};

export type ProofOfWork = {
	issue: () => ProofOfWorkChallenge;
	verify: (payload: string, ip?: string) => Promise<boolean>;
};

export type ProofOfWorkOptions = {
	/** HMAC key, 32 bytes, kept on the server. */
	key: Uint8Array;
	/** Search space; the browser tries half of it on average (default 100 000). */
	maxNumber?: number;
	/** How long a puzzle can be solved and sent (default 10 minutes). */
	ttlMs?: number;
	now?: () => number;
};

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

function sameHex(a: string, b: string) {
	if (!/^[a-f0-9]{64}$/u.test(a) || !/^[a-f0-9]{64}$/u.test(b)) return false;
	return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function createProofOfWork(options: ProofOfWorkOptions): ProofOfWork {
	const { key, maxNumber = 100_000, ttlMs = 10 * 60 * 1000, now = Date.now } = options;
	if (key.byteLength !== 32) throw new Error('Proof of work key must have 32 bytes');
	if (!Number.isSafeInteger(maxNumber) || maxNumber < 1_000 || maxNumber > 10_000_000)
		throw new Error('Invalid proof of work difficulty');
	if (!Number.isSafeInteger(ttlMs) || ttlMs < 30_000 || ttlMs > 60 * 60 * 1000)
		throw new Error('Invalid proof of work lifetime');
	const sign = (challenge: string) => createHmac('sha256', key).update(challenge).digest('hex');
	/** Solved puzzles until they expire: a solution cannot be sent twice. */
	const used = new Map<string, number>();
	const forgetExpired = () => {
		const current = now();
		for (const [signature, expires] of used) if (expires <= current) used.delete(signature);
	};

	return {
		issue() {
			const expires = now() + ttlMs;
			const salt = `${randomBytes(12).toString('hex')}?expires=${expires}`;
			const challenge = sha256(salt + randomInt(0, maxNumber + 1));
			return { algorithm: 'SHA-256', challenge, salt, signature: sign(challenge), maxNumber };
		},
		async verify(payload) {
			if (payload.length > 2048) return false;
			let solution: unknown;
			try {
				solution = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
			} catch {
				return false;
			}
			if (typeof solution !== 'object' || solution === null) return false;
			const { algorithm, challenge, number, salt, signature } = solution as Record<string, unknown>;
			if (
				algorithm !== 'SHA-256' ||
				typeof challenge !== 'string' ||
				typeof salt !== 'string' ||
				typeof signature !== 'string' ||
				!Number.isSafeInteger(number) ||
				(number as number) < 0 ||
				(number as number) > maxNumber
			)
				return false;
			const expires = Number(/^[a-f0-9]{24}\?expires=(\d{1,15})$/u.exec(salt)?.[1]);
			if (!Number.isSafeInteger(expires) || expires <= now() || expires > now() + ttlMs) return false;
			if (!sameHex(sign(challenge), signature) || !sameHex(sha256(salt + number), challenge)) return false;
			forgetExpired();
			if (used.has(signature)) return false;
			used.set(signature, expires);
			return true;
		}
	};
}

/**
 * Proof of work keyed by ADMISSION_POW_KEY (64 hexadecimal characters), so the private
 * launcher only has to pass `proofOfWork: proofOfWorkFromEnv()` instead of Turnstile.
 */
export function proofOfWorkFromEnv(env: NodeJS.ProcessEnv = process.env): ProofOfWork {
	const key = env.ADMISSION_POW_KEY ?? '';
	if (!/^[a-f0-9]{64}$/iu.test(key)) throw new Error('ADMISSION_POW_KEY must be 64 hexadecimal characters');
	return createProofOfWork({ key: Buffer.from(key, 'hex') });
}

/** Keep the official admission attempt limits. A restart invalidates outstanding puzzles
 * together with their in-memory replay cache. The key never leaves this process. */
export function createOfficialProofOfWork(now: () => number = Date.now): ProofOfWork {
	const proof = createProofOfWork({ key: randomBytes(32), now });
	const attempts = new Map<string, { count: number; until: number }>();
	const recent = new Map<string, number>();
	return {
		issue: proof.issue,
		async verify(payload, ip) {
			if (!ip || !payload || payload.length > 2048) return false;
			const time = now();
			for (const [address, entry] of attempts) if (entry.until <= time) attempts.delete(address);
			for (const [id, expiry] of recent) if (expiry <= time) recent.delete(id);
			const id = sha256(payload);
			if (recent.has(id) || recent.size >= 200) return false;
			const entry = attempts.get(ip) ?? { count: 0, until: time + 60_000 };
			if (entry.count >= 24) return false;
			entry.count++;
			attempts.set(ip, entry);
			recent.set(id, time + 300_000);
			return proof.verify(payload);
		}
	};
}
