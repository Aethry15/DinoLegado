<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/market/Sell.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors from 2026-05-10 through 2026-05-27.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<DZDisclaimer help :content="$t('market.sellView.disclaimer')" />
	<h4>{{ $t('market.sellView.prepareYourOffer') }}</h4>
	<table>
		<tbody>
			<tr>
				<td>{{ $t('common.dinoz') }}</td>
				<td>
					<div class="df aic">
						<DZCheckbox
							id="sell-dinoz"
							v-model="sellDinoz"
							:disabled="isCursed || isRanked"
							@change="toggleSellDinoz"
						/>
						<label v-if="dinoz" for="sell-dinoz">
							{{ $t('market.sellView.sellYourDinoz') }}
							{{ dinoz.name }}
						</label>
					</div>
					<p v-if="isCursed" role="status">{{ $t('toast.demyomRestriction.sell') }}</p>
					<p v-else-if="isRanked" role="status">{{ $t('toast.rankedDinozNotSellable') }}</p>
				</td>
			</tr>
			<tr>
				<td>{{ $t('market.sellView.itemsAndIngredients') }}</td>
				<td>
					<div class="df fww">
						<div v-for="ingredient in ingredients" :key="`ingredient-${ingredient.ingredientId}`" class="item">
							<Tippy tag="img" theme="normal" :src="getImgURL('ingredients', ingredient.name)">
								<p>{{ $t(`ingredients.name.${ingredient.name}`) }}</p>
								<template #content>
									<h1>{{ $t(`ingredients.name.${ingredient.name}`) }}</h1>
									<p>{{ $t(`ingredients.description.${ingredient.name}`) }}</p>
								</template>
							</Tippy>
							<input
								type="text"
								inputmode="numeric"
								pattern="[0-9]*"
								autocomplete="off"
								class="count"
								:aria-label="$t(`ingredients.name.${ingredient.name}`)"
								:title="$t(`ingredients.name.${ingredient.name}`) + ' · ' + ingredient.quantity"
								:value="selectedItems[ingredient.name]?.count || ''"
								@focus="selectAmount"
								@input="typeQuantity($event, 'ingredient', ingredient)"
								@keydown.up.prevent="changeItemCount('ingredient', ingredient, 1)"
								@keydown.down.prevent="changeItemCount('ingredient', ingredient, -1)"
							/>
							<div class="change-count">
								<Tippy
									tag="img"
									theme="small"
									:src="getImgURL('icons', 'up', true)"
									@click="changeItemCount('ingredient', ingredient, 1)"
								>
									<template #content>{{ $t('market.sellView.add') }}</template>
								</Tippy>
								<Tippy
									tag="img"
									theme="small"
									:src="getImgURL('icons', 'down', true)"
									@click="changeItemCount('ingredient', ingredient, -1)"
								>
									<template #content>{{ $t('market.sellView.remove') }}</template>
								</Tippy>
							</div>
						</div>
						<div v-for="item in items" :key="`item-${item.itemId}`" class="item">
							<Tippy tag="img" theme="normal" :src="getImgURL('item', `item_${item.name}`)">
								<p>{{ $t(`items.name.${item.name}`) }}</p>
								<template #content>
									<h1>{{ $t(`items.name.${item.name}`) }}</h1>
									<p>{{ $t(`items.description.${item.name}`) }}</p>
								</template>
							</Tippy>
							<input
								type="text"
								inputmode="numeric"
								pattern="[0-9]*"
								autocomplete="off"
								class="count"
								:aria-label="$t(`items.name.${item.name}`)"
								:title="$t(`items.name.${item.name}`) + ' · ' + item.quantity"
								:value="selectedItems[item.name]?.count || ''"
								@focus="selectAmount"
								@input="typeQuantity($event, 'item', item)"
								@keydown.up.prevent="changeItemCount('item', item, 1)"
								@keydown.down.prevent="changeItemCount('item', item, -1)"
							/>
							<div class="change-count">
								<Tippy
									tag="img"
									theme="small"
									:src="getImgURL('icons', 'up', true)"
									@click="changeItemCount('item', item, 1)"
								>
									<template #content>{{ $t('market.sellView.add') }}</template>
								</Tippy>
								<Tippy
									tag="img"
									theme="small"
									:src="getImgURL('icons', 'down', true)"
									@click="changeItemCount('item', item, -1)"
								>
									<template #content>{{ $t('market.sellView.remove') }}</template>
								</Tippy>
							</div>
						</div>
					</div>
				</td>
			</tr>
			<tr>
				<td>{{ $t('market.sellView.offerMinimalValue') }}</td>
				<td>
					<DZDisclaimer help :content="$t('market.sellView.minimalValueDisclaimer', { minValue: MARKET_MIN_VALUE })" />
					<div class="total">
						<input
							class="price"
							type="text"
							inputmode="numeric"
							pattern="[0-9]*"
							autocomplete="off"
							:aria-label="$t('market.sellView.offerMinimalValue')"
							:value="totalValue || ''"
							placeholder="0"
							@focus="selectAmount"
							@input="typePrice"
						/>
					</div>
				</td>
			</tr>
			<tr>
				<td class="empty" />
				<td>
					<DZButton @click="createOffer">
						{{ $t('market.sellView.create') }}
					</DZButton>
				</td>
			</tr>
		</tbody>
	</table>
