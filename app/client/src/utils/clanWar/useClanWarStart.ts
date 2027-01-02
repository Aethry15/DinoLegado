import { computed, onBeforeUnmount, onMounted } from 'vue';

import { gameConfigStore } from '../../store/gameConfigStore';
import { useBioshaClock } from '../biosha/useBioshaClock';

/** The server takes up to a minute to open the war: it is asked for from its time until then. */
const OPENING_MS = 10_000;

/** When the clan war already announced starts, and the time left. There is no date once it has opened. */
export function useClanWarStart() {
	const config = gameConfigStore();
	const startAt = computed(() => config.clanWarStartAt);
	const { left } = useBioshaClock(startAt);
	let timer: ReturnType<typeof setInterval> | undefined;

	// It is only a reminder: if it fails, the next try comes soon.
	const refresh = () => void config.refreshClanWarStart().catch(() => undefined);

	onMounted(() => {
		timer = setInterval(() => {
			if (startAt.value && !left.value && !document.hidden) refresh();
		}, OPENING_MS);
	});
	onBeforeUnmount(() => clearInterval(timer));
	return { startAt, left, refresh };
}
