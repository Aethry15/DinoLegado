<template>
	<div class="duel-bars">
		<div
			v-for="{ wand, life } in shield"
			:key="wand"
			class="duel-bars__part"
			:class="{ 'duel-bars__part--hit': wand === hit }"
		>
			<img :src="getImgURL('elements', `elem_${wand}`)" alt="" width="18" height="18" />
			<div
				class="duel-bars__bar"
				role="progressbar"
				:aria-label="t(`wandDuel.part.${wand}`)"
				aria-valuemin="0"
				aria-valuemax="100"
				:aria-valuenow="life"
			>
				<span :class="`duel-bars__life--${wand}`" :style="{ width: `${life}%` }" />
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { Wand, WandDuelPart } from '@dinorpg/core/models/wandDuel/wandDuel.js';
import { useI18n } from 'vue-i18n';

import { getImgURL } from '../../utils/getImgURL';

/** The five parts of the shield. `hit` is the one that a fight has just worn down. */
defineProps<{ shield: readonly WandDuelPart[]; hit?: Wand }>();
const { t } = useI18n({ useScope: 'global' });
</script>

<style lang="scss" scoped>
.duel-bars {
	display: grid;
	grid-template-columns: repeat(5, 1fr);
	gap: 6px;
}
.duel-bars__part {
	display: flex;
	align-items: center;
	gap: 4px;
	min-width: 0;

	img {
		flex: none;
	}
}
.duel-bars__bar {
	box-sizing: border-box;
	flex: 1;
	min-width: 0;
	height: 12px;
	padding: 1px;
	border: 1px solid #fce3bc;
	border-radius: 3px;
	background: #2b1209;

	span {
		display: block;
		height: 100%;
		border-radius: 2px;
		transition: width 0.8s ease-out;
	}
}
.duel-bars__part--hit .duel-bars__bar {
	outline: 2px solid #ffd75e;
}
.duel-bars__life--fire {
	background: linear-gradient(#ff9a72, #d9301c 45%, #8e150c);
}
.duel-bars__life--water {
	background: linear-gradient(#8fd8ff, #2a7fd6 45%, #184c93);
}
.duel-bars__life--lightning {
	background: linear-gradient(#fff3a0, #f0b81c 45%, #a8720a);
}
.duel-bars__life--wood {
	background: linear-gradient(#b9ec7a, #4c9a2c 45%, #2a6118);
}
.duel-bars__life--air {
	background: linear-gradient(#f1ecff, #a99bd8 45%, #6b5ba3);
}
@media (prefers-reduced-motion: reduce) {
	.duel-bars__bar span {
		transition: none;
	}
}
</style>
