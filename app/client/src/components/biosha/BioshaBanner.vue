<template>
	<RouterLink v-if="left" class="biosha-banner" :to="{ name: 'NewsPage', hash: BIOSHA_NEWS_HASH }">
		<img :src="portrait" alt="" width="28" height="28" />
		<span class="biosha-banner__text">
			<strong>{{ t('biosha.title') }}</strong>
			<span class="biosha-banner__clock" role="timer">{{ text }}</span>
			<span class="biosha-banner__notes">
				<span :class="{ 'biosha-banner__on': weak }">{{ t(weak ? 'biosha.weakNow' : 'biosha.weakSoon') }}</span>
				<span :class="{ 'biosha-banner__on': finalPhase }">
					{{ t(finalPhase ? 'biosha.finalNow' : 'biosha.finalSoon') }}
				</span>
			</span>
		</span>
	</RouterLink>
</template>

<script setup lang="ts">
import { BIOSHA_WEAK_MS } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import portrait from '../../assets/news/biosha_hack.webp';
import { BioshaService } from '../../services/biosha.service';
import { BIOSHA_NEWS_HASH } from '../../utils/biosha/bioshaNews';
import { useBioshaClock } from '../../utils/biosha/useBioshaClock';

/** Asked for again now and then: it comes out on its own when he arrives and goes away when he falls. */
const REFRESH_MS = 60_000;

const { t } = useI18n({ useScope: 'global' });
const endAt = ref<string | null>(null);
const finalPhase = ref(false);
const { left, text } = useBioshaClock(endAt);
const weak = computed(() => left.value <= BIOSHA_WEAK_MS);
let timer: ReturnType<typeof setInterval> | undefined;

// It is only a reminder: if it fails, the next try comes soon.
const refresh = () =>
	BioshaService.clock().then(
		clock => {
			endAt.value = clock.endAt;
			finalPhase.value = clock.finalPhase;
		},
		() => undefined
	);

onMounted(() => {
	refresh();
	timer = setInterval(() => {
		if (!document.hidden) refresh();
	}, REFRESH_MS);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<style lang="scss" scoped>
.biosha-banner {
	position: relative;
	z-index: 1;
	box-sizing: border-box;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 10px;
	min-height: 40px;
	padding: 4px 10px;
	border-bottom: 2px solid #2f8f4a;
	background: #06120b;
	color: #b9ffc9;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', sans-serif;
	font-size: 1.15rem;
	font-variant: small-caps;
	text-decoration: none;

	img {
		flex: none;
		border: 1px solid #2f8f4a;
		border-radius: 3px;
	}
	&:hover {
		background: #0d2415;
	}
	&:focus-visible {
		outline: 2px solid #7dff9a;
		outline-offset: -3px;
	}
}
.biosha-banner__text {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	justify-content: center;
	gap: 0 10px;
}
.biosha-banner__notes {
	display: flex;
	flex-basis: 100%;
	flex-wrap: wrap;
	justify-content: center;
	gap: 0 18px;
	font-family: 'Trebuchet MS', sans-serif;
	font-size: 0.85rem;
	font-variant: normal;
	text-align: center;
}
.biosha-banner__on {
	color: #ffd75e;
	font-weight: bold;
}
.biosha-banner__clock {
	color: #ff7a6b;
	font-variant-numeric: tabular-nums;
}
</style>
