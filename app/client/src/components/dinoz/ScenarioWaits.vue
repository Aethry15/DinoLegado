<template>
	<div v-for="wait in pending" :key="wait.key" class="scenario-wait">
		<strong>{{ $t('scenarioWait.' + wait.key) }}</strong>
		<span class="clock" role="timer">
			<img src="../../assets/icons/small_hourglass.webp" alt="" />
			{{ wait.time }}
		</span>
	</div>
</template>

<script setup lang="ts">
import type { ScenarioWait } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { computed, onUnmounted, ref, watch } from 'vue';

const props = defineProps<{ waits: ScenarioWait[] }>();
const emit = defineEmits<{ expired: [] }>();
const now = ref(Date.now());
const pending = computed(() =>
	props.waits
		.filter(w => w.waitUntilMs > now.value)
		.map(w => {
			const seconds = Math.ceil((w.waitUntilMs - now.value) / 1000);
			const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
				.map(n => String(n).padStart(2, '0'))
				.join(':');
			return { key: w.key, time };
		})
);

let interval: number | undefined;
watch(
	() => props.waits,
	waits => {
		window.clearInterval(interval);
		let remaining = waits.length;
		const tick = () => {
			now.value = Date.now();
			const count = pending.value.length;
			if (count === 0) window.clearInterval(interval);
			if (count < remaining) emit('expired');
			remaining = count;
		};
		interval = window.setInterval(tick, 1000);
		tick();
	},
	{ immediate: true }
);
onUnmounted(() => window.clearInterval(interval));
</script>

<style scoped>
.scenario-wait {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 3px;
	margin: 1px 0;
	padding: 5px 6px;
	background: #bc683c;
	color: #fff1ce;
	font-size: 9pt;
	line-height: 1.2;
	overflow-wrap: anywhere;
}
.clock {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	padding: 1px 5px;
	border-radius: 4px;
	background: #753519;
	color: #ffedaa;
	font: bold 12px monospace;
	white-space: nowrap;
}
.clock img {
	height: 13px;
}
</style>
