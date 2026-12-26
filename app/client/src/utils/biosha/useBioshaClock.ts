import { computed, type MaybeRefOrGetter, onBeforeUnmount, onMounted, ref, toValue } from 'vue';

/** Hours, minutes and seconds left. The hours go over 24, so that the event reads «47:59:59». */
export function clockText(milliseconds: number): string {
	const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
	return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
		.map(part => String(part).padStart(2, '0'))
		.join(':');
}

/** Time left until a moment, updated every second. */
export function useBioshaClock(end: MaybeRefOrGetter<string | Date | null | undefined>) {
	const now = ref(Date.now());
	let timer: ReturnType<typeof setInterval> | undefined;
	onMounted(() => (timer = setInterval(() => (now.value = Date.now()), 1000)));
	onBeforeUnmount(() => clearInterval(timer));

	const left = computed(() => {
		const moment = toValue(end);
		return moment ? Math.max(0, new Date(moment).getTime() - now.value) : 0;
	});
	return { left, text: computed(() => clockText(left.value)) };
}
