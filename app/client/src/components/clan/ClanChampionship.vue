<!-- Clan Championship tab of a clan: registration, the group table, the rounds and the finals. -->
<template>
	<div class="championship">
		<DZDisclaimer round help :content="$t('clanBattle.help')" />

		<template v-if="overview">
			<p v-if="!championship" class="status">
				{{ $t('clanBattle.championship.none') }}
				{{ $t('clanBattle.championship.next', { date: date(overview.nextRegistrationAt) }) }}
			</p>
			<template v-else>
				<div class="status">
					<p>{{ phaseText }}</p>
					<p v-if="championship.champion" class="champion">
						{{ $t('clanBattle.championship.champion', { clan: championship.champion.name }) }}
					</p>
					<p v-if="championship.phase === 'finished'">
						{{ $t('clanBattle.championship.next', { date: date(overview.nextRegistrationAt) }) }}
					</p>
					<template v-if="championship.phase === 'registration' && isOwnClan">
						<button
							v-if="championship.viewer.canRegister"
							class="button button--normal"
							type="button"
							:disabled="busy"
							@click="register"
						>
							{{ $t('clanBattle.championship.register') }}
						</button>
						<p v-else-if="championship.viewer.registered" class="ok">
							{{ $t('clanBattle.championship.registered') }}
						</p>
						<p v-else-if="registrationOpen" class="note">{{ $t('clanBattle.championship.officersOnly') }}</p>
					</template>
				</div>

				<!--
					The final phases first, once they start: a board as on the original site, one column per stage and
					one for the winner, each tie level with the two it comes from. The score opens the battle.
				-->
				<template v-if="bracket.length > 0">
					<h3>{{ $t('clanBattle.championship.finals') }}</h3>
					<div class="bracketScroll">
						<div
							class="bracket"
							:style="{
								gridTemplateColumns: `repeat(${bracket.length}, minmax(0, 1fr)) minmax(0, 0.9fr)`,
								gridTemplateRows: `auto repeat(${bracketRows}, 40px)`
							}"
						>
							<div
								v-for="(stage, column) in bracket"
								:key="`h${column}`"
								class="head"
								:style="{ gridColumn: column + 1 }"
							>
								{{ $t(`clanBattle.championship.stage.${stage.stage}`) }}
							</div>
							<div class="head" :style="{ gridColumn: bracket.length + 1 }">
								{{ $t('clanBattle.championship.winner') }}
							</div>
							<template v-for="(stage, column) in bracket" :key="`s${column}`">
								<div
									v-for="(tie, index) in stage.ties"
									:key="`t${column}-${index}`"
									class="tie"
									:class="{ live: tie.match?.status === 'active', mine: tieIsMine(tie.match) }"
									:style="{
										gridColumn: column + 1,
										gridRow: `${2 + index * (bracketRows / stage.ties.length)} / span ${bracketRows / stage.ties.length}`
									}"
								>
									<div v-for="side in tieSides(tie.match)" :key="side.key" class="entry" :class="{ out: side.out }">
										<RouterLink
											v-if="side.clan"
											class="clan"
											:to="{ name: 'ClanChampionship', params: { id: side.clan.clanId } }"
										>
											{{ side.clan.name }}
										</RouterLink>
										<span v-else class="clan none">{{ side.empty }}</span>
										<RouterLink
											v-if="tie.match?.battleId && side.clan"
											class="score"
											:to="{ name: 'ClanBattle', params: { id: tie.match.battleId } }"
										>
											{{ side.score }}
										</RouterLink>
									</div>
								</div>
							</template>
							<div class="tie champion" :style="{ gridColumn: bracket.length + 1, gridRow: `2 / span ${bracketRows}` }">
								<RouterLink
									v-if="championship.champion"
									class="clan"
									:to="{ name: 'ClanChampionship', params: { id: championship.champion.clanId } }"
								>
									{{ championship.champion.name }}
								</RouterLink>
							</div>
						</div>
					</div>
				</template>

				<!-- The group table of the original: the points, then the clan; the rest shows on hovering a row. -->
				<h3>{{ $t('clanBattle.championship.groupTitle') }}</h3>
				<p v-if="championship.standings.length === 0" class="empty">
					{{ $t('clanBattle.championship.noClans') }}
				</p>
				<table v-else class="group">
					<thead>
						<tr>
							<th class="points">{{ $t('clanBattle.championship.table.points') }}</th>
							<th class="name">{{ $t('clanBattle.championship.table.clan') }}</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="(row, index) in championship.standings"
							:key="row.clanId"
							:class="{ mine: row.clanId === clanId, through: index < finalists && championship.round > 0 }"
							v-tippy="{
								content: $t('clanBattle.championship.rowTip', {
									rank: index + 1,
									played: row.played,
									wins: row.wins,
									draws: row.draws,
									losses: row.losses,
									diff: row.scoreFor - row.scoreAgainst,
									rivals: row.opponentPoints ?? 0
								}),
								theme: 'small'
							}"
						>
							<td class="points"><i class="grip" />{{ row.points }}</td>
							<td class="name">
								<RouterLink :to="{ name: 'ClanChampionship', params: { id: row.clanId } }">{{ row.name }}</RouterLink>
							</td>
						</tr>
					</tbody>
				</table>

				<section v-for="round in groupRounds" :key="round.round" class="round">
					<h3>{{ $t('clanBattle.championship.round', { round: round.round }) }}</h3>
					<ChampionshipMatch v-for="match in round.matches" :key="match.id" :match="match" :clanId="clanId" />
				</section>
			</template>
		</template>
	</div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import {
	CLAN_CHAMPIONSHIP_FINALISTS,
	type ClanChampionshipMatchView,
	type ClanChampionshipOverview,
	type ClanChampionshipStage,
	type ClanChampionshipView,
	clanChampionshipStage
} from '@dinorpg/core/models/clan/clanChampionship.js';
import { ClanBattleService } from '../../services/clanBattle.service.js';
import { errorHandler } from '../../utils/errorHandler.js';
import DZDisclaimer from '../utils/DZDisclaimer.vue';
import ChampionshipMatch from './ChampionshipMatch.vue';

