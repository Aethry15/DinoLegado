<template>
	<RouterLink
		v-if="startAt && left <= BANNER_MS"
		class="war-banner"
		:to="{ name: 'NewsPage', hash: CLAN_WAR_NEWS_HASH }"
	>
		<img :src="getImgURL('clanWar', 'teaser_banner')" alt="" width="68" height="34" />
		<span class="war-banner__title">
			<strong>{{ t(left ? 'clanWar.teaser.coming' : 'clanWar.teaser.here') }}</strong>
			<span v-if="left" class="war-banner__clock" role="timer">{{ wait }}</span>
		</span>
	</RouterLink>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { clockParts, clockText } from '../../utils/biosha/useBioshaClock';
import { useClanWarStart } from '../../utils/clanWar/useClanWarStart';
import { getImgURL } from '../../utils/getImgURL';
import { CLAN_WAR_NEWS_HASH } from '../../utils/news/eventNews';

const DAY_MS = 86_400_000;
/** The war is announced two weeks before, but it only counts down on top of every page in its last days. */
const BANNER_MS = 5 * DAY_MS;

const { t } = useI18n({ useScope: 'global' });
const { startAt, left } = useClanWarStart();
const wait = computed(() => {
	const { days } = clockParts(left.value);
	const rest = clockText(left.value - days * DAY_MS);
	return days ? `${days} ${t('clanWar.teaser.days', days)} ${rest}` : rest;
});
</script>

<style lang="scss" scoped>
.war-banner {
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
	background: #1f2a44;
	color: #f6e3a4;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', sans-serif;
	font-size: 1.15rem;
	font-variant: small-caps;
	text-decoration: none;

	img {
		flex: none;
		box-sizing: border-box;
		border: 1px solid #a8783c;
	}
	&:hover {
		background: #2b3a5c;
	}
	&:focus-visible {
		outline: 2px solid #f6e3a4;
		outline-offset: -3px;
	}
}
.war-banner__title {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	justify-content: center;
	gap: 0 10px;
}
.war-banner__clock {
	color: #ffc933;
	font-variant-numeric: tabular-nums;
}
</style>
