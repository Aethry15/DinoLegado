<template>
	<div class="biosha-life">
		<p>
			<strong>{{ t('biosha.life') }}</strong>
		</p>
		<div
			class="biosha-life__bar"
			role="progressbar"
			:aria-label="t('biosha.life')"
			aria-valuemin="0"
			aria-valuemax="100"
			:aria-valuenow="event.life"
		>
			<span :style="{ width: `${event.life}%` }" />
		</div>
		<p class="biosha-life__state">
			<template v-if="event.status === 'defeated'">
				{{ t('biosha.defeated') }}
				<strong v-if="event.finisher">{{ t('biosha.finisher', { name: event.finisher.name }) }}</strong>
			</template>
			<template v-else-if="event.status === 'escaped' || !left">
				{{ t('biosha.escaped') }}
			</template>
			<template v-else>
				{{ t('biosha.timeLeft') }} <strong class="biosha-life__clock" role="timer">{{ text }}</strong>
			</template>
		</p>
	</div>
</template>

<script setup lang="ts">
import type { BioshaEventState } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { useI18n } from 'vue-i18n';

import { useBioshaClock } from '../../utils/biosha/useBioshaClock';

const props = defineProps<{ event: BioshaEventState }>();
const { t } = useI18n({ useScope: 'global' });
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
