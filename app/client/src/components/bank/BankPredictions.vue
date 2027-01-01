<template>
	<section v-if="!rewardsOnly || (!board?.round && records.length)" class="dz-box predictions" :aria-busy="busy">
		<h3>
			<img :src="getImgURL('icons', 'info_button')" alt="" />{{
				$t(war ? 'dojoPick.war' : dojo ? 'dojoPick.title' : 'cdcPick.title')
			}}<img :src="getImgURL('icons', 'info_button')" alt="" />
		</h3>
		<p v-if="war || (!rewardsOnly && board && !board.round)" class="empty" role="status">{{ $t('cdcPick.none') }}</p>
		<div v-if="board?.round" class="prizes">
			<span><img :src="getImgURL('item', 'item_box_rare')" alt="" />{{ $t('cdcPick.box') }}</span>
			<strong>+</strong>
			<span><img :src="getImgURL('item', 'item_clan_egg_a')" alt="" />{{ $t('cdcPick.egg', { chance: chance }) }}</span>
		</div>
		<p v-if="board?.round" class="intro">
			{{ $t(dojo ? 'dojoPick.rules' : paidCdc ? 'dojoPick.cdcRules' : 'cdcPick.rules') }}
		</p>
		<div v-if="board" class="content">
			<p v-if="board.round && (dojo || paidCdc)" class="locked">
				{{
					$t('dojoPick.balance', { gold: balance.toLocaleString($i18n.locale), pot: pot.toLocaleString($i18n.locale) })
				}}
			</p>
			<div v-if="board.round" class="round">
				<b>{{ $t('cdcPick.round', { n: board.round }) }}</b>
				<span v-if="dojo && deadline" class="countdown"
					><img :src="getImgURL('icons', 'small_hourglass')" alt="" />{{ $t('dojoPick.remaining') }}
					<strong role="timer">{{ remaining }}</strong></span
				>
				<span v-if="deadline" :class="{ kickoff: dojo }"
					><img v-if="!dojo" :src="getImgURL('icons', 'small_hourglass')" alt="" />{{
						$t('cdcPick.closes', { when: date(deadline) })
					}}</span
				>
			</div>
			<div v-if="current" class="locked" role="status">
				<strong>✓ {{ $t('cdcPick.saved', { clan: current.pickedName }) }}</strong>
				<div>{{ current.leftName }} vs. {{ current.rightName }}</div>
			</div>
			<div v-else-if="matches.length" :class="{ wager: dojo }">
				<div class="tools" v-if="dojo">
					<label class="search"
						><img :src="getImgURL('icons', 'search')" alt="" /><input
							type="search"
							v-model="query"
							@input="page = 1"
							:placeholder="$t('dojoPick.search')"
							:aria-label="$t('dojoPick.search')"
					/></label>
					<span class="count" role="status">{{ $t('dojoPick.count', { n: filtered.length }, filtered.length) }}</span>
					<nav v-if="pages > 1" :aria-label="$t('dojoPick.pages')">
						<button
							type="button"
							v-for="n in pages"
							:key="n"
							:aria-current="n === activePage ? 'page' : undefined"
							@click="page = n"
						>
							{{ n }}
						</button>
					</nav>
				</div>

				<div class="matches" role="group" :aria-label="$t(dojo ? 'dojoPick.choose' : 'cdcPick.choose')">
					<p v-if="!visibleMatches.length" class="empty">{{ $t('dojoPick.empty') }}</p>
					<div v-for="match in visibleMatches" :key="match.matchId">
						<time v-if="!deadline" :datetime="match.startAt">{{ date(match.startAt) }}</time>
						<div class="pair">
							<template v-for="(clan, i) in [match.left, match.right]" :key="clan.id">
								<span v-if="i" class="vs">VS</span>
								<button
									type="button"
									:aria-pressed="chosen?.id === clan.id && match.matchId === pick?.matchId"
									:disabled="busy"
									@click="pick = { matchId: match.matchId, clanId: clan.id }"
								>
									{{ clan.name }}
								</button>
							</template>
						</div>
					</div>
				</div>
				<div :class="{ confirmation: dojo || paidCdc }">
					<p class="selection" aria-live="polite">
						{{
							chosen
								? $t(dojo || paidCdc ? 'dojoPick.confirmHint' : 'cdcPick.confirmHint', { clan: chosen.name })
								: $t(dojo ? 'dojoPick.choose' : 'cdcPick.choose')
						}}
					</p>
					<DZButton :disabled="!chosen || busy" @click="submit">{{
						$t(dojo || paidCdc ? 'dojoPick.confirm' : 'cdcPick.confirm')
					}}</DZButton>
				</div>
			</div>
			<p v-else-if="board.round" class="empty" role="status">{{ $t('cdcPick.noMatch') }}</p>
			<p v-if="board.round" class="note">{{ $t(dojo ? 'dojoPick.result' : 'cdcPick.result') }}</p>
			<template v-if="records.length">
				<h4>{{ $t(dojo ? 'dojoPick.history' : 'cdcPick.history') }}</h4>
				<article v-for="row in records" :key="row.matchId" class="record">
					<div class="summary">
						<small>{{ $t('cdcPick.round', { n: row.round }) }} · {{ date(row.createdAt) }}</small>
						<strong>{{ row.leftName }} vs. {{ row.rightName }}</strong>
						<span>{{ $t('cdcPick.picked', { clan: row.pickedName }) }}</span>
						<span v-if="row.status === 'missed'">{{ $t('cdcPick.winner', { clan: row.winnerName }) }}</span>
					</div>
					<div class="result" :class="row.status">
						<b>{{ $t(dojo && row.status === 'draw' ? 'dojoPick.refund' : 'cdcPick.' + row.status) }}</b>
						<span v-if="row.status === 'won' || row.status === 'claimed'" class="reward">
							<img :src="getImgURL('item', 'item_box_rare')" :alt="$t('cdcPick.box')" />
							<template v-if="row.eggRank">
								+ <img :src="getImgURL('item', 'item_clan_egg_' + row.eggRank.toLowerCase())" alt="" />
								{{ $t('cdcPick.rank', { rank: row.eggRank }) }}
							</template>
						</span>
						<DZButton v-if="row.status === 'won'" :disabled="busy" @click="claim(row.matchId)">{{
							$t('cdcPick.collect')
						}}</DZButton>
					</div>
				</article>
			</template>
		</div>
		<p v-else-if="busy" role="status">{{ $t('common.loading') }}</p>
		<button type="button" v-if="!rewardsOnly && !war && !busy" class="reload" @click="refresh()">
			{{ $t('cdcPick.refresh') }}
		</button>
	</section>
