<template>
	<div class="duel-band" aria-hidden="true">
		<div v-for="{ wand, life } in shield" :key="wand" class="duel-band__korgon">
			<img :src="getImgURL('wandDuel', `${life ? 'korgon' : 'fallen'}_${wand}`)" alt="" />
			<img
				v-if="life"
				class="duel-band__ball"
				:src="getImgURL('wandDuel', `ball_${wand}`)"
				alt=""
				:style="{ opacity: 0.5 + life / 200 }"
			/>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { WandDuelPart } from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { getImgURL } from '../../utils/getImgURL';

/** A Korgon of each mask inside its part of the shield, which fades as it wears down. When it breaks, he falls. */
defineProps<{ shield: readonly WandDuelPart[] }>();
</script>

<style lang="scss" scoped>
.duel-band {
	display: grid;
	grid-template-columns: repeat(5, 1fr);
	align-items: end;
	gap: 2px;
	aspect-ratio: 520 / 246;
	padding: 0 4px 6px;
	background: url('../../assets/place/universite.webp') center 22% / cover;
}
.duel-band__korgon {
	position: relative;

	&:nth-child(even) {
		transform: translateY(-16%);
	}
	&:nth-child(3) {
		transform: translateY(3%);
	}
	img {
		display: block;
		width: 100%;
		height: auto;
	}
}
.duel-band__korgon .duel-band__ball {
	position: absolute;
	top: 3%;
	left: 1%;
	width: 98%;
	animation: breathe 3.6s ease-in-out infinite alternate;
}
.duel-band__korgon:nth-child(even) .duel-band__ball {
	animation-delay: -1.7s;
}
@keyframes breathe {
	from {
		transform: scale(0.985);
	}
	to {
		transform: scale(1.02);
	}
}
@media (prefers-reduced-motion: reduce) {
	.duel-band__korgon .duel-band__ball {
		animation: none;
	}
}
</style>
