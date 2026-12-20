<template>
	<TitleHeader :title="$t('pageTitle.bank')" :header="formatContent($t(`bank.title`))" />
	<div class="bank">
		<div class="dz-box bankDesc">
			<h3 class="bankName">
				<img :src="getImgURL('icons', 'info_button')" alt="info_button" />
				{{ $t('bank.banker') }}
				<img :src="getImgURL('icons', 'info_button')" alt="info_button" />
			</h3>
			<img class="art" src="../assets/shop/bank_lucrecia.webp" :alt="$t('bank.banker')" />
			<p class="shopText">{{ $t('bankR6.description', { name: $t('bank.banker') }) }}</p>
			<i18n-t keypath="cdcPick.invitation" tag="p" scope="global" class="invitation">
				<template #tab>
					<button type="button" class="pickLink" @click="tabSelected = 3">{{ $t('cdcPick.tab') }}</button>
				</template>
			</i18n-t>
		</div>
	</div>
	<div class="infos">
		<ul class="onglets">
			<li :class="tabSelected === 1 ? 'active' : ''">
				<button type="button" :aria-pressed="tabSelected === 1" @click="tabSelected = 1">
					{{ $t('bank.tabs.conversion') }}
				</button>
			</li>
			<li :class="tabSelected === 2 ? 'active' : ''">
				<button type="button" :aria-pressed="tabSelected === 2" @click="tabSelected = 2">
					{{ $t('bank.tabs.savings') }}
				</button>
			</li>
			<li :class="{ active: tabSelected === 3 }">
				<button type="button" :aria-pressed="tabSelected === 3" @click="tabSelected = 3">
					{{ $t('cdcPick.tab') }}
				</button>
			</li>
		</ul>
		<BankTreasureTicketExchange v-if="tabSelected === 1" />
		<BankSavings v-if="tabSelected === 2" />
		<BankPredictions v-if="tabSelected === 3" />
	</div>
</template>

<script lang="ts" scoped>
import { defineComponent } from 'vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import BankTreasureTicketExchange from '../components/bank/BankTreasureTicketExchange.vue';
import BankSavings from '../components/bank/BankSavings.vue';
import BankPredictions from '../components/bank/BankPredictions.vue';

export default defineComponent({
	name: 'BankOfDinoland',
	components: {
		TitleHeader,
		BankPredictions,
		BankTreasureTicketExchange,
		BankSavings
	},
	data() {
		return { tabSelected: 1 };
	}
});
</script>

<style lang="scss" scoped>
.bank {
	display: flex;
	align-self: center;
	flex-direction: column;
	align-items: center;
	gap: 15px;
	.bankDesc {
		font-style: italic;
		color: #ffee92;
		font-size: 10pt;
		display: grid;
		grid-template-rows: 17px auto 1fr;
		grid-template-columns: 170px 1fr;
		grid-template-areas: 'top top' 'left center' 'left invitation';
		min-height: 160px;
		max-width: 95%;
		padding-right: 10px;
		padding-bottom: 10px;
		.art {
			grid-area: left;
			place-self: start center;
			margin-top: 14px;
			width: 128px;
			aspect-ratio: 1;
			object-fit: cover;
			object-position: center top;
			box-sizing: border-box;
			border: 2px solid #f7cc61;
			outline: 1px solid #733219;
			background:
				radial-gradient(ellipse at 50% 70%, #f5ac63, transparent 70%),
				linear-gradient(145deg, #301c45, #77324d 55%, #412238);
		}
		.shopText,
		.invitation {
			margin: 0 6px 0 0;
			line-height: 1.25;
		}
		.shopText {
			grid-area: center;
			margin-top: 14px;
		}
		.invitation {
			grid-area: invitation;
			margin-top: 8px;
		}
		.pickLink {
			font: inherit;
			font-weight: bold;
			color: #fffbea;
			background: none;
			padding: 0;
			border: 0;
			text-decoration: underline;
			text-underline-offset: 2px;
			cursor: pointer;
		}
		.bankName {
			grid-area: top;
			justify-self: stretch;
			align-self: center;
			justify-content: space-evenly;
		}
	}
}
.onglets {
	list-style: none;
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	padding: 0 0 0 4%;
	margin: 14px auto 0;
	max-width: 640px;
	align-self: center;
	background-color: transparent;
	background-image: url('../assets/design/tabs/tabsBg.webp');
	background-repeat: no-repeat;
	background-size: 100% 100%;
	border-bottom: 1.2px solid #ffe7aa;
	li {
		float: left;
		position: relative;
		margin-right: 5px;
		cursor: pointer;
		:hover {
			color: white;
		}
		&.active {
			button {
				background-color: #ffd88f;
				color: #743219;
				font-weight: bold;
				border-left-color: #ffe7aa;
				border-top-color: #ffe7aa;
				border-bottom: 1px solid #d69e68;
			}
		}
		button {
			cursor: pointer;
			font-family: inherit;
			min-height: 27px;
			border-bottom: 0;
			color: #fff1c9;
			text-decoration: none;
			padding-left: 5px;
			padding-right: 5px;
			background-color: #994622;
			border-right: 1px solid black;
			border-left: 1px solid #d39a65;
			border-top: 1px solid #d39a65;
			font-size: 10pt;
			border-radius: 0px;
		}
	}
}
@media (max-width: 540px) {
	.bank .bankDesc {
		grid-template-columns: 31% 1fr;
		grid-template-areas: 'top top' 'left center' 'invitation invitation';
		grid-template-rows: 17px auto auto;
		min-height: 0;
		padding: 0 6px 10px;
		.art {
			width: 90%;
		}
		.shopText {
			margin-top: 10px;
		}
		.invitation {
			margin: 10px 7px 3px;
		}
	}
	.onglets {
		padding-left: 0;
		li {
			margin-right: 2px;
		}
		li button {
			min-height: 34px;
			padding: 0 4px;
			font-size: 13px;
		}
	}
}
</style>
