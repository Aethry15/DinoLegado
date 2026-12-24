<!-- One battle of the Clan Championship: the board, the score and the viewer's Dinoz. -->
<template>
	<TitleHeader :title="$t('clanBattle.pageTitle')" :header="$t('clanBattle.title')" />
	<div v-if="battle" class="battle">
		<div class="bar scoreBar">
			<RouterLink class="clanName left" :to="{ name: 'ClanChampionship', params: { id: battle.left.clanId } }">
				{{ battle.left.name }}
			</RouterLink>
			<span v-if="battle.status === 'scheduled'" class="score">{{ $t('clanBattle.versus') }}</span>
			<span v-else class="score">{{ shownScore.left }} - {{ shownScore.right }}</span>
			<RouterLink class="clanName right" :to="{ name: 'ClanChampionship', params: { id: battle.right.clanId } }">
				{{ battle.right.name }}
			</RouterLink>
		</div>
		<div class="bar timeBar">
			<img :src="getImgURL('icons', 'small_hourglass')" alt="" class="clock" />
			<!-- In a replay: how far into the battle the step shown happened. -->
			<span v-if="replay">{{ $t('clanBattle.replay') }} · {{ replayClock }}</span>
			<ClanBattleCountdown
				v-else-if="battle.status === 'active'"
				:until="battle.endAt"
				:clockOffset="clockOffset"
				:format="exactTime"
			/>
			<ClanBattleCountdown
				v-else-if="battle.status === 'scheduled'"
				:until="battle.startAt"
				:clockOffset="clockOffset"
				:format="startsIn"
			/>
			<span v-else>{{ $t('clanBattle.finished') }}</span>
			<!-- A replay does not follow the battle live, so its count would be an old one. -->
			<span
				v-if="battle.status === 'active' && spectators && !replay"
				class="spectators"
				:aria-label="$t('clanBattle.spectators', { count: spectators })"
				v-tippy="{ content: $t('clanBattle.spectators', { count: spectators }), theme: 'small' }"
			>
				<img :src="getImgURL('icons', 'small_eye')" alt="" />{{ spectators }}
			</span>
		</div>

		<!-- Until the battle starts there is no board to see: only who the clan will face. -->
		<section v-if="battle.status === 'scheduled'" class="panel waiting">
			<h2 v-if="rivalName">{{ $t('clanBattle.yourRival', { name: rivalName }) }}</h2>
			<h2 v-else>{{ $t('clanBattle.facing', { left: battle.left.name, right: battle.right.name }) }}</h2>
			<p>{{ $t('clanBattle.placeOnly', { place: placeName }) }}</p>
			<p class="hint">{{ $t('clanBattle.boardAtStart') }}</p>
		</section>

		<div v-else class="arena" :style="{ '--board-height': `${boardWidth + 10}px` }">
			<!-- The viewer's Dinoz: a narrow column right of the board, or a row under it on a narrow screen. -->
			<aside v-if="!replay && battle.viewer.side && battle.status !== 'finished'" class="roster">
				<h2>{{ $t('clanBattle.yourDinoz') }}</h2>
				<p>{{ $t('clanBattle.slotsShort', { max: maxPerPlayer, left: battle.viewer.slotsLeft }) }}</p>
				<p>{{ $t('clanBattle.rankedUsed', { used: battle.viewer.rankedUsed, max: maxRankedPerClan }) }}</p>
				<ul>
					<!-- On the board: its moves, and the way out from its own touchline. -->
					<li
						v-for="unit in ownUnits"
						:key="`u${unit.id}`"
						class="onBoard"
						:class="{ selected: selected?.id === unit.id }"
						@click="selectOwn(unit)"
					>
						<DinozMini class="portrait" :display="unit.display" :width="50" :height="85" still />
						<strong>{{ unit.name }} <ClanEggRankBadge :rank="unit.clanEggRank" /></strong>
						<span>{{ $t('clanBattle.life', { life: unit.life, max: unit.maxLife }) }}</span>
						<b>{{ $t('clanBattle.moves', { moves: unit.moves ?? 0 }) }}</b>
						<ClanBattleCountdown
							v-if="unit.nextMoveAt"
							:until="unit.nextMoveAt"
							:clockOffset="clockOffset"
							:format="nextMove"
						/>
						<!-- Only from its clan's first column; elsewhere the button stays greyed out. -->
						<button
							class="enter"
							type="button"
							:disabled="busy || battle.status !== 'active' || !canLeave(unit)"
							v-tippy="{ content: $t('clanBattle.leaveHelp'), theme: 'small' }"
							@click.stop="leave(unit)"
						>
							{{ $t('clanBattle.leaveShort') }}
						</button>
					</li>
					<li
						v-for="dinoz in roster"
						:key="dinoz.dinozId"
						:class="{ blocked: !!dinoz.blocked }"
						v-tippy="{
							content: dinoz.blocked
								? $t(`clanBattle.blocked.${dinoz.blocked}`, {
										place: placeName,
										level: battle?.viewer.maxLevel,
										max: maxRankedPerClan
									})
								: '',
							theme: 'small'
						}"
					>
						<DinozMini class="portrait" :display="dinoz.display" :width="50" :height="85" still />
						<strong>{{ dinoz.name }} <ClanEggRankBadge :rank="dinoz.clanEggRank" /></strong>
						<span>{{ $t('clanBattle.life', { life: dinoz.life, max: dinoz.maxLife }) }}</span>
						<em v-if="dinoz.blocked">{{ $t(`clanBattle.blockedShort.${dinoz.blocked}`) }}</em>
						<button
							v-else
							class="enter"
							type="button"
							:disabled="busy || battle.viewer.slotsLeft === 0 || battle.status !== 'active'"
							@click="join(dinoz.dinozId)"
						>
							{{ $t('clanBattle.enter') }}
						</button>
					</li>
				</ul>
			</aside>
			<!-- On a phone the squares would be too small: the board keeps its size and is moved with the finger, like a map. -->
			<div ref="frame" class="boardFrame" :class="{ movable: narrow }">
				<div ref="view" class="boardView">
					<div
						ref="board"
						class="board"
						:class="`theme-${battle.theme}`"
						@pointermove="pointCell"
						@pointerdown="pointCell"
						@pointerleave="leaveBoard"
					>
						<div
							class="scoreLine left"
							:style="{ left: `${shownLines.left * cellPercent}%` }"
							v-tippy="{ content: lineTip('left'), theme: 'small see-through' }"
						/>
						<div
							class="scoreLine right"
							:style="{ left: `${(battle.width - shownLines.right) * cellPercent}%` }"
							v-tippy="{ content: lineTip('right'), theme: 'small see-through' }"
						/>
						<div
							v-for="obstacle in battle.obstacles"
							:key="`o${obstacle.x}-${obstacle.y}`"
							class="cell obstacle"
							:class="{ stump: obstacle.stump, other: (obstacle.x + obstacle.y) % 2 === 1 }"
							:style="cellStyle(obstacle)"
						/>
						<button
							v-for="unit in boardUnits"
							:key="unit.id"
							type="button"
							class="cell unit"
							:class="[unit.side, { own: isOwn(unit), selected: selected?.id === unit.id }]"
							:style="cellStyle(unit)"
							:aria-label="unitLabel(unit)"
							v-tippy="{ content: unitLabel(unit), theme: 'small see-through' }"
							@click="select(unit)"
						>
							<DinozMini
								v-if="spriteSize"
								class="sprite"
								:display="unit.display"
								:width="spriteSize"
								:height="spriteHeight"
								:scale="spriteScale"
								:flip="unit.side === 'right'"
								:still="selected?.id !== unit.id"
								:style="spriteFits[fitKey(unit)]"
								sharp
								@load.capture="fitSprite(unit, $event)"
							/>
							<!-- The selected Dinoz: a bare life line (no numbers, so the board stays readable)... -->
							<span v-if="selected?.id === unit.id && !replay" class="lifeLine">
								<i :style="{ width: `${lifePercent(unit)}%` }" :class="lifeLevel(unit)" />
							</span>
							<!-- ...its moves if it is the viewer's own, clear of the squares it can step on... -->
							<span
								v-if="selected?.id === unit.id && isOwn(unit) && !replay"
								class="master moves"
								:class="masterPlacement(unit, 3)"
							>
								<b>{{ $t('clanBattle.moves', { moves: unit.moves ?? 0 }) }}</b>
								<template v-if="unit.nextMoveAt">
									·
									<ClanBattleCountdown :until="unit.nextMoveAt" :clockOffset="clockOffset" :format="nextMove" />
								</template>
							</span>
							<!-- ...and, if it belongs to someone else, its master and its moves. -->
							<span v-if="selected?.id === unit.id && !isOwn(unit)" class="master" :class="masterPlacement(unit)">
								{{ unit.name }} <ClanEggRankBadge :rank="unit.clanEggRank" /> ·
								<i18n-t keypath="clanBattle.owner" tag="span">
									<template #name>
										<b>{{ unit.userName }}</b>
									</template>
								</i18n-t>
								<!-- Its moves too, so that a clan can plan its attack and its defence. -->
								<template v-if="!replay && unit.moves !== undefined">
									<br />
									<b>{{ $t('clanBattle.moves', { moves: unit.moves }) }}</b>
									<template v-if="unit.nextMoveAt">
										·
										<ClanBattleCountdown :until="unit.nextMoveAt" :clockOffset="clockOffset" :format="nextMove" />
									</template>
								</template>
							</span>
						</button>
						<button
							v-for="target in targets"
							:key="`t${target.x}-${target.y}`"
							type="button"
							class="cell target"
							:class="target.kind"
							:style="cellStyle(target)"
							:disabled="busy"
							:aria-label="$t(`clanBattle.${target.kind}`)"
							@click="moveTo(target)"
						/>
						<!-- In a replay, the cell fought over at the step shown. -->
						<span v-if="replayClash" class="cell clash" :style="cellStyle(replayClash)" />
						<span
							v-for="popup in shownPopups"
							:key="popup.key"
							class="cell loss"
							:class="{ dead: popup.dead, held: !!replay }"
							:style="cellStyle(popupCell(popup))"
						>
							-{{ popup.lost }}
						</span>
					</div>
				</div>
			</div>
			<!--
				The replay bar of the original board, right under it: a full green bar while the board shown is the
				latest one; play turns it white from the start and it fills up as the battle replays.
			-->
			<div class="replayBar">
				<button
					class="playButton"
					type="button"
					:aria-label="$t(playing ? 'clanBattle.replayPause' : 'clanBattle.replayPlay')"
					:disabled="loadingReplay || busy"
					@click="togglePlay"
				>
					<span :class="playing ? 'pauseIcon' : 'playIcon'" />
				</button>
				<div
					ref="track"
					class="track"
					:class="{ live: !replay, loading: loadingReplay }"
					role="slider"
					aria-valuemin="0"
					:aria-valuemax="replayTotal"
					:aria-valuenow="replay ? replayStep : replayTotal"
					:aria-label="$t('clanBattle.replayBar')"
					v-tippy="{ content: replay ? $t('clanBattle.replayBarHelp') : '', theme: 'small' }"
					@pointerdown="seekFrom"
				>
					<i :style="{ width: `${replayProgress}%` }" />
				</div>
				<!-- F5 for the board alone (and the only way on a phone): the page stays, the Dinoz that moved move. -->
				<button
					class="refreshButton"
					:class="{ spinning: refreshing }"
					type="button"
					:aria-label="$t('clanBattle.refreshBoard')"
					v-tippy="{ content: $t('clanBattle.refreshBoard'), theme: 'small' }"
					:disabled="refreshing || loadingReplay || busy"
					@click="refreshBoard"
				>
					⟳
				</button>
			</div>
			<p v-if="replay" class="replayEvent" :class="currentEvent?.type">
				{{ replayText }}
				<button v-if="currentEvent?.type === 'fight'" class="link" type="button" @click="watchReplayFight">
					{{ $t('clanBattle.watch') }}
				</button>
			</p>

			<!-- The square under the pointer (or the last one touched on a phone), named like a chart: column letter, row number. -->
			<p ref="cellName" class="cellName">&nbsp;</p>
			<p class="hint">{{ $t('clanBattle.placeOnly', { place: placeName }) }}</p>

			<!-- The Clan Championship egg this player won when the battle ended. -->
			<p v-if="battle.viewer.egg" class="eggWon">
				<img :src="getImgURL('item', `item_clan_egg_${battle.viewer.egg.toLowerCase()}`)" alt="" />
				<span
					v-html="
						formatContent(
							$t('clanBattle.eggWon', { name: $t(`items.name.clan_egg_${battle.viewer.egg.toLowerCase()}`) })
						)
					"
				/>
			</p>
		</div>

		<section v-if="battle.status !== 'scheduled'" class="panel">
			<h2>{{ $t('clanBattle.fights') }}</h2>
			<label class="toggle">
				<input v-model="showFights" type="checkbox" />
				{{ $t('clanBattle.showFights') }}
			</label>
			<p v-if="battle.fights.length === 0" class="hint">{{ $t('clanBattle.noFights') }}</p>
			<ul v-else class="fights">
				<li v-for="fight in battle.fights" :key="fight.id">
					<span :class="fight.attackerSide">{{ fight.attacker }}</span>
					{{ $t('clanBattle.attacked') }}
					<span :class="fight.attackerSide === 'left' ? 'right' : 'left'">{{ fight.defender }}</span>
					<small>
						({{ $t('clanBattle.fighters', { count: fight.fighters }) }},
						{{ $t(fight.attackerWon ? 'clanBattle.attackerWon' : 'clanBattle.defenderHeld') }})
					</small>
					<button class="link" type="button" @click="watching = fight.archiveId">
						{{ $t('clanBattle.watch') }}
					</button>
				</li>
			</ul>
		</section>

		<ClanBattleFight v-if="watching" :key="watching" :archiveId="watching" @close="watching = null" />
	</div>
	<Loading v-else />
