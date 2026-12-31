<!-- The moves a Dinoz has left, its number large enough to read at a glance, and when it gets the next one. -->
<template>
	<i18n-t keypath="clanBattle.moves" tag="b" class="moves">
		<template #moves>
			<span class="count" :class="{ none: !unit.moves }">{{ unit.moves ?? 0 }}</span>
		</template>
	</i18n-t>
	<ClanBattleCountdown v-if="unit.nextMoveAt" :until="unit.nextMoveAt" :clockOffset="clockOffset" :format="nextMove" />
</template>

<script setup lang="ts">
import type { ClanBattleDinozView } from '@dinorpg/core/models/clan/clanBattle.js';

import ClanBattleCountdown from './ClanBattleCountdown.vue';

defineProps<{
	unit: ClanBattleDinozView;
	clockOffset: number;
	nextMove: (ms: number) => string;
}>();
</script>

<style lang="scss" scoped>
.count {
	display: inline-block;
	min-width: 20px;
	padding: 0 4px;
	border: 1px solid #7b2a12;
	border-radius: 10px;
	background: #b83a1c;
	color: #fff;
	font-size: 15px;
	line-height: 18px;
	text-align: center;
	box-sizing: border-box;
	&.none {
		border-color: #6d6257;
		background: #8d8175;
	}
}
</style>
