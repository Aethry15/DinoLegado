<!-- A countdown with a clock of its own, so each second redraws this text and not the whole board. -->
<template>
	<span>{{ format(left) }}</span>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';

export default defineComponent({
	name: 'ClanBattleCountdown',
	props: {
		until: { type: String, required: true },
		/** Server clock minus this device's clock. */
		clockOffset: { type: Number, default: 0 },
		format: { type: Function as PropType<(ms: number) => string>, required: true }
	},
	data() {
		return { now: Date.now(), timer: 0 };
	},
	computed: {
		left(): number {
			return Math.max(0, new Date(this.until).getTime() - this.now - this.clockOffset);
		}
	},
	mounted() {
		this.timer = window.setInterval(() => (this.now = Date.now()), 1000);
	},
	beforeUnmount() {
		window.clearInterval(this.timer);
	}
});
</script>
