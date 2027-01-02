<template>
	<div class="teaser">
		<div class="teaser__picture">
			<img :src="night" :alt="t('clanWar.teaser.picture')" width="1036" height="518" />
			<span v-for="place in flames" :key="place" class="teaser__flame" :style="place" aria-hidden="true"></span>
			<span v-for="place in workers" :key="place" class="teaser__worker" :style="place" aria-hidden="true"></span>
		</div>
		<div v-if="waiting" class="teaser__wait">
			<strong class="teaser__coming">{{ t(left ? 'clanWar.teaser.coming' : 'clanWar.teaser.here') }}</strong>
			<div v-if="left" class="teaser__clock" role="timer">
				<span v-for="{ value, unit } in merlons" :key="unit" class="teaser__merlon">
					<b>{{ value }}</b> <small>{{ unit }}</small>
				</span>
			</div>
		</div>
		<template v-for="(block, index) in blocks" :key="index">
			<!-- The only heading is the notice of the King, nailed to the door of his castle. -->
			<blockquote v-if="block.kind === 'heading'" class="teaser__door">
				<p class="teaser__notice">{{ block.text }}</p>
			</blockquote>
			<p v-else-if="block.kind === 'paragraph'" class="teaser__text">{{ block.text }}</p>
		</template>
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import night from '../../assets/clanWar/teaser.webp';
import { clockParts } from '../../utils/biosha/useBioshaClock';
import { useClanWarStart } from '../../utils/clanWar/useClanWarStart';
import { parseOfficialNewsContent } from '../../utils/officialNewsContent';

/** Where each torch burns. */
const flames = [
	'top: 45.56%; left: 57.53%; width: 3.86%',
	'top: 35.14%; left: 90.93%; width: 3.09%; animation-delay: -0.2s',
	'top: 42.18%; left: 27.7%; width: 2.12%; animation-delay: -0.35s'
];
/** The same worker in three places: each one hammers at its own pace. */
const workers = [
	'top: 19.23%; left: 71.22%; width: 17.4%',
	'top: 46.25%; left: 59.26%; width: 17.4%; animation-duration: 2.7s; animation-delay: -1.1s; transform: scaleX(-1)',
	'top: 44.52%; left: 23.28%; width: 8.48%; animation-duration: 1.9s; animation-delay: -0.6s'
];

const props = defineProps<{ content: string; over?: boolean }>();
/** The war has just opened with the teaser on screen: its own news is out. */
const emit = defineEmits<{ opened: [] }>();
const { t } = useI18n({ useScope: 'global' });

const blocks = computed(() => parseOfficialNewsContent(props.content));

/** Once the war has come out, its teaser has nothing left to count. */
const { startAt, left, refresh } = useClanWarStart();
const waiting = computed(() => !props.over && !!startAt.value);
// It was announced with the game already open.
onMounted(() => {
	if (!props.over && !startAt.value) refresh();
});
watch(waiting, now => now || emit('opened'));
const merlons = computed(() => {
	const { days, hours, minutes, seconds } = clockParts(left.value);
	const two = (value: number) => String(value).padStart(2, '0');
	return [
		...(days ? [{ value: String(days), unit: t('clanWar.teaser.days', days) }] : []),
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
.teaser__flame,
.teaser__worker {
	position: absolute;
	background: 0 0 / 400% 100%;
}
.teaser__flame {
	aspect-ratio: 5 / 7;
	background-image: url('../../assets/clanWar/teaser_flame.webp');
	animation: teaser-flame 0.5s steps(4, jump-none) infinite;
}
// The 27 pictures of a hammer blow, side by side.
.teaser__worker {
	aspect-ratio: 9 / 8;
	background-image: url('../../assets/clanWar/teaser_worker.webp');
	background-size: 2700% 100%;
	animation: teaser-hammer 2.2s steps(27, jump-none) infinite;
}
.teaser__wait {
	display: grid;
	justify-items: center;
	gap: 0.5rem;
	text-align: center;
}
.teaser__coming {
	color: #ffee92;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', sans-serif;
	font-size: 1.7rem;
	font-variant: small-caps;
	line-height: 1;
}
// The time left is the battlement of a wall: a stone for each part, and the walk under them.
.teaser__clock {
	display: flex;
	justify-content: center;
	gap: 0.5rem;
	padding: 0 0.5rem;
	border-bottom: 0.7rem solid #b99362;
	box-shadow: 0 1px 0 #522808;
}
.teaser__merlon {
	box-sizing: border-box;
	display: grid;
	justify-items: center;
	min-width: 3.4rem;
	padding: 0.35rem 0.45rem 0.3rem;
	border: 1px solid #522808;
	border-bottom: 0;
	background: #e9cd93;
	box-shadow:
		inset 0 3px 0 #fdf4b6,
		inset -4px 0 0 #c0a97a;
	color: #522808;

	b {
		font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', sans-serif;
		font-size: 1.9rem;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	small {
		font-size: 0.8rem;
	}
}
.teaser__text {
	margin: 0;
	white-space: pre-wrap;
}
// The planks of the door between their two irons, and a piece of parchment with its flat shadow.
.teaser__door {
	display: grid;
	justify-items: center;
	margin: 0.2rem 0;
	padding: 1.5rem 0.8rem 1.6rem;
	border: 1px solid #2d140c;
	background:
		linear-gradient(#8d99a3 0 2px, #59636d 2px 10px, #2b3138 10px 12px) 0 0.45rem / 100% 12px no-repeat,
		linear-gradient(#8d99a3 0 2px, #59636d 2px 10px, #2b3138 10px 12px) 0 calc(100% - 0.45rem) / 100% 12px no-repeat,
		repeating-linear-gradient(90deg, #6e4022 0 58px, #57301a 58px 60px, #3b1d0f 60px 62px);
}
.teaser__notice {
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
	transform: rotate(1.1deg);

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
@keyframes teaser-flame {
	to {
		background-position: 100% 0;
	}
}
// A blow, and a rest as long as it.
@keyframes teaser-hammer {
	50%,
	100% {
		background-position: 100% 0;
	}
}
@media (prefers-reduced-motion: reduce) {
	.teaser__flame,
	.teaser__worker {
		animation: none;
	}
	// With the hammer up.
	.teaser__worker {
		background-position: calc(100% * 15 / 26) 0;
	}
}
</style>
