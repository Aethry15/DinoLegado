/**
 * Keeps the profile's dojo simulations from slowing the whole game down. A simulation is free and unlimited for
 * players, but each one is a full fight computed on the server's single thread: while it runs, every other
 * request waits.
 */
export interface SimulationThrottleOptions {
	/** A viewer gets a new simulation at most this often; reloading sooner replays the one just shown. */
	cooldownMs: number;
	/** Length of the window of the server-wide limit. */
	windowMs: number;
	/** New simulations the whole server computes per window, whoever asks. */
	maxPerWindow: number;
	now?: () => number;
}

interface Entry<T> {
	profileId: string;
	at: number;
	value: Promise<T>;
}

export function createSimulationThrottle<T>({
	cooldownMs,
	windowMs,
	maxPerWindow,
	now = Date.now
}: SimulationThrottleOptions) {
	const byViewer = new Map<string, Entry<T>>();
	let computedAt: number[] = [];

	return {
		/**
		 * The viewer's simulation of that profile: the one they were just given while the cooldown lasts
		 * (also while it is still being computed), otherwise a new one from `compute`.
		 * `null` when no new simulation may be computed right now.
		 */
		run(viewerId: string, profileId: string, compute: () => Promise<T>): Promise<T> | null {
			const time = now();
			for (const [key, entry] of byViewer) {
				if (time - entry.at >= cooldownMs) byViewer.delete(key);
			}

			const last = byViewer.get(viewerId);
			if (last) return last.profileId === profileId ? last.value : null;

			computedAt = computedAt.filter(at => time - at < windowMs);
			if (computedAt.length >= maxPerWindow) return null;
			computedAt.push(time);

			const entry: Entry<T> = { profileId, at: time, value: compute() };
			byViewer.set(viewerId, entry);
			// A failed simulation is not kept: the next request tries again.
			entry.value.catch(() => {
				if (byViewer.get(viewerId) === entry) byViewer.delete(viewerId);
			});
			return entry.value;
		}
	};
}
