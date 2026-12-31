<!--
	Who a Dinoz of the board is, out of the board: on it, it hid the Dinoz and the squares around, and a
	click meant for one landed on another. A card in the column at the right of the board or, where there is
	no room for that column, a strip over the board that keeps its height when empty, so the board never moves.
-->
<template>
	<div class="unitCard" :class="[unit?.side, { empty: !unit, listed }]">
		<template v-if="unit">
			<DinozMini class="portrait" :display="unit.display" :width="50" :height="85" still />
			<p>
				<strong>{{ unit.name }}</strong>
				<ClanEggRankBadge :rank="unit.clanEggRank" />
				<span>{{ $t('clanBattle.owner', { name: unit.userName }) }}</span>
			</p>
			<!-- A replay knows neither the life nor the moves each Dinoz had. -->
			<p v-if="!replay">
				<span>{{ $t('clanBattle.life', { life: unit.life, max: unit.maxLife }) }}</span>
				<ClanBattleMoves v-if="unit.moves !== undefined" :unit="unit" :clockOffset="clockOffset" :nextMove="nextMove" />
			</p>
		</template>
		<p v-else>{{ $t('clanBattle.pickDinoz') }}</p>
	</div>
</template>

<script setup lang="ts">
import type { ClanBattleDinozView } from '@dinorpg/core/models/clan/clanBattle.js';

import ClanEggRankBadge from '../dinoz/ClanEggRankBadge.vue';
import DinozMini from '../dinoz/DinozMini.vue';
import ClanBattleMoves from './ClanBattleMoves.vue';

defineProps<{
	unit: ClanBattleDinozView | null;
	/** It has its own card in the viewer's list, at the right of the board: there it is not repeated. */
	listed: boolean;
	clockOffset: number;
	nextMove: (ms: number) => string;
	replay: boolean;
}>();
</script>

<style lang="scss" scoped>
.unitCard {
	display: flex;
	flex-direction: column;
	justify-content: center;
	width: 100%;
	height: 42px;
	padding: 0 10px;
	border: 1px solid #c97d49;
	border-left-width: 5px;
	border-radius: 6px;
	background: #fce3bb;
	font-size: 13px;
	line-height: 1.35;
	box-sizing: border-box;
	// The colours of the clans on the board.
	&.left {
		border-left-color: #49cdf0;
	}
	&.right {
		border-left-color: #f08a24;
	}
	&.empty {
		font-style: italic;
	}
	.portrait {
		display: none;
	}
	p {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 0 10px;
		margin: 0;
		white-space: nowrap;
	}
	strong {
		overflow: hidden;
		text-overflow: ellipsis;
		color: #7b3a1c;
		font-size: 14px;
	}
}
@media (max-width: 374.98px) {
	.unitCard {
		padding: 0 4px;
		font-size: 12px;
		p {
			gap: 0 7px;
		}
	}
}
// The same widths as the column of the page (ClanBattlePage).
@media (min-width: 840px) and (max-width: 874.98px), (min-width: 940px) {
	.unitCard {
		// Under the list, so that no button of the list moves while the mouse crosses the board.
		order: 2;
		flex: none;
		align-items: center;
		height: auto;
		padding: 3px 4px 5px;
		border-width: 2px;
		font-size: 11px;
		line-height: 1.2;
		text-align: center;
		&.left {
			border-color: #49cdf0;
		}
		&.right {
			border-color: #f08a24;
		}
		&.empty,
		&.listed {
			display: none;
		}
		// The empty part of the frame under the feet is taken back, as in the list.
		.portrait {
			display: block;
			margin-bottom: -32px;
			pointer-events: none;
		}
		p {
			flex-direction: column;
			align-items: center;
			max-width: 100%;
			white-space: normal;
			overflow-wrap: anywhere;
		}
		strong {
			font-size: 11px;
		}
	}
}
</style>