</template>

<script lang="ts">
import { defineComponent, markRaw } from 'vue';
import {
	CLAN_BATTLE_MAX_DINOZ_PER_PLAYER,
	CLAN_BATTLE_MAX_RANKED_DINOZ_PER_CLAN,
	type ClanBattleCandidate,
	type ClanBattleCell,
	type ClanBattleDinozView,
	type ClanBattleFightView,
	type ClanBattleLoss,
	type ClanBattleReplay,
	type ClanBattleReplayEvent,
	type ClanBattleReplayFrame,
	type ClanBattleSide,
	type ClanBattleView,
	canLeaveClanBattle,
	clanBattleReplayFrame,
	resolveClanBattleMove
} from '@dinorpg/core/models/clan/clanBattle.js';
import ClanBattleCountdown from '../../components/clan/ClanBattleCountdown.vue';
import ClanBattleFight from '../../components/clan/ClanBattleFight.vue';
import ClanEggRankBadge from '../../components/dinoz/ClanEggRankBadge.vue';
import DinozMini from '../../components/dinoz/DinozMini.vue';
import Loading from '../../components/utils/Loading.vue';
import TitleHeader from '../../components/utils/TitleHeader.vue';
import { ClanBattleService } from '../../services/clanBattle.service.js';
import { placeList } from '../../constants/place.js';
import { userStore } from '../../store/userStore.js';
import { errorHandler } from '../../utils/errorHandler.js';
import { panZoom, type PanZoom } from '../../utils/panZoom.js';
import { measureSprite } from '../../utils/spriteFit.js';

