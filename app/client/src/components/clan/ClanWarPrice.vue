<!-- Ingredients the clan has to pay; the ones it is short of, in red. -->
<template>
	<span class="price">
		<span
			v-for="line in lines"
			:key="line.name"
			:class="{ short: line.held < line.quantity }"
			v-tippy="{ content: `${$t(`ingredients.name.${line.name}`)}: ${line.held} / ${line.quantity}`, theme: 'small' }"
		>
			<img :src="getImgURL('ingredients', line.name)" :alt="$t(`ingredients.name.${line.name}`)" />
			{{ line.quantity }}
		</span>
	</span>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import type { ClanWarCost } from '@dinorpg/core/models/clan/clanWar.js';
import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';

export default defineComponent({
	name: 'ClanWarPrice',
	props: {
		cost: { type: Array as PropType<ClanWarCost>, required: true },
		treasure: { type: Object as PropType<Record<number, number>>, required: true }
	},
	computed: {
		lines() {
			return this.cost.map(({ ingredientId, quantity }) => ({
				name: ingredientList[ingredientId].name,
				quantity,
				held: this.treasure[ingredientId] ?? 0
			}));
		}
	}
});
</script>

<style lang="scss" scoped>
.price {
	display: inline-flex;
	flex-wrap: wrap;
	gap: 4px 8px;
	font-size: 12px;
	font-weight: bold;
	> span {
		display: inline-flex;
		align-items: center;
		gap: 3px;
	}
	img {
		width: 22px;
		height: 22px;
		object-fit: contain;
	}
	.short {
		color: #c22a12;
	}
}
</style>
