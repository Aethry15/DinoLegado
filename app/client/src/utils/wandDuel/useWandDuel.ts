import type { WandDuelClock, WandDuelResponse } from '@dinorpg/core/models/wandDuel/wandDuel.js';
import type { AxiosRequestConfig } from 'axios';
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';

import { WandDuelService } from '../../services/wandDuel.service';

/** What every page knows of the duel. */
export const wandDuelClock = shallowRef<WandDuelClock>({ startAt: null, endAt: null, wand: null });

export async function refreshWandDuelClock() {
	wandDuelClock.value = await WandDuelService.clock();
}

const CLOCK_MS = 60_000;
/** The server takes up to a minute to open the duel: it is asked for more often from its time until then. */
const OPENING_MS = 10_000;
let clocks = 0;
let askedAt = 0;
let clockTimer: ReturnType<typeof setInterval> | undefined;

// It is only a reminder: if it fails, the next try comes soon.
function askForClock() {
	askedAt = Date.now();
	refreshWandDuelClock().catch(() => undefined);
}

function isOpening() {
	const { startAt } = wandDuelClock.value;
	return !!startAt && Date.now() >= new Date(startAt).getTime();
}

/** Keeps the clock of the duel up to date while something on the page shows it. All of them share the same questions. */
export function useWandDuelClock() {
	onMounted(() => {
		if (clocks++) return;
		askForClock();
		clockTimer = setInterval(() => {
			if (!document.hidden && (isOpening() || Date.now() - askedAt >= CLOCK_MS)) askForClock();
		}, OPENING_MS);
	});
	onBeforeUnmount(() => {
		if (!--clocks) clearInterval(clockTimer);
	});
	return wandDuelClock;
}

/** The whole server wears the shield down, so it is asked for again while it is on screen. */
const REFRESH_MS = 30_000;

export function useWandDuel(onError: (error: unknown) => void) {
	const state = ref<WandDuelResponse>();
	const loaded = ref(false);
	let timer: ReturnType<typeof setInterval> | undefined;

	const refresh = async (config?: AxiosRequestConfig) => {
		state.value = await WandDuelService.get(config);
	};
	onMounted(async () => {
		try {
			await refresh();
		} catch (error) {
			onError(error);
		} finally {
			loaded.value = true;
		}
		timer = setInterval(() => {
			if (document.hidden || state.value?.duel?.status !== 'active') return;
			// The next try comes soon: a failure in the background is not worth a warning.
			refresh({ silent: true }).catch(() => undefined);
		}, REFRESH_MS);
	});
	onBeforeUnmount(() => clearInterval(timer));
	return { state, loaded };
}