type Round = { round: number; matches: ClanChampionshipMatchView[] };
/** One box of the final phases' board; a tie still to come has no match yet. */
type BracketTie = { match: ClanChampionshipMatchView | null };
type BracketStage = { stage: ClanChampionshipStage; ties: BracketTie[] };
type BracketSide = {
	key: 'left' | 'right';
	clan: { clanId: number; name: string } | null;
	score: number;
	out: boolean;
	empty: string;
};

export default defineComponent({
	name: 'ClanChampionship',
	components: { ChampionshipMatch, DZDisclaimer },
	data() {
		return {
			overview: null as ClanChampionshipOverview | null,
			busy: false,
			finalists: CLAN_CHAMPIONSHIP_FINALISTS
		};
	},
	computed: {
		clanId(): number {
			return Number(this.$route.params.id);
		},
		championship(): ClanChampionshipView | null {
			return this.overview?.championship ?? null;
		},
		isOwnClan(): boolean {
			return this.championship?.viewer.clanId === this.clanId;
		},
		registrationOpen(): boolean {
			return (
				!!this.championship && new Date(this.championship.serverTime) < new Date(this.championship.registrationEndAt)
			);
		},
		rounds(): Round[] {
			const rounds = new Map<number, ClanChampionshipMatchView[]>();
			for (const match of this.championship?.matches ?? []) {
				rounds.set(match.round, [...(rounds.get(match.round) ?? []), match]);
			}
			return [...rounds].map(([round, matches]) => ({ round, matches }));
		},
		groupRounds(): Round[] {
			// The round being played first.
			return this.rounds.filter(round => round.round <= (this.championship?.groupRounds ?? 0)).reverse();
		},
		finalRounds(): (Round & { stage: ClanChampionshipStage })[] {
			return this.rounds
				.filter(round => round.round > (this.championship?.groupRounds ?? 0))
				.map(round => ({ ...round, stage: clanChampionshipStage(round.matches.length) }));
		},
		/**
		 * Every stage of the final phases from the first one played to the final, those still to come
		 * included (empty), so the board keeps its shape from the quarter-finals on.
		 */
		bracket(): BracketStage[] {
			const rounds = this.finalRounds;
			if (rounds.length === 0) return [];
			let ties = 1;
			while (ties < rounds[0].matches.length) ties *= 2;
			const stages: BracketStage[] = [];
			for (let index = 0; ties >= 1; index++, ties /= 2) {
				const bySlot = [...(rounds[index]?.matches ?? [])].sort((a, b) => a.slot - b.slot);
				stages.push({
					stage: clanChampionshipStage(ties),
					ties: Array.from({ length: ties }, (_, slot) => ({ match: bySlot[slot] ?? null }))
				});
			}
			return stages;
		},
		/** Two rows for each tie of the first stage: one per clan. */
		bracketRows(): number {
			return (this.bracket[0]?.ties.length ?? 1) * 2;
		},
		phaseText(): string {
			const championship = this.championship;
			if (!championship) return '';
			const key = 'clanBattle.championship.phase';
			const start = this.date(championship.startAt);
			switch (championship.phase) {
				case 'registration':
					return this.registrationOpen
						? this.$t(`${key}.registration`, { end: this.date(championship.registrationEndAt), start })
						: this.$t(`${key}.waiting`, { start });
				case 'groups':
					return this.$t(`${key}.groups`, { round: championship.round, total: championship.groupRounds });
				case 'finals': {
					const stage = this.finalRounds[this.finalRounds.length - 1]?.stage ?? 'final';
					return this.$t(`${key}.finals`, { stage: this.$t(`clanBattle.championship.stage.${stage}`) });
				}
				default:
					return this.$t(championship.round === 0 ? `${key}.cancelled` : `${key}.finished`);
			}
		}
	},
	watch: {
		'$route.params.id': {
			immediate: true,
			handler() {
				void this.load();
			}
		}
	},
	methods: {
		tieSides(match: ClanChampionshipMatchView | null): BracketSide[] {
			const decided =
				!!match && match.winnerClanId !== null && match.status !== 'active' && match.status !== 'scheduled';
			return (['left', 'right'] as const).map(key => {
				const clan = match?.[key] ?? null;
				return {
					key,
					clan,
					score: match?.[`${key}Score`] ?? 0,
					out: decided && !!clan && clan.clanId !== match?.winnerClanId,
					// A clan with no rival in its tie goes straight through.
					empty: match && !clan ? '—' : ''
				};
			});
		},
		tieIsMine(match: ClanChampionshipMatchView | null): boolean {
			return !!match && [match.left?.clanId, match.right?.clanId].includes(this.clanId);
		},
		async load() {
			if (!this.clanId) return;
			try {
				this.overview = await ClanBattleService.getChampionship();
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			}
		},
		async register() {
			if (this.busy) return;
			this.busy = true;
			try {
				this.overview = await ClanBattleService.registerChampionship();
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			} finally {
				this.busy = false;
			}
		},
		date(value: string): string {
			const instant = new Date(value);
			const day = instant.toLocaleDateString(this.$i18n.locale, { dateStyle: 'medium', timeZone: 'UTC' });
			const time = instant.toISOString().slice(11, 16);
			return `${day} · ${time} UTC`;
		}
	}
});
</script>

