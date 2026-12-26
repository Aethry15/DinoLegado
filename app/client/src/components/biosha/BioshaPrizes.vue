<template>
	<section class="biosha-prizes">
		<h3>{{ t('biosha.prizes') }}</h3>
		<DZTable>
			<tr v-for="(row, index) in rows" :key="row.name" :class="{ even: index % 2 === 1 }">
				<td>{{ row.name }}</td>
				<td class="biosha-prizes__list">
					<span v-for="prize in row.prizes" :key="prize.name" class="biosha-prizes__prize" :title="prize.name">
						<img :src="prize.image" :alt="prize.name" />×{{ prize.quantity }}
					</span>
				</td>
			</tr>
		</DZTable>
	</section>
</template>

<script setup lang="ts">
import {
	BIOSHA_PRIZES,
	BIOSHA_RESISTANCE_ATTACKS,
	BIOSHA_RESISTANCE_PRIZE,
	type BioshaPrize
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { itemList } from '@dinorpg/core/models/items/itemList.js';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { getImgURL } from '../../utils/getImgURL';
import DZTable from '../utils/DZTable.vue';

const { t } = useI18n({ useScope: 'global' });

const list = ({ items, tickets }: BioshaPrize) => [
	...items.map(({ item, quantity }) => ({
		name: t(`items.name.${itemList[item].name}`),
		image: getImgURL('item', `item_${itemList[item].name}`),
		quantity
	})),
	...(tickets
		? [{ name: t('leftPanel.wallets.treasureTicket'), image: getImgURL('icons', 'ticket'), quantity: tickets }]
		: [])
];
const rows = computed(() => [
	...BIOSHA_PRIZES.map(prize => ({
		name: t('biosha.prizePositions', { from: prize.from, to: prize.to }),
		prizes: list(prize)
	})),
	{ name: t('biosha.prizeOthers', { attacks: BIOSHA_RESISTANCE_ATTACKS }), prizes: list(BIOSHA_RESISTANCE_PRIZE) }
]);
</script>

<style lang="scss" scoped>
.biosha-prizes {
	margin: 12px 0;

	h3 {
		margin: 0 4px 4px;
	}
	td {
		padding: 4px 8px;
	}
}
.biosha-prizes__list {
	text-align: right;
}
.biosha-prizes__prize {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	margin-inline-start: 12px;
	font-variant-numeric: tabular-nums;

	img {
		width: auto;
		height: 24px;
	}
}
</style>
