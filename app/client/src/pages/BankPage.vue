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
			<i18n-t
				v-if="hasEvent"
				:keypath="active.cdc && active.dojo ? 'cdcPick.invitation' : 'cdcPick.singleInvitation'"
				tag="p"
				scope="global"
				class="invitation"
			>
				<template #competition>{{ active.cdc ? 'CDC' : 'Inter-Dojo' }}</template>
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
			<li v-if="showPredictions" :class="{ active: tabSelected === 3 }">
				<button type="button" :aria-pressed="tabSelected === 3" @click="tabSelected = 3">
					{{ $t('cdcPick.tab') }}
				</button>
			</li>
		</ul>
		<template v-if="tabSelected === 1">
			<BankPredictions v-for="key in rewards" :key="key" :dojo="key === 'dojo'" rewards-only @board="updateBoard" />
		</template>
		<BankTreasureTicketExchange v-if="tabSelected === 1" />
		<BankSavings v-if="tabSelected === 2" />
		<template v-if="showPredictions && tabSelected === 3">
			<div class="events" role="group" :aria-label="$t('cdcPick.tab')">
				<button v-if="showCdc" type="button" :aria-pressed="eventKey === 'cdc'" @click="eventKey = 'cdc'">CDC</button>
				<button v-if="active.dojo" type="button" :aria-pressed="eventKey === 'dojo'" @click="eventKey = 'dojo'">
					Inter-Dojo
				</button>
			</div>
			<BankPredictions
				@board="updateBoard"
				:key="eventKey"
				:dojo="eventKey === 'dojo'"
				:rewards-only="!active[eventKey]"
			/>
		</template>
	</div>
</template>

<script lang="ts" scoped>
import type { PredictionBoard } from '@dinorpg/core/models/bank/championshipPrediction.js';
import type { AxiosRequestConfig } from 'axios';
import { BankService } from '../services/bank.service';
import { defineComponent } from 'vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import BankTreasureTicketExchange from '../components/bank/BankTreasureTicketExchange.vue';
import BankSavings from '../components/bank/BankSavings.vue';
import BankPredictions from '../components/bank/BankPredictions.vue';

const events = ['cdc', 'dojo'] as const;
type Competition = (typeof events)[number];
export default defineComponent({
	name: 'BankOfDinoland',
	components: {
		TitleHeader,
		BankPredictions,
		BankTreasureTicketExchange,
		BankSavings
	},
	data() {
		return {
			tabSelected: 1,
			eventKey: 'cdc' as Competition,
			timer: 0,
			checking: false,
			active: { cdc: false, dojo: false },
			won: { cdc: false, dojo: false },
			revision: { cdc: 0, dojo: 0 }
		};
	},
	computed: {
		hasEvent(): boolean {
			return this.active.cdc || this.active.dojo;
		},
		showCdc(): boolean {
			return this.active.cdc || this.won.cdc;
		},
		showPredictions(): boolean {
			return this.showCdc || this.active.dojo;
		},
		rewards() {
			return events.filter(key => !this.active[key] && this.won[key]);
		}
	},
	methods: {
		updateBoard(key: Competition, board: PredictionBoard) {
			this.revision[key]++;
			this.active[key] = !!board.round;
			this.won[key] = board.history.some(row => row.status === 'won');
			if (!this.showPredictions && this.tabSelected === 3) this.tabSelected = 1;
			if (this.eventKey === 'cdc' && !this.showCdc && this.active.dojo) this.eventKey = 'dojo';
			if (this.eventKey === 'dojo' && !this.active.dojo) this.eventKey = 'cdc';
		},
		async checkEvents(config?: AxiosRequestConfig) {
			if (this.checking || document.hidden) return;
			this.checking = true;
			try {
				await Promise.allSettled(
					events.map(async key => {
						const revision = this.revision[key];
						const board = await (key === 'cdc' ? BankService.predictions(config) : BankService.dojoBets(config));
						// A claim or a manual refresh may have completed during the check.
						if (this.revision[key] === revision) this.updateBoard(key, board);
					})
				);
			} finally {
				this.checking = false;
			}
		},
		/** Nobody asked for this one: the player goes on without the loading screen. */
		recheckEvents() {
			void this.checkEvents({ silent: true });
		}
	},
	mounted() {
		void this.checkEvents();
		this.timer = window.setInterval(this.recheckEvents, 60000);
		document.addEventListener('visibilitychange', this.recheckEvents);
	},
	beforeUnmount() {
		window.clearInterval(this.timer);
		document.removeEventListener('visibilitychange', this.recheckEvents);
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
.events {
	display: grid;
	grid-auto-flow: column;
	grid-auto-columns: 1fr;
	gap: 4px;
	max-width: 660px;
	margin: 8px auto;
	button {
		font:
			bold 15px 'Trebuchet MS',
			sans-serif;
		min-height: 44px;
		border-radius: 4px;
		color: #763411;
		cursor: pointer;
		background: linear-gradient(#fff0ba, #ebb267);
		border: 1px solid #ac602c;
		box-shadow: inset 0 0 0 1px #ffe1a0;
		padding: 3px;
	}
	button:enabled:hover {
		filter: brightness(1.08);
	}
	button[aria-pressed='true'] {
		background: linear-gradient(#bf5a27, #8b3318);
		color: #ffef9a;
		text-shadow: 0 1px #6a230b;
		box-shadow: inset 0 0 0 2px #ffbd55;
	}
	@media (max-width: 540px) {
		button {
			font-size: 14px;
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
