<template>
	<TitleHeader :title="t('pageTitle.wandDuel')" :header="t('wandDuel.title')" />
	<template v-if="duel">
		<div class="duel">
			<WandDuelBand :shield="duel.shield" />
			<div class="duel__panel">
				<WandDuelBars :shield="duel.shield" />
				<p>
					<template v-if="duel.status === 'won'">{{ t(left ? 'wandDuel.won' : 'wandDuel.wonOver') }}</template>
					<template v-else-if="duel.status === 'lost' || !left">{{ t('wandDuel.lost') }}</template>
				</p>
				<p v-if="left">
					{{ t('wandDuel.timeLeft') }} <strong class="duel__clock" role="timer">{{ text }}</strong>
				</p>
				<p v-if="state?.player?.wand" class="duel__wand">
					<img :src="getImgURL('wandDuel', `wand_${state.player.wand}`)" alt="" height="64" />
					{{ t(`wandDuel.wand.${state.player.wand}`) }}
				</p>
				<p v-else-if="left" class="duel__wand">{{ t('wandDuel.getWand') }}</p>
			</div>
		</div>
		<DZDisclaimer v-if="left && duel.status === 'active'" help round content="wandDuel.rules" />
		<h3 class="duel__title">{{ t('wandDuel.ranking') }}</h3>
		<p v-if="duel.duelists" class="duel__count">{{ t('wandDuel.duelists', { count: duel.duelists }) }}</p>
		<WandDuelBoard :ranking="state?.ranking ?? []" :player="state?.player ?? null" />
		<h3 class="duel__title">{{ t('wandDuel.prizes') }}</h3>
		<p class="duel__prizes">
			<img
				v-for="item in WAND_DUEL_SPHERE_ITEMS"
				:key="item"
				:src="getImgURL('item', `item_${itemList[item].name}`)"
				:alt="t(`items.name.${itemList[item].name}`)"
				:title="t(`items.name.${itemList[item].name}`)"
			/>
			×{{ WAND_DUEL_SPHERES }} {{ t('wandDuel.spheres') }}
		</p>
		<p class="duel__prizes">
			<img :src="getImgURL('item', `item_${napodino}`)" alt="" />
			×{{ WAND_DUEL_NAPODINOS }} {{ t(`items.name.${napodino}`) }}
		</p>
	</template>
	<DZDisclaimer v-else-if="loaded" round content="wandDuel.notStarted" />
</template>

<script setup lang="ts">
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import {
	WAND_DUEL_NAPODINOS,
	WAND_DUEL_SPHERE_ITEMS,
	WAND_DUEL_SPHERES
} from '@dinorpg/core/models/wandDuel/wandDuel.js';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from 'vue-toast-notification';

import DZDisclaimer from '../components/utils/DZDisclaimer.vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import WandDuelBand from '../components/wandDuel/WandDuelBand.vue';
import WandDuelBars from '../components/wandDuel/WandDuelBars.vue';
import WandDuelBoard from '../components/wandDuel/WandDuelBoard.vue';
import { useBioshaClock } from '../utils/biosha/useBioshaClock';
import { errorHandler } from '../utils/errorHandler';
import { getImgURL } from '../utils/getImgURL';
import { useWandDuel } from '../utils/wandDuel/useWandDuel';

const { t } = useI18n({ useScope: 'global' });
const toast = useToast();
const { state, loaded } = useWandDuel(error => errorHandler.handle(error, toast));
const duel = computed(() => state.value?.duel);
const { left, text } = useBioshaClock(() => duel.value?.endAt);
const napodino = itemList[Item.GOLDEN_NAPODINO].name;
</script>

<style lang="scss" scoped>
.duel {
	align-self: center;
	box-sizing: border-box;
	width: 100%;
	max-width: 526px;
	overflow: hidden;
	border: 3px solid #7a4528;
	border-radius: 10px;
}
.duel__panel {
	display: grid;
	gap: 8px;
	padding: 10px;
	background: #3c180c;
	color: #fce3bc;
	text-align: center;

	p {
		margin: 0;

		&:empty {
			display: none;
		}
	}
}
.duel__clock {
	font-size: 1.15em;
	font-variant-numeric: tabular-nums;
}
.duel__wand {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	font-weight: bold;

	img {
		width: auto;
	}
}
.duel__title {
	margin: 12px 4px 4px;
}
.duel__count {
	margin: 0 4px 4px;
}
.duel__prizes {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px 6px;
	margin: 0 4px 6px;

	&:last-child {
		margin-bottom: 12px;
	}
	img {
		width: auto;
		height: 24px;
	}
}
</style>