</template>

<script lang="ts">
import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import type { IngredientFiche } from '@dinorpg/core/models/ingredients/ingredientFiche.js';
import { itemList } from '@dinorpg/core/models/items/itemList.js';
import type { ItemFiche } from '@dinorpg/core/models/items/itemFiche.js';
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { defineComponent } from 'vue';
import { Tippy } from 'vue-tippy';

import DZButton from '../utils/DZButton.vue';
import DZCheckbox from '../utils/DZCheckbox.vue';
import DZDisclaimer from '../utils/DZDisclaimer.vue';
import { InventoryService } from '../../services';
import { MarketService } from '../../services/market.service';
import { dinozStore } from '../../store/dinozStore';
import { errorHandler } from '../../utils/errorHandler';
import { formatText } from '../../utils/formatText';
import { MARKET_MAX_ITEMS, MARKET_MIN_VALUE } from '../../utils/market';

type SellableIngredient = IngredientFiche & { quantity: number };
type SellableItem = ItemFiche & { quantity: number };

export default defineComponent({
	name: 'Sell',
	components: { DZButton, DZCheckbox, DZDisclaimer, Tippy },
	props: {
		changeTab: {
			type: Function,
			required: true
		}
	},
	data() {
		return {
			MARKET_MIN_VALUE,
			dStore: dinozStore(),
			dinoz: null as DinozFiche | null,
			ingredients: [] as SellableIngredient[],
			items: [] as SellableItem[],
			sellDinoz: false,
			selectedItems: {} as Record<string, { type: 'ingredient' | 'item'; count: number }>,
			totalValue: 0
		};
	},
	computed: {
		isCursed(): boolean {
			return this.dinoz?.status.some(status => status.statusId === DinozStatusId.CUSCOUZ_MALEDICTION) ?? false;
		},
		// A rank egg's Dinoz cannot be put up for sale.
		isRanked(): boolean {
			return !!this.dinoz?.clanEggRank;
		}
	},
	methods: {
		toggleSellDinoz() {
			this.totalValue = this.getTotalValue();
		},
		selectAmount(event: FocusEvent) {
			(event.target as HTMLInputElement).select();
		},
		readAmount(input: HTMLInputElement, previous: number): number | null {
			const raw = input.value;
			if (!/^[0-9]*$/.test(raw) || Number(raw) > 2147483647) {
				input.value = String(previous || '');
				input.select();
				this.$toast.open({ message: this.$t('market.sellView.integerOnly'), type: 'error' });
				return null;
			}
			return Number(raw);
		},
		typePrice(event: Event) {
			const input = event.target as HTMLInputElement;
			const next = this.readAmount(input, this.totalValue);
			if (next === null) return;
			this.totalValue = next;
			if (input.value !== String(next || '')) input.value = String(next || '');
		},
		typeQuantity(event: Event, type: 'ingredient' | 'item', item: SellableIngredient | SellableItem) {
			const input = event.target as HTMLInputElement;
			const current = this.selectedItems[item.name]?.count ?? 0;
			const next = this.readAmount(input, current);
			if (next === null) return;
			if (next !== current) this.changeItemCount(type, item, next - current);
			const accepted = this.selectedItems[item.name]?.count ?? 0;
			if (input.value !== String(accepted || '')) input.value = String(accepted || '');
			if (accepted !== next) input.select();
		},
		changeItemCount(type: 'ingredient' | 'item', item: SellableIngredient | SellableItem, value: number) {
			const name = item.name;
			if (!this.selectedItems[name]) {
				this.selectedItems[name] = { type, count: 0 };
			}
			const current = this.selectedItems[name].count;
			const nextCount = type === 'ingredient' && current === 0 && value === -1 ? item.quantity : current + value;
			if (nextCount < 0) return;
			if (nextCount > item.quantity) {
				this.$toast.open({
					message: formatText(this.$t('toast.market.notEnoughItems')),
					type: 'error'
				});
				return;
			}
			const positiveItems = Object.entries(this.selectedItems).filter(([, current]) => current.count > 0);
			if (this.selectedItems[name].count === 0 && nextCount > 0 && positiveItems.length >= MARKET_MAX_ITEMS) {
				this.$toast.open({
					message: formatText(this.$t('toast.market.tooManyItems', { items: MARKET_MAX_ITEMS })),
					type: 'error'
				});
				return;
			}
			this.selectedItems[name].count = nextCount;
			this.totalValue = this.getTotalValue();
		},
		getDinozValue(): number {
			if (!this.dinoz?.race) {
				return 0;
			}
			return Math.ceil(this.dinoz.race.price * this.dinoz.level ** 0.5);
		},
		getTotalValue() {
			const dinozValue = this.sellDinoz ? this.getDinozValue() : 0;
			const contentValue = Object.entries(this.selectedItems).reduce((total, [name, selected]) => {
				if (selected.count <= 0) return total;
				if (selected.type === 'ingredient') {
					const ingredient = this.ingredients.find(current => current.name === name);
					return total + (ingredient?.price ?? 0) * selected.count;
				}
				const item = this.items.find(current => current.name === name);
				return total + (item?.price ?? 0) * selected.count;
			}, 0);
			return dinozValue + contentValue;
		},
		async createOffer() {
			if (this.sellDinoz && this.isCursed) {
				errorHandler.handle('demyomRestriction.sell', this.$toast);
				return;
			}
			const calculatedValue = this.getTotalValue();
			if (
				!Number.isInteger(this.totalValue) ||
				this.totalValue > 2147483647 ||
				this.totalValue < calculatedValue ||
				calculatedValue < MARKET_MIN_VALUE
			) {
				this.$toast.open({
					message: formatText(this.$t('toast.market.minimalValueError')),
					type: 'error'
				});
				return;
			}
			if (this.sellDinoz && !this.dinoz?.race) {
				this.$toast.open({
					message: formatText(this.$t('toast.unknownDinoz')),
					type: 'error'
				});
				return;
			}
			const ingredients = Object.entries(this.selectedItems)
				.filter(([, selected]) => selected.type === 'ingredient' && selected.count > 0)
				.map(([name, selected]) => {
					const ingredient = this.ingredients.find(current => current.name === name);
					return {
						ingredientId: ingredient!.ingredientId,
						quantity: selected.count
					};
				});
			const items = Object.entries(this.selectedItems)
				.filter(([, selected]) => selected.type === 'item' && selected.count > 0)
				.map(([name, selected]) => {
					const item = this.items.find(current => current.name === name);
					return {
						itemId: item!.itemId,
						quantity: selected.count
					};
				});
			try {
				await MarketService.createOffer({
					total: this.totalValue,
					dinozId: this.sellDinoz ? this.dinoz?.id : null,
					items,
					ingredients
				});
				this.$toast.open({
					message: formatText(this.$t('toast.market.offerCreated')),
					type: 'success'
				});
				this.changeTab(0);
			} catch (error) {
				errorHandler.handle(error, this.$toast);
			}
		}
	},
	async mounted() {
		try {
			const currentDinozId = this.dStore.getCurrentDinozId;
			if (!currentDinozId) {
				this.$toast.open({
					message: formatText(this.$t('toast.selectADinozAtMarketFirst')),
					type: 'error'
				});
				this.$router.push({ name: 'NewsPage' });
				return;
			}
			const currentDinoz = this.dStore.getDinoz(currentDinozId);
			if (!currentDinoz) {
				this.$toast.open({
					message: formatText(this.$t('toast.unknownDinoz')),
					type: 'error'
				});
				this.$router.push({ name: 'NewsPage' });
				return;
			}
			this.dinoz = currentDinoz;
			const ingredients = await InventoryService.getAllIngredientsData();
			this.ingredients = ingredients
				.map(ingredient => ({
					...ingredientList[ingredient.id as keyof typeof ingredientList],
					quantity: ingredient.quantity
				}))
				.filter(ingredient => ingredient.quantity > 0);
			const items = await InventoryService.getAllItemsData();
			this.items = items
				.map(item => ({
					...itemList[item.id as keyof typeof itemList],
					quantity: item.quantity
				}))
				.filter(item => item.quantity > 0 && item.price && item.sellable !== false);
		} catch (error) {
			errorHandler.handle(error, this.$toast);
		}
	}
});
</script>

