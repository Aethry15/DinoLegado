<template>
	<section class="biosha-prizes">
		<h3>{{ t('biosha.prizes') }}</h3>
		<p class="biosha-prizes__list">
			<span v-for="prize in prizes" :key="prize.name" class="biosha-prizes__prize" :title="prize.name">
				<img :src="prize.image" :alt="prize.name" />×{{ prize.quantity }}
				<template v-if="prize.detail">{{ prize.detail }}</template>
			</span>
		</p>
	</section>
</template>

<script setup lang="ts">
import { BIOSHA_PRIZE } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { CLAN_EGG_RANKS } from '@dinorpg/core/models/clan/clanEgg.js';
import { itemList } from '@dinorpg/core/models/items/itemList.js';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { getImgURL } from '../../utils/getImgURL';

const { t } = useI18n({ useScope: 'global' });

const prizes = computed((): { name: string; image: string; quantity: number; detail?: string }[] => [
	...BIOSHA_PRIZE.items.map(({ item, quantity }) => ({
		name: t(`items.name.${itemList[item].name}`),
		image: getImgURL('item', `item_${itemList[item].name}`),
		quantity
	})),
	...(BIOSHA_PRIZE.rankEgg
		? [
				{
					name: t('biosha.rankEgg'),
					image: getImgURL('item', 'item_clan_egg_a'),
					quantity: 1,
					detail: `${CLAN_EGG_RANKS[0]}–${CLAN_EGG_RANKS[CLAN_EGG_RANKS.length - 1]}`
				}
			]
		: []),
	...(BIOSHA_PRIZE.tickets
		? [
				{
					name: t('leftPanel.wallets.treasureTicket'),
					image: getImgURL('icons', 'ticket'),
					quantity: BIOSHA_PRIZE.tickets
				}
			]
		: [])
]);
</script>

<style lang="scss" scoped>
.biosha-prizes {
	margin: 12px 0;

	h3 {
		margin: 0 4px 4px;
	}
}
.biosha-prizes__list {
	display: flex;
	flex-wrap: wrap;
	gap: 4px 14px;
	margin: 0 4px;
}
.biosha-prizes__prize {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	font-variant-numeric: tabular-nums;

	img {
		width: auto;
		height: 24px;
	}
}
</style>
