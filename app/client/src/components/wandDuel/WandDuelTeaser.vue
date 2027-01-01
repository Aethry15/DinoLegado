<template>
	<div class="teaser">
		<div class="teaser__picture">
			<img :src="night" :alt="t('wandDuel.teaser.picture')" width="1036" height="518" />
			<!-- The same eyes closed: each pair blinks when it wants. -->
			<img v-for="pair in 5" :key="pair" class="teaser__lids" :src="lids" alt="" aria-hidden="true" />
		</div>
		<div v-if="waiting" class="teaser__wait">
			<strong class="teaser__coming">{{ t(left ? 'wandDuel.teaser.coming' : 'wandDuel.teaser.here') }}</strong>
			<div v-if="left" class="teaser__clock" role="timer">
				<span v-for="{ value, unit } in plates" :key="unit" class="teaser__plate">
					<b>{{ value }}</b> <small>{{ unit }}</small>
				</span>
			</div>
		</div>
		<template v-for="(block, index) in blocks" :key="index">
			<!-- The only heading is the note of the Master, nailed to his door. -->
			<blockquote v-if="block.kind === 'heading'" class="teaser__door">
				<p class="teaser__note">{{ block.text }}</p>
			</blockquote>
			<p v-else-if="block.kind === 'paragraph'" class="teaser__text">{{ block.text }}</p>
		</template>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import night from '../../assets/wandDuel/teaser.webp';
import lids from '../../assets/wandDuel/teaser_lids.webp';
import { clockParts, useBioshaClock } from '../../utils/biosha/useBioshaClock';
import { parseOfficialNewsContent } from '../../utils/officialNewsContent';
import { useWandDuelClock } from '../../utils/wandDuel/useWandDuel';

const props = defineProps<{ content: string; over?: boolean }>();
const { t } = useI18n({ useScope: 'global' });

const blocks = computed(() => parseOfficialNewsContent(props.content));

/** Once the duel has come out, its teaser has nothing left to count. Visitors have no banner: it asks for the clock too. */
const clock = useWandDuelClock();
const waiting = computed(() => !props.over && !!clock.value.startAt);
const { left } = useBioshaClock(() => clock.value.startAt);
const plates = computed(() => {
	const { days, hours, minutes, seconds } = clockParts(left.value);
	const two = (value: number) => String(value).padStart(2, '0');
	return [
		...(days ? [{ value: String(days), unit: t('wandDuel.teaser.days', days) }] : []),
		{ value: two(hours), unit: 'h' },
		{ value: two(minutes), unit: 'min' },
		{ value: two(seconds), unit: 's' }
	];
});
</script>

<style lang="scss" scoped>
.teaser {
	display: grid;
	gap: 0.7rem;
	color: #f4e4bc;
	font-family: 'Trebuchet MS', sans-serif;
	line-height: 1.45;
	overflow-wrap: anywhere;
}
.teaser__picture {
	position: relative;
	overflow: hidden;
	border: 1px solid #b17b42;
	border-radius: 4px;

	img {
		display: block;
		width: 100%;
		height: auto;
	}
}
.teaser__picture .teaser__lids {
	position: absolute;
	inset: 0;
	opacity: 0;
	animation: teaser-blink 5.3s linear infinite;

	// Each one in its own strip of the picture, from left to right.
	&:nth-child(2) {
		clip-path: inset(0 70% 0 15%);
	}
	&:nth-child(3) {
		clip-path: inset(0 55% 0 35%);
		animation-duration: 6.7s;
		animation-delay: -2.1s;
	}
	&:nth-child(4) {
		clip-path: inset(0 37% 0 52%);
		animation-duration: 4.9s;
		animation-delay: -3.4s;
	}
	&:nth-child(5) {
		clip-path: inset(0 23% 0 68%);
		animation-duration: 7.3s;
		animation-delay: -1.2s;
	}
	&:nth-child(6) {
		clip-path: inset(0 6% 0 83%);
		animation-duration: 5.9s;
		animation-delay: -4.6s;
	}
}
.teaser__wait {
	display: grid;
	justify-items: center;
	gap: 0.4rem;
	text-align: center;
}
.teaser__coming {
	color: #ffee92;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', sans-serif;
	font-size: 1.7rem;
	font-variant: small-caps;
	line-height: 1;
}
.teaser__clock {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 0.4rem;
}
.teaser__plate {
	box-sizing: border-box;
	display: grid;
	justify-items: center;
	min-width: 3.6rem;
	padding: 0.35rem 0.5rem 0.3rem;
	border: 1px solid #b77a38;
	background: #3d1d12;
	box-shadow:
		inset 0 0 0 2px #59321f,
		2px 2px 0 #2d140c;

	b {
		color: #ffb14d;
		font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', sans-serif;
		font-size: 1.9rem;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	small {
		color: #f2d79b;
		font-size: 0.8rem;
	}
}
.teaser__text {
	margin: 0;
	white-space: pre-wrap;
}
// The planks of his door, and a piece of parchment with its flat shadow.
.teaser__door {
	display: grid;
	justify-items: center;
	margin: 0.2rem 0;
	padding: 1rem 0.8rem 1.1rem;
	border: 1px solid #2d140c;
	background: repeating-linear-gradient(90deg, #6e4022 0 58px, #57301a 58px 60px, #3b1d0f 60px 62px);
}
.teaser__note {
	position: relative;
	max-width: 22rem;
	margin: 0;
	padding: 1.5rem 1.1rem 0.95rem;
	background: #ecd49c;
	box-shadow:
		inset 0 0 0 1px #b98d4c,
		4px 4px 0 #2d140c;
	color: #4a2411;
	font-size: 1.05rem;
	font-style: italic;
	font-weight: bold;
	text-align: center;
	transform: rotate(-1.2deg);

	&::before {
		content: '';
		position: absolute;
		top: 0.45rem;
		left: calc(50% - 6px);
		width: 12px;
		height: 12px;
		border: 1px solid #2a150b;
		border-radius: 50%;
		box-sizing: border-box;
		background: linear-gradient(135deg, #c9b8a2 0 42%, #6f6054 42%);
		box-shadow: 2px 2px 0 #b98d4c;
	}
}
@keyframes teaser-blink {
	0%,
	95.9%,
	98.6%,
	100% {
		opacity: 0;
	}
	96%,
	98.5% {
		opacity: 1;
	}
}
@media (prefers-reduced-motion: reduce) {
	.teaser__picture .teaser__lids {
		animation: none;
	}
}
</style>