<style lang="scss" scoped>
h4 {
	background-color: #bc683c;
	color: #ffee92;
	font-variant: small-caps;
	padding: 2px 4px;
	font-weight: normal;
}
.price {
	box-sizing: border-box;
	width: 170px;
	max-width: 100%;
	height: 24px;
	padding: 2px 8px;
	font-weight: bold;
	color: #ffee92;
	border: none;
	background:
		url('../../assets/design/input/form_field_right.webp') right top / auto 100% no-repeat,
		url('../../assets/design/input/form_field_left.webp') left top / auto 100% no-repeat,
		url('../../assets/design/input/form_field_middle.webp') left top / auto 100% repeat-x;
	&::placeholder {
		color: #ffee92;
	}
	&:focus {
		outline: 2px solid #80380c;
	}
}
table {
	width: 95%;
	table-layout: fixed;
	align-self: center;
	td {
		font-size: 9pt;
		padding: 2px 4px;
		&:first-child {
			background-color: #ecbd84;
			color: #f8efa4;
			border-radius: 8px;
			padding: 4px 8px;
			text-align: center;
			width: 150px;
			&.empty {
				background-color: transparent;
			}
		}
		input[type='checkbox'] {
			margin-right: 5px;
		}
		label {
			cursor: pointer;
			user-select: none;
		}
		.item {
			display: flex;
			margin-right: 10px;
			& > img {
				background-color: #bc683c;
				padding: 1px;
			}
			.count {
				text-align: center;
				background: #914723;
				color: #fff7bc;
				font:
					bold 12px Arial,
					sans-serif;
				width: 44px;
				min-width: 0;
				height: 34px;
				box-sizing: border-box;
				border: 1px solid #ebd18b;
				border-radius: 0;
				padding: 1px;
				margin-left: -1px;
				&:focus {
					background: #fff4cf;
					color: #61290e;
					outline: 2px solid #80380c;
					z-index: 1;
				}
			}
			.change-count {
				display: flex;
				flex-direction: column;
				justify-content: center;
				img {
					cursor: pointer;
					user-select: none;
					&:hover {
						outline: 1px solid white;
						outline-offset: -1px;
					}
				}
			}
		}
	}
}
</style>