<style lang="scss" scoped>
.championship {
	padding: 6px 8px 10px;
}
h3,
h4 {
	margin: 12px 0 4px;
	color: #a5512d;
	font-family: Arial, sans-serif;
	font-variant: small-caps;
	font-weight: bold;
}
h3 {
	font-size: 16px;
	border-bottom: 1px solid #e0b27a;
}
h4 {
	margin: 0 0 4px;
	font-size: 13px;
	text-align: center;
}
.status {
	margin: 8px 0;
	padding: 8px 10px;
	border: 1px solid #c97d49;
	border-radius: 6px;
	background: #fce3bb;
	text-align: center;
	p {
		margin: 2px 0;
	}
	.button {
		margin-top: 6px;
	}
	.champion {
		color: #7b3a1c;
		font-size: 1.1em;
		font-weight: bold;
	}
	.ok {
		color: #2f7d1a;
		font-weight: bold;
	}
	.note {
		font-size: 0.85em;
		font-style: italic;
	}
}
.empty {
	text-align: center;
	font-style: italic;
}
// The group table of the original site: a narrow green-headed table, the points then the clan, the
// clan whose page this is on a dark row.
.group {
	min-width: min(100%, 320px);
	border-collapse: separate;
	border-spacing: 0 1px;
	font-size: 12px;
	th {
		padding: 14px 6px 3px;
		border-top: 4px solid #6a9b25;
		background: linear-gradient(#b9e45f, #79b52a 60%, #5e9a1c);
		box-shadow: inset 0 1px 0 rgb(255 255 255 / 45%);
		color: #fff;
		font-family: Arial, sans-serif;
		font-size: 13px;
		font-variant: small-caps;
		text-align: left;
		text-shadow: 0 1px 1px #3c5f10;
		& + th {
			border-left: 2px solid #f3dcb0;
		}
	}
	td {
		padding: 2px 6px;
		border-top: 1px solid #e9bf87;
		border-bottom: 1px solid #c98d52;
		background: #f6d6a4;
		color: #7b3a1c;
		& + td {
			border-left: 2px solid #fbe9c7;
		}
	}
	tbody tr:nth-child(even) td {
		background: #f9ddb0;
	}
	.points {
		width: 36px;
		white-space: nowrap;
		font-weight: bold;
	}
	// The little grip drawn left of each score on the original table.
	.grip {
		display: inline-block;
		width: 4px;
		height: 11px;
		margin-right: 5px;
		vertical-align: -1px;
		background: repeating-linear-gradient(#a8693a 0 1px, transparent 1px 3px);
		opacity: 0.8;
	}
	.name {
		min-width: 180px;
		a {
			color: #7b3a1c;
			font-variant: small-caps;
			font-weight: bold;
			text-decoration: underline;
		}
	}
	// The clans that would go through to the finals.
	.through td:first-child {
		box-shadow: inset 3px 0 0 #71b703;
	}
	.mine td {
		background: #8e3e1b !important;
		border-color: #6b2a10;
		color: #fff;
		a {
			color: #fff;
		}
		.grip {
			background: repeating-linear-gradient(#f3c79a 0 1px, transparent 1px 3px);
		}
	}
}
// The final phases' board: one column per stage and one for the winner, under brown headings. On a
// phone it keeps a readable width and is swiped sideways.
.bracketScroll {
	overflow-x: auto;
}
.bracket {
	display: grid;
	min-width: 560px;
	border: 1px solid #b7703f;
	background: #b7703f;
	gap: 1px;
	font-size: 11px;
	.head {
		grid-row: 1;
		padding: 2px 4px;
		background: linear-gradient(#a8552c, #8a3d1b);
		color: #fff;
		font-family: Arial, sans-serif;
		font-size: 12px;
		font-variant: small-caps;
		font-weight: bold;
		text-align: center;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tie {
		display: flex;
		flex-direction: column;
		min-width: 0;
		background: #fde4bb;
		&.mine {
			background: #fbdba8;
		}
		&.champion {
			justify-content: center;
			padding: 0 6px;
			// Its own height only, so it stands level with the final; there is room for a long name to wrap.
			.clan {
				flex: none;
				text-align: center;
				white-space: normal;
				overflow-wrap: anywhere;
			}
		}
	}
	// Each clan of a tie in its half, the score in a small white box at its right.
	.entry {
		display: flex;
		flex: 1 1 0;
		align-items: center;
		gap: 4px;
		min-height: 0;
		padding: 0 4px 0 5px;
		& + .entry {
			border-top: 1px solid #e5b97e;
		}
		&.out .clan {
			opacity: 0.7;
		}
	}
	.clan {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		color: #a5512d;
		font-variant: small-caps;
		font-weight: bold;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-decoration: underline;
		&.none {
			text-decoration: none;
		}
	}
	.score {
		flex: none;
		min-width: 26px;
		padding: 0 4px;
		border-radius: 2px;
		background: #fff8ea;
		box-shadow: inset 0 0 0 1px #e8c391;
		// As on the original board: the number centred in its box, in the brown of the clan names.
		color: #a5512d;
		font-weight: bold;
		text-align: center;
		text-decoration: none;
		&:hover {
			background: #fff;
			box-shadow: inset 0 0 0 1px #c97d49;
		}
	}
	.live .score {
		box-shadow: inset 0 0 0 1px #71b703;
	}
}
</style>
