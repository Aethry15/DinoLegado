<template>
	<div class="duel-result">
		<p>
			{{ duel.beaten ? t(`wandDuel.beaten.${duel.mask}`, { count: duel.beaten }, duel.beaten) : t('wandDuel.none') }}
			<template v-if="duel.beaten && duel.double">{{ t('wandDuel.double') }}</template>
		</p>
		<WandDuelBars :shield="duel.shield" :hit="duel.beaten ? duel.mask : undefined" />
		<p v-if="duel.shield.every(({ life }) => !life)" class="duel-result__won">{{ t('wandDuel.won') }}</p>
	</div>
</template>

<script setup lang="ts">
import type { WandDuelFight } from '@dinorpg/core/models/wandDuel/wandDuel.js';
import { useI18n } from 'vue-i18n';

import WandDuelBars from './WandDuelBars.vue';

/** What a fight with a band has done to the shield of the Korgons. */
defineProps<{ duel: WandDuelFight }>();
const { t } = useI18n({ useScope: 'global' });
</script>

<style lang="scss" scoped>
.duel-result {
	flex-basis: 100%;
	box-sizing: border-box;
	display: grid;
	gap: 6px;
	margin-top: 6px;
	padding: 8px 10px;
	border: 2px solid #7a4528;
	border-radius: 8px;
	background: #3c180c;
	color: #fce3bc;
	text-align: center;

	p {
		margin: 0;
	}
}
.duel-result__won {
	color: #ffd257;
	font-weight: bold;
}
</style>