type Target = ClanBattleCell & { kind: 'move' | 'attack' };
/** Life points a Dinoz just lost in a fight, shown over it for a moment. */
type Popup = ClanBattleLoss & { key: string; until: number };
const POPUP_MS = 4000;
const SHOW_FIGHTS_KEY = 'clanBattle.showFights';
/** Below this width the squares are smaller than 24px and the board is moved like a map. */
const NARROW_BOARD_PX = 480;
/** How often the board shows on its own what the others did. */
const AUTO_REFRESH_MS = 10_000;
/**
 * A replay lasts about this long whatever the number of steps, each step staying on screen between
 * the two bounds below. Same pace for a battle in progress and a finished one (half the earlier speed).
 */
const REPLAY_TOTAL_MS = 90_000;
/** Height of a board Dinoz's frame, at the full-width board's scale (its width stays 55). */
const SPRITE_FRAME_HEIGHT = 85;
/**
 * Lifts a Dinoz's feet, as a share of its square, above where the frame's bottom would put them;
 * measured on the board, 0.2 stands them just inside the square's bottom edge.
 */
const FEET_ABOVE_EDGE = 0.2;
const REPLAY_STEP_MIN_MS = 180;
const REPLAY_STEP_MAX_MS = 1400;
/** The end of a replay stays on screen this long before the latest board comes back. */
const REPLAY_END_PAUSE_MS = 1500;

