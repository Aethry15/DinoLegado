<template>
	<div class="biosha-life">
		<p class="biosha-life__label">
			<strong>{{ t('biosha.life') }}</strong>
			<span>{{ t('biosha.lifeValue', { hp: format(event.hp), max: format(event.maxHp) }) }}</span>
		</p>
		<div
			class="biosha-life__bar"
			role="progressbar"
			:aria-label="t('biosha.life')"
			aria-valuemin="0"
			:aria-valuemax="event.maxHp"
			:aria-valuenow="event.hp"
		>
			<span :style="{ width: `${share}%` }" />
		</div>
		<p class="biosha-life__state">
			<template v-if="event.status === 'defeated'">
				{{ t('biosha.defeated') }}
				<strong v-if="event.finisher">{{ t('biosha.finisher', { name: event.finisher.name }) }}</strong>
			</template>
			<template v-else-if="event.status === 'escaped' || !left">
				{{ t('biosha.escaped', { hp: format(event.hp) }) }}
			</template>
			<template v-else>
				{{ t('biosha.timeLeft') }} <strong class="biosha-life__clock" role="timer">{{ text }}</strong>
			</template>
		</p>
	</div>
</template>

<script setup lang="ts">
import type { BioshaEventState } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { useBioshaClock } from '../../utils/biosha/useBioshaClock';

const props = defineProps<{ event: BioshaEventState }>();
const { t, locale } = useI18n({ useScope: 'global' });
const format = (value: number) => value.toLocaleString(locale.value);
/** While he has any life left, a sliver of the bar is always seen. */
const share = computed(() => (props.event.hp ? Math.max(0.6, (100 * props.event.hp) / props.event.maxHp) : 0));
const { left, text } = useBioshaClock(() => props.event.endAt);
</script>

<style lang="scss" scoped>
.biosha-life {
	display: grid;
	gap: 5px;
	width: 100%;
	color: #fce3bc;

	p {
		margin: 0;
	}
}
.biosha-life__label {
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
	gap: 2px 12px;
	font-variant-numeric: tabular-nums;
}
.biosha-life__bar {
	box-sizing: border-box;
	height: 20px;
	padding: 2px;
	border: 1px solid #fce3bc;
	border-radius: 4px;
	background: #2b1209;

	span {
		display: block;
		height: 100%;
		border-radius: 2px;
		background: linear-gradient(#ff9a72, #d9301c 45%, #8e150c);
		transition: width 0.8s ease-out;
	}
}
.biosha-life__state {
	text-align: center;
}
.biosha-life__clock {
	font-size: 1.15em;
	font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
	.biosha-life__bar span {
		transition: none;
	}
}
</style>
