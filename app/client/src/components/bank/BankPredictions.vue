<template>
	<section class="dz-box predictions" :aria-busy="busy">
		<h3>
			<img :src="getImgURL('icons', 'info_button')" alt="" />{{ $t('cdcPick.title')
			}}<img :src="getImgURL('icons', 'info_button')" alt="" />
		</h3>
		<div class="prizes">
			<span><img :src="getImgURL('item', 'item_box_rare')" alt="" />{{ $t('cdcPick.box') }}</span>
			<strong>+</strong>
			<span><img :src="getImgURL('item', 'item_clan_egg_a')" alt="" />{{ $t('cdcPick.egg', { chance: chance }) }}</span>
		</div>
		<p class="intro">{{ $t('cdcPick.rules') }}</p>
		<div v-if="board" class="content">
			<div v-if="board.round" class="round">
				<b>{{ $t('cdcPick.round', { n: board.round }) }}</b>
				<span v-if="deadline"
					><img :src="getImgURL('icons', 'small_hourglass')" alt="" />{{
						$t('cdcPick.closes', { when: date(deadline) })
					}}</span
				>
			</div>
			<div v-if="current" class="locked" role="status">
				<strong>✓ {{ $t('cdcPick.saved', { clan: current.pickedName }) }}</strong>
				<div>{{ current.leftName }} vs. {{ current.rightName }}</div>
			</div>
			<template v-else-if="matches.length">
				<div class="matches" role="group" :aria-label="$t('cdcPick.choose')">
					<div v-for="match in matches" :key="match.matchId">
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
				<p class="selection" aria-live="polite">
					{{ chosen ? $t('cdcPick.confirmHint', { clan: chosen.name }) : $t('cdcPick.choose') }}
				</p>
				<DZButton :disabled="!chosen || busy" @click="submit">{{ $t('cdcPick.confirm') }}</DZButton>
			</template>
			<p v-else class="empty">{{ $t(board.round ? 'cdcPick.noMatch' : 'cdcPick.none') }}</p>
			<p v-if="board.round" class="note">{{ $t('cdcPick.result') }}</p>
			<template v-if="records.length">
				<h4>{{ $t('cdcPick.history') }}</h4>
				<article v-for="row in records" :key="row.matchId" class="record">
					<div class="summary">
						<small>{{ $t('cdcPick.round', { n: row.round }) }} · {{ date(row.createdAt) }}</small>
						<strong>{{ row.leftName }} vs. {{ row.rightName }}</strong>
						<span>{{ $t('cdcPick.picked', { clan: row.pickedName }) }}</span>
						<span v-if="row.status === 'missed'">{{ $t('cdcPick.winner', { clan: row.winnerName }) }}</span>
					</div>
					<div class="result" :class="row.status">
						<b>{{ $t('cdcPick.' + row.status) }}</b>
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
		<button type="button" v-if="!busy" class="reload" @click="refresh">{{ $t('cdcPick.refresh') }}</button>
	</section>
</template>

<script lang="ts">
import {
	PREDICTION_EGG_PERCENT,
	type ChampionshipPick,
	type PredictionBoard,
	type PredictionMatch
} from '@dinorpg/core/models/bank/championshipPrediction.js';
import { defineComponent } from 'vue';
import { BankService } from '../../services/bank.service';
import { errorHandler } from '../../utils/errorHandler';
import { getImgURL } from '../../utils/getImgURL';
import DZButton from '../utils/DZButton.vue';

export default defineComponent({
	name: 'BankPredictions',
	components: { DZButton },
	data() {
		return {
			board: null as PredictionBoard | null,
			pick: null as ChampionshipPick | null,
			busy: false,
			chance: PREDICTION_EGG_PERCENT,
			now: 0,
			offset: 0,
			timer: 0
		};
	},
	computed: {
		matches(): PredictionMatch[] {
			return this.board?.matches.filter(m => Date.parse(m.startAt) > this.now) ?? [];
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
			return this.board?.history.find(p => p.matchId === this.board?.currentPickId && p.status === 'pending');
		},
		records() {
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
				this.board = await request();
				this.offset = Date.parse(this.board.serverTime) - Date.now();
				this.now = Date.now() + this.offset;
				this.pick = null;
			} catch (err) {
				errorHandler.handle(err, this.$toast);
			} finally {
				this.busy = false;
			}
		},
		refresh() {
			return this.run(() => BankService.predictions());
		},
		submit() {
			const pick = this.pick;
			if (pick && this.chosen) return this.run(() => BankService.predict(pick));
		},
		claim(matchId: number) {
			return this.run(() => BankService.claimPrediction(matchId));
		}
	},
	mounted() {
		void this.refresh();
		this.timer = window.setInterval(() => {
			this.now = Date.now() + this.offset;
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
