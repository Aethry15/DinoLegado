<template>
	<!-- Before the duel, only that someone is coming. -->
	<RouterLink v-if="clock.startAt" class="duel-banner" :to="{ name: 'NewsPage', hash: WAND_DUEL_NEWS_HASH }">
		<img class="duel-banner__eyes" :src="getImgURL('wandDuel', 'teaser_eyes')" alt="" width="68" height="34" />
		<span class="duel-banner__title">
			<strong>{{ t(left ? 'wandDuel.teaser.coming' : 'wandDuel.teaser.here') }}</strong>
			<span v-if="left" class="duel-banner__clock" role="timer">{{ wait }}</span>
		</span>
	</RouterLink>
	<RouterLink v-else-if="left" class="duel-banner" :to="{ name: 'WandDuelPage' }">
		<img :src="getImgURL('wandDuel', clock.wand ? `wand_${clock.wand}` : 'korgon_fire')" alt="" height="34" />
		<span class="duel-banner__text">
			<span class="duel-banner__title">
				<strong>{{ t('wandDuel.title') }}</strong>
				<span class="duel-banner__clock" role="timer">{{ text }}</span>
			</span>
			<span v-if="!clock.wand" class="duel-banner__note">{{ t('wandDuel.getWand') }}</span>
		</span>
	</RouterLink>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { clockParts, clockText, useBioshaClock } from '../../utils/biosha/useBioshaClock';
import { getImgURL } from '../../utils/getImgURL';
import { WAND_DUEL_NEWS_HASH } from '../../utils/news/eventNews';
import { useWandDuelClock } from '../../utils/wandDuel/useWandDuel';

const DAY_MS = 86_400_000;

const { t } = useI18n({ useScope: 'global' });
/** It comes out on its own with the teaser, turns into the one of the duel when it starts, and goes away when it ends. */
const clock = useWandDuelClock();
const { left, text } = useBioshaClock(() => clock.value.startAt ?? clock.value.endAt);
const wait = computed(() => {
	const { days } = clockParts(left.value);
	const rest = clockText(left.value - days * DAY_MS);
	return days ? `${days} ${t('wandDuel.teaser.days', days)} ${rest}` : rest;
});
</script>

<style lang="scss" scoped>
.duel-banner {
	position: relative;
	z-index: 1;
	box-sizing: border-box;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 10px;
	min-height: 40px;
	padding: 3px 10px;
	border-bottom: 2px solid #a8783c;
	background: #3a1c2e;
	color: #ffe3ad;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', sans-serif;
	font-size: 1.15rem;
	font-variant: small-caps;
	text-decoration: none;

	img {
		flex: none;
		width: auto;
	}
	.duel-banner__eyes {
		box-sizing: border-box;
		border: 1px solid #a8783c;
	}
	&:hover {
		background: #4b2639;
	}
	&:focus-visible {
		outline: 2px solid #ffe3ad;
		outline-offset: -3px;
	}
}
.duel-banner__text {
	display: grid;
	justify-items: center;
}
.duel-banner__title {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	justify-content: center;
	gap: 0 10px;
}
.duel-banner__clock {
	color: #ffb14d;
	font-variant-numeric: tabular-nums;
}
.duel-banner__note {
	color: #b9ec7a;
	font-family: 'Trebuchet MS', sans-serif;
	font-size: 0.85rem;
	font-variant: normal;
	text-align: center;
}
</style>
