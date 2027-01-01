<template>
	<div class="duel-board">
		<p v-if="player?.position" class="duel-board__mine">
			{{ t('wandDuel.mine', { position: player.position, damage: format(player.damage) }) }}
		</p>
		<DZTable v-if="ranking.length">
			<tr>
				<th class="duel-board__position">{{ t('ranking.th.pos') }}</th>
				<th>{{ t('common.master') }}</th>
				<th class="duel-board__number">{{ t('wandDuel.damage') }}</th>
				<th class="duel-board__number">{{ t('wandDuel.fights') }}</th>
			</tr>
			<tr
				v-for="(entry, index) in ranking"
				:key="entry.userId"
				:class="{ even: index % 2 === 1, 'duel-board__me': entry.userId === user.id }"
			>
				<td class="duel-board__position">{{ entry.position }}</td>
				<td class="duel-board__name">
					<img
						:src="getImgURL('elements', `elem_${entry.wand}`)"
						:alt="t(`wandDuel.wand.${entry.wand}`)"
						width="16"
						height="16"
					/>
					{{ entry.name }}
				</td>
				<td class="duel-board__number">{{ format(entry.damage) }}</td>
				<td class="duel-board__number">{{ format(entry.fights) }}</td>
			</tr>
		</DZTable>
		<DZDisclaimer v-else round content="wandDuel.empty" />
	</div>
</template>

<script setup lang="ts">
import type { WandDuelPlayer, WandDuelRankingEntry } from '@dinorpg/core/models/wandDuel/wandDuel.js';
import { useI18n } from 'vue-i18n';

import { userStore } from '../../store/userStore';
import { getImgURL } from '../../utils/getImgURL';
import DZDisclaimer from '../utils/DZDisclaimer.vue';
import DZTable from '../utils/DZTable.vue';

defineProps<{ ranking: readonly WandDuelRankingEntry[]; player: WandDuelPlayer | null }>();
const { t, locale } = useI18n({ useScope: 'global' });
const user = userStore();
const format = (value: number) => value.toLocaleString(locale.value);
</script>

<style lang="scss" scoped>
.duel-board {
	width: 100%;
	min-width: 0;
}
.duel-board__mine {
	margin: 8px 4px;
	font-weight: bold;
}
.duel-board__position {
	width: 3.2em;
	text-align: center;
}
.duel-board__name {
	padding-inline-start: 0.6em;
	overflow-wrap: anywhere;

	img {
		vertical-align: -3px;
	}
}
.duel-board__number {
	width: 5.6em;
	text-align: center;
	font-variant-numeric: tabular-nums;
}
.duel-board__me td {
	font-weight: bold;
}
</style>
