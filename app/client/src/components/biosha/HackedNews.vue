<template>
	<div class="hacked">
		<!-- What Biosha «typed» in the server. Only decoration. -->
		<pre
			class="hacked__code"
			aria-hidden="true"
		><span v-for="(line, index) in code" :key="index" :style="{ animationDelay: `${index * 0.18}s` }">{{ line }}</span></pre>
		<div class="hacked__scene">
			<figure class="hacked__portrait">
				<img :src="portrait" :alt="t('biosha.portrait')" width="240" height="240" />
				<img class="hacked__ghost hacked__ghost--red" :src="portrait" alt="" aria-hidden="true" />
				<img class="hacked__ghost hacked__ghost--cyan" :src="portrait" alt="" aria-hidden="true" />
			</figure>
			<p class="hacked__clock" role="timer">
				<span>{{ t(left ? 'biosha.news.countdown' : 'biosha.news.over') }}</span>
				<strong v-if="left">{{ text }}</strong>
			</p>
		</div>
		<template v-for="(block, index) in blocks" :key="index">
			<h3 v-if="block.kind === 'heading'" class="hacked__heading">{{ block.text }}</h3>
			<ul v-else-if="block.kind === 'list'" class="hacked__list">
				<li v-for="(item, itemIndex) in block.items" :key="itemIndex">{{ item }}</li>
			</ul>
			<p v-else class="hacked__text">{{ block.text }}</p>
		</template>
		<RouterLink v-if="user.isLogged" class="hacked__link" :to="{ name: 'RankingBiosha' }" @click.stop>
			{{ t('biosha.news.link') }}
		</RouterLink>
	</div>
</template>

<script setup lang="ts">
import { BIOSHA_DURATION_MS } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import portrait from '../../assets/biosha/portrait.webp';
import { userStore } from '../../store/userStore';
import { useBioshaClock } from '../../utils/biosha/useBioshaClock';
import { parseOfficialNewsContent } from '../../utils/officialNewsContent';

const props = defineProps<{ content: string; publishedAt: string | Date; over?: boolean }>();
const { t } = useI18n({ useScope: 'global' });
const user = userStore();

const blocks = computed(() => parseOfficialNewsContent(props.content));

/** Once he has fallen, nothing is left to count, whatever time remains. */
const end = computed(() => (props.over ? null : new Date(new Date(props.publishedAt).getTime() + BIOSHA_DURATION_MS)));
const { left, text } = useBioshaClock(end);

const code = [
	'root@dinolegado:~# ./biosha --take-server',
	'[ OK ] firewall .......... 0x00000000',
	'[ OK ] admins/aethry ..... LOCKED',
	'[ OK ] admins/freenzy .... LOCKED',
	'[ .. ] biosha.exe ....... @ forcebrut',
	'42 49 4F 53 48 41 // JA JA JA JA',
	`$ shutdown --dinolegado --in ${BIOSHA_DURATION_MS / 3_600_000}h_`
];
</script>

<style lang="scss" scoped>
.hacked {
	--hack-green: #7dff9a;
	--hack-red: #ff5b4a;
	position: relative;
	display: grid;
	gap: 0.7rem;
	overflow: hidden;
	padding: 0.7rem;
	border: 1px solid #2f8f4a;
	background: #06120b;
	box-shadow: inset 0 0 34px #000;
	color: #d6ffe0;
	font-family: 'Courier New', Courier, monospace;
	font-size: 0.9375rem;
	line-height: 1.45;
	overflow-wrap: anywhere;
}
// The lines of an old screen, over everything and out of the way of the clicks.
.hacked::after {
	content: '';
	position: absolute;
	inset: 0;
	pointer-events: none;
	background: repeating-linear-gradient(transparent 0 2px, rgb(0 0 0 / 26%) 2px 4px);
}
.hacked__code {
	display: grid;
	margin: 0;
	overflow: hidden;
	color: #46c566;
	font: inherit;
	font-size: 0.75rem;
	line-height: 1.35;
	white-space: pre;

	span {
		overflow: hidden;
		text-overflow: ellipsis;
		animation: hacked-type 0.5s steps(24) both;
	}
	span:last-child {
		color: var(--hack-red);
	}
}
.hacked__scene {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: center;
	gap: 0.7rem 1.2rem;
}
.hacked__portrait {
	position: relative;
	flex: none;
	width: min(200px, 60%);
	margin: 0;
	border: 1px solid #2f8f4a;
	aspect-ratio: 1;
	overflow: hidden;

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}
// Two coloured copies that slip out of place now and then.
.hacked__ghost {
	position: absolute;
	inset: 0;
	opacity: 0;
	mix-blend-mode: screen;
	animation: hacked-slip 4.6s steps(1) infinite;
}
.hacked__ghost--red {
	filter: sepia(1) saturate(9) hue-rotate(-50deg);
}
.hacked__ghost--cyan {
	filter: sepia(1) saturate(7) hue-rotate(130deg);
	animation-direction: reverse;
}
.hacked__clock {
	display: grid;
	gap: 0.15rem;
	margin: 0;
	text-align: center;

	strong {
		color: var(--hack-red);
		font-size: clamp(1.7rem, 9vw, 2.6rem);
		font-variant-numeric: tabular-nums;
		line-height: 1;
		text-shadow: 0 0 12px rgb(255 60 40 / 65%);
	}
}
.hacked__text {
	margin: 0;
	white-space: pre-wrap;
}
.hacked__heading {
	margin: 0.2rem 0 0;
	color: var(--hack-green);
	font-size: 1.05rem;
	text-shadow:
		-1px 0 rgb(255 60 60 / 70%),
		1px 0 rgb(60 220 255 / 70%);
}
.hacked__list {
	display: grid;
	gap: 0.25rem;
	margin: 0;
	padding: 0;
	list-style: none;

	li {
		position: relative;
		padding-inline-start: 1.1rem;
	}
	li::before {
		content: '>';
		position: absolute;
		inset-inline-start: 0;
		color: var(--hack-green);
	}
}
.hacked__link {
	z-index: 1;
	justify-self: start;
	box-sizing: border-box;
	display: inline-flex;
	align-items: center;
	min-height: 44px;
	padding: 0.45rem 0.9rem;
	border: 1px solid var(--hack-red);
	background: #2a0a07;
	color: #ffd9d2;
	font-weight: bold;
	text-decoration: none;

	&:hover {
		background: #4a120c;
	}
	&:focus-visible {
		outline: 2px solid var(--hack-green);
		outline-offset: 2px;
	}
}
@keyframes hacked-type {
	from {
		clip-path: inset(0 100% 0 0);
	}
	to {
		clip-path: inset(0);
	}
}
@keyframes hacked-slip {
	0%,
	100% {
		opacity: 0;
	}
	46% {
		opacity: 0.75;
		transform: translateX(-7px);
		clip-path: inset(18% 0 58% 0);
	}
	50% {
		opacity: 0.75;
		transform: translateX(9px);
		clip-path: inset(56% 0 20% 0);
	}
	54% {
		opacity: 0;
	}
}
@media (prefers-reduced-motion: reduce) {
	.hacked__code span,
	.hacked__ghost {
		animation: none;
	}
}
</style>
