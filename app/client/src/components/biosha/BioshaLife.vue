<template>
	<div class="biosha-life">
		<p>
			<strong>{{ t('biosha.life') }}</strong>
			<strong v-if="active && event.finalPhase" class="biosha-life__note">{{ t('biosha.finalNow') }}</strong>
			<strong v-if="active && weak" class="biosha-life__note">{{ t('biosha.weakNow') }}</strong>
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
import { type BioshaEventState, BIOSHA_WEAK_MS } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { useBioshaClock } from '../../utils/biosha/useBioshaClock';

const props = defineProps<{ event: BioshaEventState }>();
const { t } = useI18n({ useScope: 'global' });
const { left, text } = useBioshaClock(() => props.event.endAt);
const active = computed(() => props.event.status === 'active' && left.value > 0);
const weak = computed(() => left.value <= BIOSHA_WEAK_MS);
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
.biosha-life__note {
	display: block;
	color: #ffd75e;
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
