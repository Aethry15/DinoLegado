import type { BioshaResponse } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { onBeforeUnmount, onMounted, ref } from 'vue';

import { BioshaService } from '../../services/biosha.service';

/** The whole server takes life off him, so the bar is asked for again while the page is on screen. */
const REFRESH_MS = 30_000;

export function useBiosha(onError: (error: unknown) => void, dinozId?: () => number) {
	const state = ref<BioshaResponse>();
	const loaded = ref(false);
	let timer: ReturnType<typeof setInterval> | undefined;
	let request = 0;

	async function refresh() {
		const current = ++request;
		const answer = await BioshaService.get(dinozId?.());
		// An older answer never replaces a newer one.
		if (current === request) state.value = answer;
	}

	onMounted(async () => {
		try {
			await refresh();
		} catch (error) {
			onError(error);
		} finally {
			loaded.value = true;
		}
		timer = setInterval(() => {
			if (document.hidden || state.value?.event?.status !== 'active') return;
			// The next try comes soon: a failure in the background is not worth a warning.
			refresh().catch(() => undefined);
		}, REFRESH_MS);
	});
	onBeforeUnmount(() => {
		request++;
		clearInterval(timer);
	});
	return { state, loaded, refresh };
}
