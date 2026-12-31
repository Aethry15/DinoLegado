import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cpus, freemem, loadavg, totalmem } from 'node:os';
import { setTimeout as pause } from 'node:timers/promises';

let last: { at: number; idle: number; total: number; busy: number } | undefined;
export function capacity(load: number, busy: number, free: number) {
	if (load >= 0.35 || busy >= 0.35 || free < 0.2) return 1;
	if (load >= 0.2 || busy >= 0.2 || free < 0.3) return 2;
	return 3;
}
function available() {
	if (process.platform === 'linux') {
		try {
			const match = readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)/);
			if (match) return Number(match[1]) * 1024;
		} catch {
			/* Fall back to unused memory. */
		}
	}
	return freemem();
}
export function budget() {
	const now = Date.now();
	if (!last || now - last.at >= 1000) {
		const cores = cpus();
		const idle = cores.reduce((s, c) => s + c.times.idle, 0);
		const total = cores.reduce((s, c) => s + Object.values(c.times).reduce((a, b) => a + b, 0), 0);
		const load = loadavg()[0] / Math.max(1, cores.length);
		const usage = last && total > last.total ? 1 - (idle - last.idle) / (total - last.total) : load;
		last = { at: now, idle, total, busy: capacity(load, usage, available() / totalmem()) };
	}
	return last.busy;
}
export const resources = { budget };
let active = 0;
export function spareSlot() {
	return !active && !waiting && resources.budget() >= 2;
}
let waiting = 0;
// All messages share two slots. A background job yields at every batch boundary.
export async function limited<T>(run: () => Promise<T>, signal: AbortSignal, background: boolean) {
	waiting++;
	try {
		for (;;) {
			signal.throwIfAborted();
			const level = resources.budget();
			if (background && (level !== 3 || active || waiting > 1)) throw new Error('Defer translation');
			if (active < (level === 1 ? 1 : 2)) break;
			await pause(60, undefined, { signal });
		}
		active++;
	} finally {
		waiting--;
	}
	try {
		return await run();
	} finally {
		active--;
	}
}

// Bound memory independently of the number of forum posts. Never store original paragraphs.
const cache = new Map<string, { value: string; expires: number }>();
export function segmentKey(messageId: number, source: string, target: string, text: string) {
	return createHash('sha256')
		.update(JSON.stringify([messageId, source, target, text]))
		.digest('hex');
}
export function lookup(key: string) {
	const hit = cache.get(key);
	if (hit && hit.expires > Date.now()) return hit.value;
	cache.delete(key);
	return undefined;
}
export function remember(key: string, value: string) {
	if (value.length > 2048) return;
	if (cache.size >= 1024) cache.delete(cache.keys().next().value!);
	cache.set(key, { value, expires: Date.now() + 6 * 3600000 });
}
