<template>
	<div class="biosha-board">
		<p v-if="player?.position" class="biosha-board__mine">
			{{ t('biosha.mine', { position: player.position, damage: format(player.damage) }) }}
		</p>
		<DZTable v-if="ranking.length">
			<tr>
				<th class="biosha-board__position">{{ t('ranking.th.pos') }}</th>
				<th>{{ t('common.master') }}</th>
				<th class="biosha-board__number">{{ t('biosha.damage') }}</th>
				<th class="biosha-board__number">{{ t('biosha.attacks') }}</th>
				<th class="biosha-board__number biosha-board__best">{{ t('biosha.best') }}</th>
			</tr>
			<tr
				v-for="(entry, index) in ranking"
				:key="entry.userId"
				:class="{ even: index % 2 === 1, 'biosha-board__me': entry.userId === user.id }"
			>
				<td class="biosha-board__position">{{ entry.position }}</td>
				<td class="biosha-board__name">{{ entry.name }}</td>
				<td class="biosha-board__number">{{ format(entry.damage) }}</td>
				<td class="biosha-board__number">{{ entry.attacks }}</td>
				<td class="biosha-board__number biosha-board__best">{{ format(entry.bestAttack) }}</td>
			</tr>
		</DZTable>
		<DZDisclaimer v-else round content="biosha.empty" />
	</div>
</template>

<script setup lang="ts">
import type { BioshaPlayerState, BioshaRankingEntry } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { useI18n } from 'vue-i18n';

import { userStore } from '../../store/userStore';
import DZDisclaimer from '../utils/DZDisclaimer.vue';
import DZTable from '../utils/DZTable.vue';

defineProps<{ ranking: readonly BioshaRankingEntry[]; player: BioshaPlayerState | null }>();
const { t, locale } = useI18n({ useScope: 'global' });
const user = userStore();
const format = (value: number) => value.toLocaleString(locale.value);
</script>

<style lang="scss" scoped>
.biosha-board {
	width: 100%;
	min-width: 0;
}
.biosha-board__mine {
	margin: 8px 4px;
	font-weight: bold;
}
.biosha-board__position {
	width: 3.2em;
	text-align: center;
}
.biosha-board__name {
	padding-inline-start: 0.6em;
	overflow-wrap: anywhere;
}
.biosha-board__number {
	width: 5.2em;
	text-align: center;
	font-variant-numeric: tabular-nums;
}
.biosha-board__me td {
	font-weight: bold;
}
@media (max-width: 480px) {
	.biosha-board__best {
		display: none;
	}
}
</style>