</template>

<script lang="ts">
import {
	PREDICTION_EGG_PERCENT,
	type ChampionshipPick,
	type PredictionBoard,
	type PredictionMatch
} from '@dinorpg/core/models/bank/championshipPrediction.js';
import type { AxiosRequestConfig } from 'axios';
import { defineComponent } from 'vue';
import { userStore } from '../../store/userStore';
import { BankService } from '../../services/bank.service';
import { errorHandler } from '../../utils/errorHandler';
import { getImgURL } from '../../utils/getImgURL';
import DZButton from '../utils/DZButton.vue';

const PAGE_SIZE = 8;
function normalizeName(value: string) {
	return value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
export default defineComponent({
	name: 'BankPredictions',
	components: { DZButton },
	props: { dojo: Boolean, war: Boolean, rewardsOnly: Boolean },
	emits: ['board'],
	data() {
		return {
			query: '',
			page: 1,
			pot: 0,
			balance: 0,
			board: null as PredictionBoard | null,
			pick: null as ChampionshipPick | null,
			busy: false,
			chance: PREDICTION_EGG_PERCENT,
			now: 0,
			offset: 0,
			nextCheck: 0,
			timer: 0
		};
	},
	computed: {
		paidCdc(): boolean {
			return !this.dojo && !!this.board?.cost;
		},
		matches(): PredictionMatch[] {
			if (!this.board?.round) return [];
			return this.board.matches.filter(m => Date.parse(m.startAt) > this.now) ?? [];
		},
		filtered(): PredictionMatch[] {
			const q = normalizeName(this.query);
			if (!this.dojo || !q) return this.matches;
			return this.matches.filter(m => [m.left, m.right].some(p => normalizeName(p.name).includes(q)));
		},
		pages(): number {
			return Math.ceil(this.filtered.length / PAGE_SIZE);
		},
		activePage(): number {
			return Math.max(1, Math.min(this.page, this.pages));
		},
		visibleMatches(): PredictionMatch[] {
			if (!this.dojo) return this.matches;
			const start = (this.activePage - 1) * PAGE_SIZE;
			return this.filtered.slice(start, start + PAGE_SIZE);
		},
		remaining(): string {
			const seconds = this.deadline ? Math.max(0, Math.ceil((Date.parse(this.deadline) - this.now) / 1000)) : 0;
			return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
				.map(n => String(n).padStart(2, '0'))
				.join(':');
		},
		deadline(): string | null {
			const first = this.matches[0]?.startAt;
			return first && this.matches.every(m => m.startAt === first) ? first : null;
		},
		chosen() {
			const m = this.matches.find(m => m.matchId === this.pick?.matchId);
			return m && [m.left, m.right].find(c => c.id === this.pick?.clanId);
		},
		current() {
			if (!this.board?.round) return;
			return this.board.history.find(p => p.matchId === this.board?.currentPickId && p.status === 'pending');
		},
		records() {
			if (this.rewardsOnly) return this.board?.history.filter(row => row.status === 'won') ?? [];
			return this.board?.history.filter(p => p.matchId !== this.current?.matchId) ?? [];
		}
	},
	methods: {
		getImgURL,
		date(value: string) {
			const time = new Date(value);
			const day = time.toLocaleDateString(this.$i18n.locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
			return day + ' · ' + time.toISOString().slice(11, 16) + ' UTC';
		},
		async run(request: () => Promise<PredictionBoard>) {
			if (this.busy) return;
			this.busy = true;
			try {
				const response = await request();
				this.page = 1;
				this.query = '';
				this.board = response;
				this.$emit('board', this.dojo ? 'dojo' : 'cdc', response);
				this.nextCheck = Date.now() + 60000;
				if (response.gold !== undefined && response.pot !== undefined) {
					this.pot = response.pot;
					this.balance = response.gold;
					userStore().setGold(response.gold);
				}
				this.now = Math.max(this.now, Date.parse(response.serverTime));
				this.offset = this.now - Date.now();
				this.pick = null;
			} catch (err) {
				errorHandler.handle(err, this.$toast);
			} finally {
				this.busy = false;
			}
		},
		refresh(config?: AxiosRequestConfig) {
			return this.run(() => (this.dojo ? BankService.dojoBets(config) : BankService.predictions(config)));
		},
		submit() {
			this.now = Math.max(this.now, Date.now() + this.offset);
			const pick = this.pick;
			if (pick && this.chosen)
				return this.run(() =>
					this.dojo
						? BankService.betDojo({ matchId: pick.matchId, pickLeft: pick.clanId === 1 })
						: BankService.predict(this.paidCdc ? { ...pick, acceptedCost: this.board?.cost } : pick)
				);
		},
		claim(matchId: number) {
			return this.run(() => (this.dojo ? BankService.claimDojo(matchId) : BankService.claimPrediction(matchId)));
		}
	},
	mounted() {
		if (this.war) return;
		void this.refresh();
		this.timer = window.setInterval(() => {
			if (!this.board) return;
			this.now = Math.max(this.now, Date.now() + this.offset);
			// Refresh results only while waiting, without interrupting a selection.
			if (
				!this.busy &&
				!this.matches.length &&
				!document.hidden &&
				Date.now() >= this.nextCheck &&
				(this.board.round || this.board.history.some(p => p.status === 'pending'))
			) {
				this.nextCheck = Date.now() + 60000;
				void this.refresh({ silent: true });
			}
		}, 1000);
	},
	beforeUnmount() {
		window.clearInterval(this.timer);
	}
});
</script>

<style lang="scss" scoped>
.predictions {
	width: min(660px, 100%);
	box-sizing: border-box;
	text-align: center;
	margin: 0 auto;
	padding: 0 14px 12px;
	color: #fff4d0;
	font:
		14px/1.3 'Trebuchet MS',
		Arial,
		sans-serif;
	overflow-wrap: anywhere;
	h3 {
		justify-content: space-evenly;
		margin: 0 0 19px;
		font-size: 15px;
		line-height: 19px;
	}
	p {
		margin: 9px 0;
	}
	.prizes,
	.prizes span,
	.reward,
	.round,
	.round span,
	.pair,
	.record {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}
	.prizes {
		background: #903f23;
		border: 1px solid #ecb261;
		box-shadow: inset 0 1px 3px #662709;
		color: #fff39e;
		padding: 7px 6px;
		gap: 18px;
		font-weight: bold;
		img {
			width: 32px;
			height: 32px;
		}
		strong {
			color: #f9c465;
			font-size: 18px;
		}
	}
	.intro {
		max-width: 490px;
		margin: 10px auto 12px;
	}
	.round,
	h4 {
		background: #a55229;
		color: #fff2ab;
		padding: 5px 10px;
		border-top: 1px solid #f1b574;
		border-bottom: 1px solid #90411e;
		font-size: 14px;
		text-align: left;
	}
	.round {
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 4px;
	}
	.round span {
		font-size: 13px;
		gap: 4px;
		color: #fff5d8;
	}

	.round .countdown strong {
		font-variant-numeric: tabular-nums;
		color: #fff5a0;
		font-size: 15px;
	}
	.tools {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px;
		background: #c97b43;
		color: #fff4bb;
		font-weight: bold;
		.search {
			display: flex;
			align-items: center;
			background: #fff4d4;
			box-shadow: inset 0 1px 3px #c99762;
			border: 1px solid #8a421e;
			border-radius: 4px;
			padding: 0 8px;
			flex: 1;
			min-width: 0;
			gap: 6px;
		}
		.search:focus-within {
			outline: 2px solid #ffdf68;
		}
		img {
			width: 17px;
			height: 17px;
		}
		input {
			padding: 0;
			min-width: 0;
			width: 100%;
			height: 34px;
			border: 0;
			background: transparent;
			color: #642e10;
			font: inherit;
			outline: none;
		}
		input::placeholder {
			font-weight: normal;
			color: #8b5a33;
		}
		nav {
			display: flex;
			gap: 4px;
		}
		button {
			cursor: pointer;
			min-width: 36px;
			min-height: 36px;
			background: linear-gradient(#fff0bc, #eda858);
			border: 1px solid #8b411b;
			border-radius: 4px;
			box-shadow: inset 0 0 0 1px #ffe4a0;
			color: #732f15;
			font-weight: bold;
		}
		button:hover {
			background: #fff1cc;
		}
		button[aria-current] {
			color: #fff7ba;
			background: #843618;
			box-shadow: inset 0 0 0 1px #f2bf5f;
		}
	}
	.confirmation {
		position: sticky;
		bottom: 0;
		z-index: 2;
		background: #943f21;
		border-top: 1px solid #ffcd76;
		box-shadow: 0 -2px 4px #78301035;
		padding: 9px 12px calc(9px + env(safe-area-inset-bottom, 0px));
		display: flex;
		align-items: center;
		gap: 12px;
		justify-content: space-between;
		.selection {
			margin: 0;
			text-align: left;
			font-size: 13px;
		}
		.button {
			flex-shrink: 0;
		}
	}
	.wager .pair button {
		scroll-margin-bottom: 150px;
	}
	.matches {
		background: #e8b475;
		padding: 7px;
		display: grid;
		gap: 5px;
	}
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr);
		gap: 5px;
		button {
			position: relative;
			min-height: 39px;
			border: 1px solid #b77536;
			padding: 6px 8px;
			cursor: pointer;
			font-weight: bold;
			color: #773315;
			border-radius: 4px;
			box-shadow:
				inset 0 0 0 1px #fff4bc,
				0 1px 1px #94511a66;
			background: linear-gradient(#fff0bf, #f8d89a);
			&:hover {
				background: #fff6c2;
			}
			&[aria-pressed='true'] {
				background: linear-gradient(#8eba29, #608a11);
				color: white;
				text-shadow: 0 1px #41590e;
				border-color: #45650b;
				box-shadow: inset 0 0 0 1px #def486;
				&::before {
					content: '✓ ';
				}
			}
		}
	}
	.vs,
	time {
		font-weight: bold;
		font-size: 12px;
		color: #913f17;
	}
	.selection {
		font-weight: bold;
		color: #fff5af;
	}
	.note {
		font-size: 12px;
	}
	.locked,
	.empty {
		padding: 12px 7px;
		background: #f9dc9f;
		color: #703616;
	}
	.locked strong {
		display: block;
		margin-bottom: 3px;
	}
	h4 {
		margin: 12px 0 0;
	}
	.record {
		padding: 10px;
		justify-content: space-between;
		text-align: left;
		border-bottom: 1px solid #cf8f55;
		background: #fbe3b6;
		color: #793d22;
	}
	.result,
	.summary {
		display: grid;
		gap: 3px;
		min-width: 0;
	}
	.result {
		text-align: center;
		justify-items: center;
	}
	.won,
	.claimed {
		color: #4b690d;
	}
	.reward {
		font-size: 13px;
		font-weight: bold;
		gap: 3px;
	}
	.reward img {
		width: 26px;
		height: 26px;
	}
	.reload {
		cursor: pointer;
		font-size: 13px;
		background: none;
		border: 0;
		text-decoration: underline;
		color: #fff4c1;
		padding: 8px;
	}
	button:focus-visible {
		outline: 2px solid #452205;
		outline-offset: 1px;
	}
}
@media (max-width: 540px) {
	.predictions {
		padding: 0 9px 9px;
		.prizes {
			gap: 5px;
			font-size: 13px;
			display: grid;
			grid-template-columns: 1fr auto 1fr;
		}
		.prizes span {
			flex-direction: column;
			gap: 3px;
		}
		.tools {
			flex-wrap: wrap;
			gap: 7px;
			justify-content: space-between;
			.search {
				flex-basis: 100%;
			}
			input {
				font-size: 16px;
			}
			button {
				min-width: 39px;
				min-height: 39px;
			}
			.count {
				font-size: 13px;
			}
		}
		.confirmation {
			flex-direction: column;
			gap: 7px;
			padding-inline: 8px;
			.selection {
				text-align: center;
			}
		}
		.round:has(.countdown) {
			display: grid;
			grid-template-columns: auto auto;
			justify-content: space-between;
			align-items: center;
			.kickoff {
				grid-column: 1/-1;
				justify-content: center;
				font-size: 12px;
			}
		}
		.round {
			justify-content: center;
			flex-direction: column;
		}
		.pair {
			grid-template-columns: minmax(0, 1fr) 19px minmax(0, 1fr);
			gap: 2px;
		}
		.pair button {
			min-height: 46px;
			padding: 4px 5px;
			font-size: 13px;
		}
		.record {
			flex-direction: column;
			text-align: center;
		}
	}
}
</style>
