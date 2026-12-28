<template>
	<span class="clinic-portrait" role="img" :aria-label="$t('clinicTreatment.surgeryWaiting', { time: remaining })">
		<span class="sphere" />
	</span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { getClinicTreatmentCountdown } from '../../utils/clinicTreatmentCountdown';

const props = defineProps<{ readyAt: string; refreshAccount?: boolean }>();
const emit = defineEmits<{ refresh: [] }>();
const seconds = ref(0);
const remaining = computed(() =>
	[Math.floor(seconds.value / 3600), Math.floor(seconds.value / 60) % 60, seconds.value % 60]
		.map(n => String(n).padStart(2, '0'))
		.join(':')
);

// The fiche already refreshes through DinozActions. In My Account wait for server confirmation too.
watch(
	() => props.readyAt,
	(readyAt, _, onCleanup) => {
		const tick = () => {
			const countdown = getClinicTreatmentCountdown(true, readyAt);
			seconds.value = countdown.secondsLeft ?? 0;
			if (props.refreshAccount && countdown.shouldRefresh) emit('refresh');
			timer = window.setTimeout(tick, countdown.shouldRefresh ? 10000 : 1000);
		};
		let timer: number;
		tick();
		onCleanup(() => window.clearTimeout(timer));
	},
	{ immediate: true }
);
</script>

<style scoped>
.clinic-portrait {
	display: grid;
	place-items: end center;
	width: 190px;
	max-width: 100%;
	aspect-ratio: 190 / 165;
}
.sphere {
	width: 63%;
	aspect-ratio: 1;
	margin-bottom: 6%;
	border-radius: 50%;
	background: url('../../assets/design/clinic-sphere.png') 39.82% 64.71% / 194.167% auto no-repeat;
	box-shadow: 0 9px 5px -6px #42200966;
}
</style>