export default defineComponent({
	name: 'ClanBattlePage',
	components: { ClanBattleCountdown, ClanBattleFight, ClanEggRankBadge, DinozMini, Loading, TitleHeader },
	data() {
		return {
			battle: null as ClanBattleView | null,
			spectators: 0,
			selectedId: null as number | null,
			busy: false,
			watching: null as string | null,
			popups: [] as Popup[],
			// Fights already seen, so only new ones show their life losses; not set until the first load.
			lastFightId: null as number | null,
			unseenFights: [] as ClanBattleFightView[],
			showFights: localStorage.getItem(SHOW_FIGHTS_KEY) !== 'no',
			// Server clock minus this device's clock, so countdowns follow the server.
			clockOffset: 0,
			boardWidth: 0,
			narrow: false,
			map: null as PanZoom | null,
			timers: [] as number[],
			observer: null as ResizeObserver | null,
			maxPerPlayer: CLAN_BATTLE_MAX_DINOZ_PER_PLAYER,
			maxRankedPerClan: CLAN_BATTLE_MAX_RANKED_DINOZ_PER_CLAN,
			replay: null as ClanBattleReplay | null,
			// How many of the replay's events have happened on the board shown.
			replayStep: 0,
			loadingReplay: false,
			refreshing: false,
			/** Per Dinoz look and side, the shift that stands its drawing on the middle of its square. */
			spriteFits: {} as Record<string, { transform: string }>,
			viewVersion: 0,
			playing: false,
			playTimer: 0
		};
	},
	computed: {
		battleId(): number {
			return Number(this.$route.params.id);
		},
		cellPercent(): number {
			return this.battle ? 100 / this.battle.width : 5;
		},
		// The small sprite, about 21px wide at scale 1 inside a 55px frame, keeps its usual size on a
		// full-width board (30px cells) and shrinks with the board on a narrow screen.
		spriteScale(): number {
			return this.battle && this.boardWidth ? this.boardWidth / this.battle.width / 30 : 0;
		},
		spriteSize(): number {
			return Math.round(55 * this.spriteScale);
		},
		// Taller than wide: the drawing is centred in its frame, and a 55 high frame cut the heads of
		// the tall Dinoz (Rocky, Wanwan…). The CSS shift below keeps the feet where they were.
		spriteHeight(): number {
			return Math.round(SPRITE_FRAME_HEIGHT * this.spriteScale);
		},
		ownUnits(): ClanBattleDinozView[] {
			return this.battle?.dinoz.filter(unit => this.isOwn(unit)) ?? [];
		},
		// The Dinoz the viewer can still send in: one that fell in this battle is out for good.
		roster(): ClanBattleCandidate[] {
			return this.battle?.viewer.candidates.filter(dinoz => dinoz.blocked !== 'fallen') ?? [];
		},
		selected(): ClanBattleDinozView | null {
			return this.boardUnits.find(unit => unit.id === this.selectedId) ?? null;
		},
		replayTotal(): number {
			return this.replay?.events.length ?? 0;
		},
		/** How full the bar is: all of it outside a replay, as the original's green bar. */
		replayProgress(): number {
			if (!this.replay) return 100;
			return this.replayTotal > 0 ? (this.replayStep / this.replayTotal) * 100 : 100;
		},
		replayFrame(): ClanBattleReplayFrame | null {
			return this.replay ? clanBattleReplayFrame(this.replay.events, this.replayStep) : null;
		},
		/** The event the board shown has just gone through. */
		currentEvent(): ClanBattleReplayEvent | null {
			return this.replay && this.replayStep > 0 ? (this.replay.events[this.replayStep - 1] ?? null) : null;
		},
		// The Dinoz on the board: as they stand now, or as they stood at the replay's step.
		boardUnits(): ClanBattleDinozView[] {
			const { replay, replayFrame, battle } = this;
			if (!replay || !replayFrame) return battle?.dinoz ?? [];
			return replayFrame.units.flatMap(unit => {
				const who = replay.units.find(candidate => candidate.id === unit.id);
				if (!who) return [];
				return [
					{
						...unit,
						dinozId: who.dinozId,
						name: who.name,
						display: who.display,
						level: 0,
						life: who.maxLife,
						maxLife: who.maxLife,
						userId: '',
						userName: who.userName
					}
				];
			});
		},
		shownScore(): Record<ClanBattleSide, number> {
			if (this.replayFrame) return this.replayFrame.score;
			return { left: this.battle?.left.score ?? 0, right: this.battle?.right.score ?? 0 };
		},
		shownLines(): Record<ClanBattleSide, number> {
			if (this.replayFrame) return this.replayFrame.lines;
			return { left: this.battle?.left.line ?? 0, right: this.battle?.right.line ?? 0 };
		},
		shownPopups(): Popup[] {
			const event = this.currentEvent;
			if (!this.replay) return this.popups;
			if (event?.type !== 'fight') return [];
			return event.losses
				.filter(loss => loss.lost > 0)
				.map(loss => ({ ...loss, key: `r${event.id}-${loss.id}`, until: 0 }));
		},
		replayClash(): ClanBattleCell | null {
			const event = this.currentEvent;
			if (event?.type !== 'fight') return null;
			const target = event.losses.find(loss => loss.id === event.target);
			if (target) return { x: target.x, y: target.y };
			// Older fights kept no losses: the defender's cell on the board just before.
			const before = clanBattleReplayFrame(this.replay?.events ?? [], this.replayStep - 1);
			const defender = before.units.find(unit => unit.id === event.target);
			if (defender) return { x: defender.x, y: defender.y };
			return event.x !== undefined && event.y !== undefined ? { x: event.x, y: event.y } : null;
		},
		replayClock(): string {
			const event = this.currentEvent;
			if (!this.replay || !event) return this.$t('clanBattle.replayStart');
			const elapsed = new Date(event.at).getTime() - new Date(this.replay.startAt).getTime();
			return this.$t('clanBattle.replayTime', { time: this.exactTime(Math.max(0, elapsed)) });
		},
		replayText(): string {
			const { replay, currentEvent: event } = this;
			if (!replay) return '';
			if (!event && !replay.events.length && this.battle?.status === 'active') return this.$t('clanBattle.noEventsYet');
			if (!event) return this.$t(replay.events.length > 0 ? 'clanBattle.replayStart' : 'clanBattle.replayEmpty');
			const name = (id: number) => replay.units.find(unit => unit.id === id)?.name ?? '?';
			switch (event.type) {
				case 'join':
					return this.$t('clanBattle.replayJoin', { name: name(event.unit), cell: this.cellName(event) });
				case 'move':
					return this.$t('clanBattle.replayMove', { name: name(event.unit), cell: this.cellName(event) });
				case 'leave':
					return this.$t('clanBattle.replayLeave', { name: name(event.unit) });
				case 'dead':
					return this.$t('clanBattle.replayDead', { names: event.units.map(name).join(', ') });
				case 'fight':
					return this.$t('clanBattle.replayFight', {
						name: name(event.unit),
						target: name(event.target),
						cell: this.replayClash ? this.cellName(this.replayClash) : '',
						result: this.$t(event.attackerWon ? 'clanBattle.attackerWon' : 'clanBattle.defenderHeld')
					});
				case 'count':
					return this.$t('clanBattle.replayCount', {
						left: event.left * event.counts,
						right: event.right * event.counts
					});
			}
			return '';
		},
		targets(): Target[] {
			const { battle, selected } = this;
			if (this.replay || !battle || !selected || battle.status !== 'active' || !this.isOwn(selected) || !selected.moves)
				return [];
			const targets: Target[] = [];
			for (const [dx, dy] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			]) {
				const cell = { x: selected.x + dx, y: selected.y + dy };
				const move = resolveClanBattleMove(battle.obstacles, battle.dinoz, selected, cell);
				if (move.type !== 'blocked') targets.push({ ...cell, kind: move.type === 'fight' ? 'attack' : 'move' });
			}
			return targets;
		},
		/** The other clan, for a player whose clan fights in this battle. */
		rivalName(): string | null {
			const side = this.battle?.viewer.side;
			if (!this.battle || !side) return null;
			return side === 'left' ? this.battle.right.name : this.battle.left.name;
		},
		placeName(): string {
			if (!this.battle) return '';
			// The same names as the Dinoz list: the core's place keys do not all have a translation (e.g. the market).
			const placeId = this.battle.placeId;
			return this.$t(`place.name.${placeList.find(place => place.placeId === placeId)?.name ?? ''}`);
		}
	},
	watch: {
		async narrow(narrow: boolean) {
			this.map?.destroy();
			this.map = null;
			if (!narrow) return;
			await this.$nextTick();
			const { view, board } = this.$refs as { view?: HTMLElement; board?: HTMLElement };
			if (!view || !board) return;
			this.boardWidth = board.clientWidth;
			// It opens with the whole board on the screen; two fingers bring it closer.
			this.map = markRaw(panZoom(view, board, 0));
		},
		showFights(value: boolean) {
			localStorage.setItem(SHOW_FIGHTS_KEY, value ? 'yes' : 'no');
		},
		// The losses of a fight being watched appear once its video is closed.
		watching(value: string | null) {
			if (!value) this.showLosses(this.unseenFights.splice(0));
		},
		battleId() {
			this.resetReplay();
			this.observer?.disconnect();
			this.observer = null;
			this.narrow = false;
			this.battle = null;
			this.selectedId = null;
			this.lastFightId = null;
			this.popups = [];
			void this.refresh();
		}
	},
	// What the others did shows on its own every few seconds, the same way as F5: the board stays on screen
	// and the Dinoz that moved glide to their new squares.
	mounted() {
		window.addEventListener('keydown', this.reloadKey);
		void this.refresh();
		this.timers.push(window.setInterval(this.autoRefresh, AUTO_REFRESH_MS));
		this.timers.push(
			window.setInterval(() => {
				const now = Date.now();
				if (this.popups.some(popup => popup.until <= now)) {
					this.popups = this.popups.filter(popup => popup.until > now);
				}
			}, 1000)
		);
	},
	beforeUnmount() {
		window.removeEventListener('keydown', this.reloadKey);
		this.viewVersion++;
		this.timers.forEach(timer => window.clearInterval(timer));
		this.pause();
		this.observer?.disconnect();
		this.map?.destroy();
	},
	methods: {
		apply(battle: ClanBattleView) {
			this.battle = battle;
			// The answer to a move does not count them: the last count stays until the next refresh.
			this.spectators = battle.spectators ?? this.spectators;
			this.clockOffset = new Date(battle.serverTime).getTime() - Date.now();
			const seen = this.lastFightId;
			this.lastFightId = Math.max(seen ?? 0, ...battle.fights.map(fight => fight.id));
			if (seen !== null) {
				const fresh = battle.fights.filter(fight => fight.id > seen);
				if (this.watching) this.unseenFights.push(...fresh);
				else this.showLosses(fresh);
			}
			if (!this.selected) this.selectedId = battle.dinoz.find(unit => this.isOwn(unit))?.id ?? null;
			void this.$nextTick(this.watchBoard);
		},
		showLosses(fights: ClanBattleFightView[]) {
			const until = Date.now() + POPUP_MS;
			for (const fight of fights) {
				for (const loss of fight.losses) {
					if (loss.lost > 0) this.popups.push({ ...loss, key: `${fight.id}-${loss.id}`, until });
				}
			}
		},
		// Over the Dinoz where it stands now, or over the cell where it fell.
		popupCell(popup: Popup): ClanBattleCell {
			return this.boardUnits.find(unit => unit.id === popup.id) ?? popup;
		},
		watchBoard() {
			const board = this.$refs.board as HTMLElement | undefined;
			const frame = this.$refs.frame as HTMLElement | undefined;
			if (!board || !frame || this.observer) return;
			const measure = () => {
				const narrow = frame.clientWidth < NARROW_BOARD_PX;
				// The board is about to change its size: measured now, every Dinoz would be drawn twice.
				if (narrow === this.narrow) this.boardWidth = board.clientWidth;
				else this.narrow = narrow;
			};
			this.observer = new ResizeObserver(measure);
			this.observer.observe(board);
			this.observer.observe(frame);
			measure();
		},
		/** Slides the board so that this square is in the middle, where the board can be moved. */
		centreOn(cell: ClanBattleCell | null) {
			if (!this.map || !this.battle) return;
			const size = this.boardWidth / this.battle.width;
			this.map.centre(
				((cell?.x ?? this.battle.width / 2) + 0.5) * size,
				((cell?.y ?? this.battle.height / 2) + 0.5) * size
			);
		},
		async refresh(quiet = false) {
			try {
				const version = ++this.viewVersion;
				const battle = await ClanBattleService.getBattle(this.battleId);
				if (version === this.viewVersion && !this.replay) this.apply(battle);
			} catch (e) {
				if (!quiet) errorHandler.handle(e, this.$toast);
			}
		},
		/**
		 * F5 (or Ctrl+R) on the board, as on the original site: the board stays on screen and the Dinoz
		 * that moved glide to their new cells, instead of the whole application starting again on a
		 * blank page. Ctrl+F5 and Shift+F5 still reload the page.
		 */
		fitKey(unit: ClanBattleDinozView): string {
			return `${unit.display}|${unit.side}`;
		},
		/**
		 * Each race is drawn with its own margins in the frame, so the frame alone leaves some Dinoz off the
		 * middle of their square or floating over it. Once a drawing loads, it is measured and shifted so
		 * that it stands centred on its square, feet just inside the bottom edge. Measured once per look.
		 */
		fitSprite(unit: ClanBattleDinozView, event: Event) {
			const key = this.fitKey(unit);
			const image = event.target;
			if (this.spriteFits[key] || !(image instanceof HTMLImageElement)) return;
			const box = measureSprite(image, this.spriteSize, this.spriteHeight);
			if (!box) return;
			// Shares of the frame: the frame stands on the square's bottom edge, centred on it, and is
			// 55 wide and SPRITE_FRAME_HEIGHT high for a 30 wide square.
			const x = (0.5 - box.centerX) * 100;
			const y = (1 - box.bottom - (FEET_ABOVE_EDGE * 30) / SPRITE_FRAME_HEIGHT) * 100;
			this.spriteFits[key] = { transform: `translate(${x.toFixed(1)}%, ${y.toFixed(1)}%)` };
		},
		reloadKey(event: KeyboardEvent) {
			const f5 = event.key === 'F5' && !event.ctrlKey && !event.metaKey;
			const ctrlR = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r';
			if ((!f5 && !ctrlR) || event.shiftKey || event.altKey) return;
			event.preventDefault();
			void this.refreshBoard();
		},
		/**
		 * The periodic refresh: it neither spins the button nor reports a failed request (the next one
		 * tries again), and waits while a replay is open.
		 */
		autoRefresh() {
			if (document.hidden || this.replay || this.refreshing || this.busy || this.loadingReplay) return;
			void this.refresh(true);
		},
		/** Asks the server for the board alone, leaving any replay first. */
		async refreshBoard() {
			if (this.refreshing || this.busy || this.loadingReplay) return;
			this.refreshing = true;
			try {
				if (this.replay) await this.finishReplay();
				else await this.refresh();
			} finally {
				this.refreshing = false;
			}
		},
		async act(action: () => Promise<void>) {
			if (this.busy || this.replay || this.loadingReplay) return;
			this.viewVersion++;
			this.busy = true;
			try {
				await action();
			} catch (e) {
				errorHandler.handle(e, this.$toast);
				await this.refresh(true);
			} finally {
				this.busy = false;
			}
		},
		join(dinozId: number) {
			return this.act(async () => {
				const battle = await ClanBattleService.join(this.battleId, dinozId);
				this.apply(battle);
				this.selectedId = battle.dinoz.find(unit => unit.dinozId === dinozId)?.id ?? this.selectedId;
			});
		},
		leave(unit: ClanBattleDinozView) {
			return this.act(async () => {
				this.apply(await ClanBattleService.leave(this.battleId, unit.dinozId));
			});
		},
		moveTo(target: Target) {
			const unit = this.selected;
			if (!unit) return;
			return this.act(async () => {
				const result = await ClanBattleService.move(this.battleId, unit.dinozId, target.x, target.y);
				if (result.fightArchiveId && this.showFights) this.watching = result.fightArchiveId;
				this.apply(result.battle);
			});
		},
		select(unit: ClanBattleDinozView) {
			this.selectedId = unit.id;
		},
		// From the list: the board also slides to it.
		selectOwn(unit: ClanBattleDinozView) {
			this.select(unit);
			this.centreOn(unit);
		},
		isOwn(unit: ClanBattleDinozView): boolean {
			return unit.userId === userStore().id;
		},
		canLeave(unit: ClanBattleDinozView): boolean {
			return canLeaveClanBattle(unit);
		},
		cellStyle(cell: ClanBattleCell) {
			return {
				left: `${cell.x * this.cellPercent}%`,
				top: `${cell.y * (100 / (this.battle?.height ?? 20))}%`
			};
		},
		lifePercent(unit: ClanBattleDinozView): number {
			return unit.maxLife > 0 ? Math.max(0, Math.min(100, (unit.life / unit.maxLife) * 100)) : 0;
		},
		lifeLevel(unit: ClanBattleDinozView): string {
			const percent = this.lifePercent(unit);
			return percent > 50 ? 'high' : percent > 25 ? 'mid' : 'low';
		},
		// The master's label opens away from the board's edges so it is never cut off.
		masterPlacement(unit: ClanBattleDinozView, rowsAbove = 2): string[] {
			const width = this.battle?.width ?? 20;
			return [
				unit.y < rowsAbove ? 'below' : 'above',
				unit.x < 3 ? 'fromLeft' : unit.x > width - 4 ? 'fromRight' : 'centred'
			];
		},
		pointCell(event: PointerEvent) {
			const board = this.$refs.board as HTMLElement | undefined;
			if (!board || !this.battle) return;
			const box = board.getBoundingClientRect();
			const x = Math.floor(((event.clientX - box.left) / box.width) * this.battle.width);
			const y = Math.floor(((event.clientY - box.top) / box.height) * this.battle.height);
			if (x < 0 || y < 0 || x >= this.battle.width || y >= this.battle.height) return;
			this.showCellName(this.cellName({ x, y }));
		},
		/** A square named like a chart: column letter, row number. */
		cellName(cell: ClanBattleCell): string {
			return `${String.fromCharCode(65 + cell.x)}${cell.y}`;
		},
		// A mouse leaving the board clears the name; a finger lifting off keeps the last square touched.
		leaveBoard(event: PointerEvent) {
			if (event.pointerType === 'mouse') this.showCellName('');
		},
		// Written straight to the page: the pointer crosses squares all the time, and redrawing the
		// board for each of them made it slow.
		showCellName(name: string) {
			const label = this.$refs.cellName as HTMLElement | undefined;
			if (label) label.textContent = name || '\u00a0';
		},
		unitLabel(unit: ClanBattleDinozView): string {
			const owner = `${unit.name} · ${this.$t('clanBattle.owner', { name: unit.userName })}`;
			// A replay does not know how much life each Dinoz had at each step.
			if (this.replay) return owner;
			return `${owner} · ${this.$t('clanBattle.life', { life: unit.life, max: unit.maxLife })}`;
		},
		lineTip(side: ClanBattleSide): string {
			const clan = this.battle?.[side];
			return this.$t('clanBattle.lineTip', { clan: clan?.name ?? '', points: this.shownLines[side] });
		},
		startsIn(ms: number): string {
			return this.$t('clanBattle.startsIn', { time: this.exactTime(ms) });
		},
		nextMove(ms: number): string {
			return this.$t('clanBattle.nextShort', { time: this.duration(ms) });
		},
		/** Starts the replay, from the beginning or from a share (0–1) of the battle. */
		async openReplay(from = 0) {
			if (this.loadingReplay || this.busy || this.replay) return;
			const version = ++this.viewVersion;
			this.loadingReplay = true;
			try {
				const snapshot = await ClanBattleService.getReplay(this.battleId);
				if (version !== this.viewVersion) return;
				this.replay = snapshot;
				this.selectedId = null;
				this.replayStep = Math.round(from * this.replayTotal);
				this.play();
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			} finally {
				if (version === this.viewVersion) this.loadingReplay = false;
			}
		},
		async closeReplay() {
			if (this.loadingReplay) return;
			if (this.battle?.status !== 'active') return this.resetReplay();
			this.pause();
			const version = ++this.viewVersion;
			this.loadingReplay = true;
			try {
				const live = await ClanBattleService.getBattle(this.battleId);
				if (version !== this.viewVersion) return;
				this.resetReplay();
				this.apply(live);
			} catch (e) {
				if (version === this.viewVersion) errorHandler.handle(e, this.$toast);
			} finally {
				if (version === this.viewVersion) this.loadingReplay = false;
			}
		},
		resetReplay() {
			this.viewVersion++;
			this.loadingReplay = false;
			this.pause();
			this.replay = null;
			this.replayStep = 0;
			this.selectedId = null;
		},
		seek(step: number) {
			this.pause();
			this.replayStep = Math.max(0, Math.min(this.replayTotal, step));
		},
		/**
		 * A click (or a finger) on the bar jumps to that moment, and the replay goes on from there unless it
		 * was paused. On the green bar of the latest board it starts the replay at that moment. Its very end
		 * is the board as it is now.
		 */
		seekFrom(event: PointerEvent) {
			const track = this.$refs.track as HTMLElement | undefined;
			if (!track || this.loadingReplay || this.busy) return;
			const box = track.getBoundingClientRect();
			const share = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
			if (!this.replay) {
				if (share < 0.98) void this.openReplay(share);
				return;
			}
			if (share >= 0.98) return void this.finishReplay();
			const wasPlaying = this.playing;
			this.seek(Math.round(share * this.replayTotal));
			if (wasPlaying) this.play();
		},
		play() {
			this.pause();
			if (this.replayStep >= this.replayTotal) this.replayStep = 0;
			this.playing = true;
			const stepMs = Math.max(
				REPLAY_STEP_MIN_MS,
				Math.min(REPLAY_STEP_MAX_MS, REPLAY_TOTAL_MS / Math.max(1, this.replayTotal))
			);
			let shownAtEnd = 0;
			this.playTimer = window.setInterval(() => {
				if (this.replayStep < this.replayTotal) this.replayStep++;
				// The last step stays a moment, then the bar turns green again on the latest board.
				else if ((shownAtEnd += stepMs) >= REPLAY_END_PAUSE_MS) void this.finishReplay();
			}, stepMs);
		},
		pause() {
			window.clearInterval(this.playTimer);
			this.playing = false;
		},
		togglePlay() {
			if (!this.replay) void this.openReplay();
			else if (this.playing) this.pause();
			else this.play();
		},
		/** The replay is over: back to the board as it is now, which an active battle fetches again. */
		finishReplay() {
			this.pause();
			return this.closeReplay();
		},
		watchReplayFight() {
			const event = this.currentEvent;
			if (event?.type !== 'fight') return;
			this.pause();
			this.watching = event.archiveId;
		},
		// The battle's own clock, to the second: 47h 05m 09s.
		exactTime(ms: number): string {
			const seconds = Math.floor(ms / 1000);
			const pad = (value: number) => String(value).padStart(2, '0');
			return `${Math.floor(seconds / 3600)}h ${pad(Math.floor((seconds % 3600) / 60))}m ${pad(seconds % 60)}s`;
		},
		duration(ms: number): string {
			const seconds = Math.floor(ms / 1000);
			const days = Math.floor(seconds / 86_400);
			const hours = Math.floor((seconds % 86_400) / 3600);
			const minutes = Math.floor((seconds % 3600) / 60);
			if (days > 0) return this.$t('clanBattle.time.days', { days, hours });
			if (hours > 0) return this.$t('clanBattle.time.hours', { hours, minutes });
			return this.$t('clanBattle.time.minutes', { minutes, seconds: seconds % 60 });
		}
	}
});
</script>

<style lang="scss" scoped>
$left: #49cdf0;
$right: #f08a24;

.battle {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	width: 100%;
	padding: 0 8px 12px;
	box-sizing: border-box;
}
.bar {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-width: min(360px, 100%);
	padding: 3px 18px;
	border-radius: 12px;
	background: #bc693c;
	border: 1px solid #8a4320;
	box-shadow: inset 0 0 0 1px #d98a56;
	color: #ffe9a8;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', 'Segoe UI', Arial, sans-serif;
	font-size: 15px;
	font-weight: bold;
	font-variant: small-caps;
	letter-spacing: 0.3px;
	text-shadow: 0 1px 0 #6b2e12;
	box-sizing: border-box;
}
.scoreBar {
	.clanName {
		flex: 1 1 0;
		color: inherit;
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		&.left {
			text-align: right;
		}
		&:hover {
			text-decoration: underline;
		}
	}
	.score {
		color: #fff;
		font-size: 1.15em;
		white-space: nowrap;
	}
}
.clock {
	width: 14px;
	height: 14px;
}
// At the end of the bar, so that the time stays in the middle.
.timeBar {
	position: relative;
}
.spectators {
	position: absolute;
	right: 14px;
	display: flex;
	align-items: center;
	gap: 5px;
	cursor: default;
	img {
		width: 15px;
		height: 9px;
	}
}
.arena {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	width: min(100%, 620px);
}
// The viewer's Dinoz, one small card each.
.roster {
	order: 1;
	width: 100%;
	padding: 5px;
	border: 1px solid #c97d49;
	border-radius: 6px;
	background: #fce3bb;
	box-sizing: border-box;
	font-size: 11px;
	line-height: 1.2;
	text-align: center;
	h2 {
		margin: 0;
		font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', 'Segoe UI', Arial, sans-serif;
		font-size: 13px;
		font-variant: small-caps;
		color: #a5512d;
	}
	p {
		margin: 0 0 4px;
		font-style: italic;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 84px;
		padding: 3px 2px 4px;
		border: 1px solid #e8c391;
		border-radius: 4px;
		background: #fff1d6;
		box-sizing: border-box;
		// The frame holds the tallest Dinoz whole (a 40 high one cut its head); the empty part under the
		// feet, 32 of its 85, is taken back.
		.portrait {
			margin-bottom: -32px;
			pointer-events: none;
		}
		&.blocked {
			opacity: 0.65;
		}
		&.onBoard {
			cursor: pointer;
		}
		&.selected {
			border-color: #c97d49;
			box-shadow: 0 0 0 1px #c97d49;
		}
	}
	strong {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: #7b3a1c;
	}
	em {
		color: #a3160f;
	}
	.enter {
		margin-top: 2px;
		padding: 1px 8px 2px;
		border: 1px solid #7b2a12;
		border-radius: 3px;
		background: linear-gradient(#e2623a, #b83a1c);
		box-shadow: inset 0 0 0 1px #f0a35c;
		color: #ffe9a8;
		font: inherit;
		font-weight: bold;
		font-variant: small-caps;
		cursor: pointer;
		&:hover:not(:disabled) {
			filter: brightness(1.12);
		}
		&:disabled {
			filter: grayscale(0.8);
			cursor: default;
		}
	}
}
// Beside the board wherever the page leaves room at its right: the board stays centred.
@media (min-width: 840px) and (max-width: 874.98px), (min-width: 940px) {
	.roster {
		position: absolute;
		top: 0;
		left: calc(100% + 6px);
		width: 96px;
		max-height: var(--board-height);
		overflow-y: auto;
		scrollbar-width: thin;
		ul {
			flex-direction: column;
			flex-wrap: nowrap;
			align-items: center;
		}
	}
}
.boardFrame {
	width: 100%;
	padding: 5px;
	border-radius: 4px;
	background: linear-gradient(135deg, #d9b24a, #a8802a 50%, #d9b24a);
	box-shadow: 0 1px 4px rgb(60 30 10 / 50%);
	box-sizing: border-box;
	&.movable .boardView {
		position: relative;
		overflow: hidden;
		aspect-ratio: 1;
		touch-action: none;
		cursor: grab;
		.board {
			width: 680px;
			transform-origin: 0 0;
		}
	}
}
.board {
	position: relative;
	width: 100%;
	aspect-ratio: 1;
	overflow: hidden;
	// Grass, then the grid: one line every twentieth of the board.
	background:
		repeating-linear-gradient(to right, rgb(190 220 120 / 30%) 0 1px, transparent 1px 5%),
		repeating-linear-gradient(to bottom, rgb(190 220 120 / 30%) 0 1px, transparent 1px 5%),
		radial-gradient(ellipse at 50% 40%, #56801f, #3f6718 65%, #2c4c12);
	box-shadow:
		inset 0 0 0 2px rgb(210 235 150 / 40%),
		inset 0 0 40px rgb(8 24 4 / 55%);
	// The doomsday round: the grey ashen ground of a ruined city, lit here and there by green fires
	// under a sky of dust.
	&.theme-doomsday {
		background:
			repeating-linear-gradient(to right, rgb(190 200 190 / 16%) 0 1px, transparent 1px 5%),
			repeating-linear-gradient(to bottom, rgb(190 200 190 / 16%) 0 1px, transparent 1px 5%),
			radial-gradient(circle at 22% 30%, rgb(110 220 60 / 22%), transparent 18%),
			radial-gradient(circle at 74% 64%, rgb(110 220 60 / 18%), transparent 20%),
			radial-gradient(circle at 58% 18%, rgb(110 220 60 / 12%), transparent 14%),
			radial-gradient(ellipse at 50% 100%, rgb(150 70 30 / 30%), transparent 55%),
			radial-gradient(ellipse at 50% 40%, #4c4f4c, #393b39 60%, #1d1f1e);
		box-shadow:
			inset 0 0 0 2px rgb(150 220 110 / 30%),
			inset 0 0 60px rgb(4 6 4 / 80%);
	}
	// The championship final: a scorched, darker field lit by the embers of war.
	&.theme-final {
		background:
			repeating-linear-gradient(to right, rgb(220 170 120 / 18%) 0 1px, transparent 1px 5%),
			repeating-linear-gradient(to bottom, rgb(220 170 120 / 18%) 0 1px, transparent 1px 5%),
			radial-gradient(ellipse at 50% 45%, rgb(120 30 15 / 35%), transparent 60%),
			radial-gradient(ellipse at 50% 40%, #3a3a1c, #2a2914 60%, #15140a);
		box-shadow:
			inset 0 0 0 2px rgb(200 120 80 / 35%),
			inset 0 0 60px rgb(5 3 1 / 80%);
	}
}
.cell {
	position: absolute;
	width: 5%;
	height: 5%;
	padding: 0;
	border: 0;
	background: none;
	box-sizing: border-box;
}
.obstacle::before {
	content: '';
	position: absolute;
	// A little larger than its square, so it reads well on a phone.
	inset: -16% -14% -12%;
	background: center / contain no-repeat;
	background-image: url('../../assets/clanObstacles/mushroom.webp');
	pointer-events: none;
	.theme-cactus & {
		background-image: url('../../assets/clanObstacles/cactus.webp');
	}
}
.obstacle.stump::before {
	background-image: url('../../assets/clanObstacles/stump.webp');
}
// The final's board: red war flags, and here and there the bones of a fallen Dinoz: a Pigmou with its
// big egg-shaped skull, or a Sirain with its long ears (one or the other by the cell).
.theme-final .obstacle::before {
	background-image: url('../../assets/clanObstacles/flag.webp');
}
.theme-final .obstacle.stump::before {
	background-image: url('../../assets/clanObstacles/skeleton-pigmou.webp');
}
// The doomsday round: broken pieces of buildings, and craters burning with green fire.
.theme-doomsday .obstacle::before {
	background-image: url('../../assets/clanObstacles/rubble.webp');
}
.theme-doomsday .obstacle.stump::before {
	background-image: url('../../assets/clanObstacles/crater.webp');
}
.theme-final .obstacle.stump.other::before {
	background-image: url('../../assets/clanObstacles/skeleton-sirain.webp');
}
.unit {
	display: flex;
	align-items: flex-end;
	justify-content: center;
	cursor: pointer;
	overflow: visible;
	z-index: 2;
	// A Dinoz glides from its cell to the next one, as on the original board.
	transition:
		left 0.45s ease-in-out,
		top 0.45s ease-in-out;
	&.left {
		background: rgb($left, 0.38);
		box-shadow: inset 0 0 0 1px rgb($left, 0.75);
	}
	&.right {
		background: rgb($right, 0.38);
		box-shadow: inset 0 0 0 1px rgb($right, 0.8);
	}
	&.own {
		box-shadow: inset 0 0 0 1px #fff6c4;
	}
	&.selected {
		box-shadow:
			inset 0 0 0 2px #fff,
			0 0 5px 1px #fff6c4;
		z-index: 3;
	}
	// The frame is wider than the cell and the Dinoz stands a little left of its centre, its feet at 58% of
	// its height: this puts the feet near the bottom of the cell.
	.sprite {
		flex: none;
		// The frame is 85 high and the Dinoz centred in it: pulled down by 39.6% of 85, its feet stand
		// where they stood in the old 55 high frame (pulled down by 34% of 55).
		transform: translate(5%, 39.6%);
		pointer-events: none;
	}
	.lifeLine {
		position: absolute;
		left: 8%;
		right: 8%;
		bottom: 1px;
		height: 3px;
		background: rgb(0 0 0 / 65%);
		border-radius: 2px;
		pointer-events: none;
		i {
			display: block;
			height: 100%;
			border-radius: 2px;
			transition: width 0.4s ease;
			&.high {
				background: #6fdc3c;
			}
			&.mid {
				background: #f2c230;
			}
			&.low {
				background: #e8432c;
			}
		}
	}
	.master {
		position: absolute;
		z-index: 6;
		white-space: nowrap;
		padding: 2px 6px;
		border: 1px solid rgb(201 125 73 / 60%);
		border-radius: 4px;
		// See-through, so the squares under it stay visible; the shadow keeps the text readable.
		background: rgb(48 24 10 / 55%);
		color: #ffe9b3;
		text-shadow:
			0 1px 2px #000,
			0 0 2px #000;
		font-size: 11px;
		line-height: 1.2;
		pointer-events: none;
		&.above {
			bottom: calc(100% + 4px);
		}
		&.below {
			top: calc(100% + 4px);
		}
		&.moves.above {
			bottom: calc(200% + 4px);
		}
		&.moves.below {
			top: calc(200% + 4px);
		}
		&.centred {
			left: 50%;
			transform: translateX(-50%);
		}
		&.fromLeft {
			left: 0;
		}
		&.fromRight {
			right: 0;
		}
	}
}
.target {
	z-index: 4;
	cursor: pointer;
	border-radius: 3px;
	&.move {
		background: rgb(255 255 255 / 35%);
		box-shadow: inset 0 0 0 2px rgb(255 255 255 / 85%);
	}
	&.attack {
		background: rgb(230 40 30 / 35%);
		box-shadow: inset 0 0 0 2px #ffd34d;
	}
	&:hover:not(:disabled) {
		filter: brightness(1.3);
	}
	&:disabled {
		cursor: wait;
	}
}
// Life points lost in a fight: a red number that rises over the Dinoz and fades.
.loss {
	z-index: 5;
	display: flex;
	align-items: flex-start;
	justify-content: center;
	color: #ff4a3a;
	font-size: 13px;
	font-weight: bold;
	line-height: 1;
	white-space: nowrap;
	text-shadow:
		0 0 2px #000,
		1px 1px 0 #2b0502,
		-1px -1px 0 #2b0502,
		1px -1px 0 #2b0502,
		-1px 1px 0 #2b0502;
	pointer-events: none;
	animation: loss 4s ease-out forwards;
	&.dead {
		color: #fff;
		font-size: 14px;
	}
	// In a replay the losses stay on screen as long as their step does.
	&.held {
		animation: none;
	}
}
// The cell fought over at the replay's step.
.clash {
	z-index: 4;
	border-radius: 3px;
	box-shadow:
		inset 0 0 0 2px #ff4a3a,
		0 0 8px 2px rgb(255 74 58 / 70%);
	pointer-events: none;
	animation: clash 0.7s ease-in-out infinite alternate;
}
@keyframes clash {
	from {
		opacity: 0.55;
	}
	to {
		opacity: 1;
	}
}
@keyframes loss {
	0% {
		opacity: 0;
		transform: translateY(30%);
	}
	10% {
		opacity: 1;
		transform: translateY(-45%);
	}
	80% {
		opacity: 1;
		transform: translateY(-85%);
	}
	100% {
		opacity: 0;
		transform: translateY(-110%);
	}
}
.scoreLine {
	position: absolute;
	top: 0;
	bottom: 0;
	width: 2px;
	z-index: 1;
	transition: left 0.45s ease-in-out;
	// Each line is drawn on its own clan's side of the column edge, so both show when they meet.
	&.left {
		margin-left: -2px;
		background: $left;
		box-shadow: 0 0 3px $left;
	}
	&.right {
		background: $right;
		box-shadow: 0 0 3px $right;
	}
}
@media (prefers-reduced-motion: reduce) {
	.unit,
	.scoreLine {
		transition: none;
	}
}
.cellName {
	margin: 4px 0 0;
	text-align: center;
	font-weight: bold;
	color: #7a3f1d;
	min-height: 1.2em;
}
.hint {
	margin: 0;
	font-size: 0.85em;
	font-style: italic;
	text-align: center;
}
// The egg won at the end of a championship battle.
.eggWon {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	margin: 6px auto 0;
	padding: 4px 10px;
	border: 1px solid #c58b4a;
	border-radius: 6px;
	background: #fff3d6;
	color: #5a2d10;
	img {
		width: 32px;
		height: 32px;
		image-rendering: pixelated;
	}
}
// The replay bar, as on the original board: a dark strip under the board with the play button and a
// long rounded bar, green while the latest board is shown and white as a replay fills it.
.replayBar {
	display: flex;
	align-items: center;
	gap: 6px;
	width: 100%;
	height: 26px;
	margin-top: -8px;
	padding: 0 8px 0 4px;
	border-radius: 0 0 4px 4px;
	background: linear-gradient(#4a4d52, #2c2e32);
	box-shadow:
		inset 0 1px 0 rgb(255 255 255 / 12%),
		0 1px 4px rgb(60 30 10 / 50%);
	box-sizing: border-box;
}
.playButton {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 24px;
	height: 22px;
	padding: 0;
	border: 0;
	background: none;
	cursor: pointer;
	&:hover:not(:disabled) {
		filter: drop-shadow(0 0 3px rgb(255 255 255 / 70%));
	}
	&:disabled {
		opacity: 0.5;
		cursor: wait;
	}
	.playIcon {
		width: 0;
		height: 0;
		margin-left: 3px;
		border-style: solid;
		border-width: 7px 0 7px 12px;
		border-color: transparent transparent transparent #f2f2f2;
	}
	.pauseIcon {
		width: 4px;
		height: 13px;
		border-style: solid;
		border-width: 0 4px;
		border-color: #f2f2f2;
	}
}
.refreshButton {
	flex: none;
	width: 22px;
	height: 22px;
	padding: 0;
	border: 0;
	background: none;
	color: #f2f2f2;
	font-size: 17px;
	line-height: 22px;
	cursor: pointer;
	&:hover:not(:disabled) {
		filter: drop-shadow(0 0 3px rgb(255 255 255 / 70%));
	}
	&:disabled {
		cursor: wait;
	}
	&.spinning {
		animation: refreshSpin 0.7s linear infinite;
	}
}
@keyframes refreshSpin {
	to {
		transform: rotate(360deg);
	}
}
.track {
	position: relative;
	flex: 1 1 auto;
	height: 12px;
	border-radius: 6px;
	background: #1b1c1f;
	box-shadow:
		inset 0 1px 2px rgb(0 0 0 / 80%),
		0 1px 0 rgb(255 255 255 / 10%);
	overflow: hidden;
	cursor: pointer;
	touch-action: none;
	i {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 6px;
		background: linear-gradient(#ffffff, #d7dadf);
		transition: width 0.12s linear;
	}
	&.live {
		cursor: default;
		i {
			background: linear-gradient(#a8e65a, #62b324 55%, #4e9619);
			box-shadow: inset 0 1px 0 rgb(255 255 255 / 40%);
		}
	}
	&.loading i {
		opacity: 0.6;
	}
}
.replayEvent {
	min-height: 1.3em;
	margin: -4px 0 0;
	font-size: 0.9em;
	font-weight: bold;
	text-align: center;
	color: #7b3a1c;
	&.fight {
		color: #a3160f;
	}
	&.count {
		color: #0f7f7a;
	}
}
.waiting {
	text-align: center;
}
.panel {
	width: min(100%, 620px);
	padding: 8px 10px;
	border: 1px solid #c97d49;
	border-radius: 6px;
	background: #fce3bb;
	box-sizing: border-box;
	h2 {
		margin: 0 0 4px;
		font-size: 1em;
		font-variant: small-caps;
		color: #7b3a1c;
	}
	p {
		margin: 2px 0;
	}
}
.left {
	color: #0f7f7a;
}
.right {
	color: #b3560a;
}
.bar .left,
.bar .right {
	color: inherit;
}
.candidates,
.fights {
	margin: 6px 0 0;
	padding: 0;
	list-style: none;
}
.candidates li {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 4px 0;
	border-top: 1px solid #e8c391;
	.who {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		font-size: 0.9em;
	}
	em {
		color: #a3160f;
	}
}
.fights li {
	padding: 3px 0;
	border-top: 1px solid #e8c391;
	font-size: 0.9em;
	span {
		font-weight: bold;
	}
}
.toggle {
	display: flex;
	align-items: center;
	gap: 6px;
	font-size: 0.9em;
}
.link {
	margin-left: 6px;
	padding: 0;
	border: 0;
	background: none;
	color: #7b3a1c;
	font: inherit;
	font-weight: bold;
	text-decoration: underline;
	cursor: pointer;
}
</style>
