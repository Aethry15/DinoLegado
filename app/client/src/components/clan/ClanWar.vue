<!-- War tab of a clan: its castle and guards, its wars and the season's ranking. -->
<template>
	<div class="war">
		<DZDisclaimer round help :content="$t('clanWar.help')" />
		<p v-if="loaded && !war" class="phase">{{ $t('clanWar.none') }}</p>

		<template v-if="war">
			<p class="phase">
				<ClanBattleCountdown v-if="phaseEnd" :until="phaseEnd" :clockOffset="clockOffset" :format="phaseText" />
				<span v-else>{{ $t('clanWar.phase.finished') }}</span>
			</p>

			<section v-if="war.castle" class="castle" :class="{ ruins: war.castle.rebuildAt }">
				<div class="keep">
					<div class="life" role="img" :aria-label="lifeText(war.castle.life, war.castle.maxLife)">
						<i :style="{ width: `${(100 * war.castle.life) / war.castle.maxLife}%` }" />
						<span>{{ lifeText(war.castle.life, war.castle.maxLife) }}</span>
					</div>
					<template v-if="member && playing && !war.castle.rebuildAt">
						<div class="life morale" role="img" :aria-label="moraleText">
							<i :style="{ width: `${(100 * member.morale) / moraleMax}%` }" />
							<span>{{ moraleText }}</span>
						</div>
						<small>{{
							$t(member.morale < moraleMax ? 'clanWar.moraleHelp' : 'clanWar.moraleFull', { gain: member.moraleGain })
						}}</small>
					</template>
					<p v-if="war.castle.placeId" class="place">{{ placeName(war.castle.placeId) }}</p>
					<p v-if="war.castle.rebuildAt" class="alert">
						<ClanBattleCountdown :until="war.castle.rebuildAt" :clockOffset="clockOffset" :format="rebuildText" />
					</p>
					<p v-else-if="war.castle.protectedUntil">
						<ClanBattleCountdown
							:until="war.castle.protectedUntil"
							:clockOffset="clockOffset"
							:format="protectedText"
						/>
					</p>
					<dl class="mana">
						<div>
							<dt>{{ $t('clanWar.castleMana') }}</dt>
							<dd>{{ $n(war.castle.castleMana) }}</dd>
						</div>
						<div>
							<dt>{{ $t('clanWar.savedMana') }}</dt>
							<dd>{{ $n(war.castle.savedMana) }}</dd>
						</div>
					</dl>
				</div>
				<ClanCastleScene :castle="war.castle" :levels="workLevels" :defenders="standing" />
				<div v-if="member && playing" class="recipe">
					<h4>{{ $t('clanWar.recipe') }}</h4>
					<p v-if="member.recipe.done">{{ $t('clanWar.recipeDone') }}</p>
					<template v-else>
						<ClanWarPrice :cost="member.recipe.cost" :treasure="member.treasure" />
						<button
							v-if="member.canManage"
							class="button button--normal"
							type="button"
							:disabled="busy || !!war.castle.rebuildAt || !canPay(member.recipe.cost)"
							@click="run(() => service.convertRecipe())"
						>
							{{ $t('clanWar.convert', { mana: member.recipe.mana }) }}
						</button>
					</template>
				</div>
			</section>
			<section v-else-if="playing" class="build">
				<p>{{ $t('clanWar.noCastle') }}</p>
				<template v-if="member">
					<ClanWarPrice :cost="member.castleCost" :treasure="member.treasure" />
					<button
						v-if="member.canManage"
						class="button button--normal"
						type="button"
						:disabled="busy || !canPay(member.castleCost)"
						@click="run(() => service.build())"
					>
						{{ $t('clanWar.build') }}
					</button>
				</template>
			</section>

			<nav v-if="tabs.length" class="tabs">
				<button
					v-for="name in tabs"
					:key="name"
					type="button"
					:class="{ active: name === tab }"
					:aria-pressed="name === tab"
					@click="chosenTab = name"
				>
					{{ $t(`clanWar.tabs.${name}`) }}
					<b v-if="name === 'clan' && member?.allianceRequests.length">({{ member.allianceRequests.length }})</b>
				</button>
			</nav>

			<section v-if="member && war.castle && !war.castle.rebuildAt && playing && shows('battle')">
				<h3>{{ $t('clanWar.guards', { count: member.guards.length }) }}</h3>
				<p v-if="!member.takesPart" class="alert">{{ $t('clanWar.lateJoin') }}</p>
				<p v-if="picked && !dragging" class="note">{{ $t('clanWar.moveHint', { name: picked.name }) }}</p>
				<ol v-if="member.guards.length" class="guards">
					<li
						v-for="(guard, index) in member.guards"
						:key="guard.dinozId"
						:class="{
							fallen: guard.fallenAgainst.length,
							picked: picked?.dinozId === guard.dinozId,
							target: picked && picked.dinozId !== guard.dinozId
						}"
						:draggable="member.canManage"
						@dragstart="drag($event, guard)"
						@dragover.prevent
						@drop.prevent="place(index)"
						@dragend="picked = null"
						@click="place(index)"
					>
						<div class="top">
							<b class="order">{{ index + 1 }}</b>
							<DinozMini class="portrait" :display="guard.display" :width="50" :height="85" still />
							<div class="tools">
								<button
									v-if="member.canManage && member.guards.length > 1"
									class="up"
									type="button"
									:aria-label="moveText(guard)"
									v-tippy="{ content: moveText(guard), theme: 'small' }"
									@click.stop="picked ? place(index) : pick(guard)"
								>
									{{ picked && picked.dinozId !== guard.dinozId ? '✓' : '⇅' }}
								</button>
								<button
									v-if="guard.mine"
									class="up"
									type="button"
									:aria-label="$t('clanWar.withdraw')"
									v-tippy="{ content: $t('clanWar.withdraw'), theme: 'small' }"
									@click.stop="withdraw(guard.dinozId)"
								>
									✕
								</button>
							</div>
						</div>
						<strong>{{ guard.name }}</strong>
						<span>{{ $t('clanWar.level', { level: guard.level }) }}</span>
						<div class="life" role="img" :aria-label="lifeText(guard.life, guard.maxLife)">
							<i :style="{ width: `${(100 * guard.life) / guard.maxLife}%` }" />
							<span>{{ lifeText(guard.life, guard.maxLife) }}</span>
						</div>
						<span :title="guard.userName">{{ guard.userName }}</span>
						<em v-for="clan in guard.fallenAgainst" :key="clan">{{ $t('clanWar.fellAgainst', { clan }) }}</em>
					</li>
				</ol>
				<ul v-if="here.length" class="candidates">
					<li v-for="dinoz in here" :key="dinoz.dinozId">
						<DinozMini class="portrait" :display="dinoz.display" :width="55" :height="60" still />
						<div>
							<strong>{{ dinoz.name }}</strong>
							<span>{{ $t('clanWar.level', { level: dinoz.level }) }}</span>
						</div>
						<em v-if="dinoz.blocked">{{ $t(`clanWar.guardBlocked.${dinoz.blocked}`) }}</em>
						<button
							v-else
							class="small"
							type="button"
							:disabled="busy"
							@click="run(() => service.addGuard(dinoz.dinozId))"
						>
							{{ $t('clanWar.defend') }}
						</button>
					</li>
				</ul>
				<p v-else-if="member.takesPart && war.castle.placeId && member.candidates.length" class="note">
					{{ $t('clanWar.bringGuard', { place: placeName(war.castle.placeId) }) }}
				</p>
			</section>

			<section v-if="member && war.castle && playing && shows('clan')" class="turnout">
				<h3>{{ $t('clanWar.turnout.title') }}</h3>
				<div class="life" role="img" :aria-label="turnoutText">
					<i :style="{ width: `${(100 * Math.min(turnout.players, turnout.members)) / turnout.members}%` }" />
					<span>{{ turnoutText }}</span>
				</div>
				<p>{{ $t('clanWar.turnout.mana', { mana: turnout.mana, max: turnout.maxMana }) }}</p>
				<p v-if="member.takesPart" :class="{ done: turnout.days >= turnout.prizeDays }">
					{{ $t('clanWar.turnout.days', { days: turnout.days, needed: turnout.prizeDays }) }}
				</p>
				<p class="note">{{ $t('clanWar.turnout.note') }}</p>
			</section>

			<section v-if="shows('clan') && war.castle && (war.allies.length || member?.allianceRequests.length || choosing)">
				<h3>{{ $t('clanWar.allies.title') }}</h3>
				<ul class="works allies">
					<li v-for="request in member?.allianceRequests ?? []" :key="`request-${request.clanId}`" class="request">
						<p>{{ $t('clanWar.allies.request', { clan: request.name }) }}</p>
						<div class="answer">
							<button class="small" type="button" :disabled="busy" @click="ally(request.clanId, request.name)">
								{{ $t('clanWar.allies.accept') }}
							</button>
							<button class="small" type="button" :disabled="busy" @click="run(() => service.dropAlly(request.clanId))">
								{{ $t('clanWar.allies.reject') }}
							</button>
						</div>
					</li>
					<template v-if="member">
						<li v-for="row in member.allies" :key="row.clanId">
							<RouterLink :to="{ name: 'ClanWar', params: { id: row.clanId } }">{{ row.name }}</RouterLink>
							<div class="life" role="img" :aria-label="lifeText(row.life, row.maxLife)">
								<i :style="{ width: `${(100 * row.life) / row.maxLife}%` }" />
								<span>{{ lifeText(row.life, row.maxLife) }}</span>
							</div>
							<p>{{ row.placeId ? placeName(row.placeId) : $t('clanWar.inRuins') }}</p>
							<p>{{ $t('clanWar.allies.cauldron', { mana: row.cauldron, max: row.maxCauldron }) }}</p>
							<p>{{ $t('clanWar.allies.repaired', { life: row.repaired, max: row.maxRepaired }) }}</p>
						</li>
					</template>
					<template v-else>
						<li v-for="row in war.allies" :key="row.clanId">
							<RouterLink :to="{ name: 'ClanWar', params: { id: row.clanId } }">{{ row.name }}</RouterLink>
						</li>
					</template>
				</ul>
				<p v-if="choosing" class="note">{{ $t('clanWar.allies.choose', { max: maxAllies }) }}</p>
			</section>

			<section v-if="member && war.castle && !war.castle.rebuildAt && playing && shows('castle')">
				<h3>{{ $t('clanWar.works.title') }}</h3>
				<ul class="works">
					<li v-for="row in member.works" :key="row.work">
						<p v-if="row.level" class="finished">
							<strong>{{ $t(`clanWar.works.${row.work}.${row.level}`) }}</strong>
							<span>{{ workEffect(row.work, row.level) }}</span>
						</p>
						<template v-if="row.next">
							<p>
								<strong>{{ $t(`clanWar.works.${row.work}.${row.level + 1}`) }}</strong>
								<span>{{ workEffect(row.work, row.level + 1) }}</span>
							</p>
							<ClanBattleCountdown
								v-if="row.readyAt"
								class="ready"
								:until="row.readyAt"
								:clockOffset="clockOffset"
								:format="workReady"
							/>
							<template v-else>
								<ClanWarPrice :cost="row.next.cost" :treasure="member.treasure" />
								<button
									v-if="member.canManage"
									class="small"
									type="button"
									:disabled="busy || building || !canPay(row.next.cost)"
									@click="run(() => service.startWork(row.work))"
								>
									{{ $t('clanWar.works.start', { time: clock(row.next.ms) }) }}
								</button>
								<span v-else>{{ clock(row.next.ms) }}</span>
							</template>
						</template>
					</li>
				</ul>
				<p class="note">{{ $t('clanWar.works.note') }}</p>
			</section>

			<section v-if="member && war.castle && !war.castle.rebuildAt && playing && shows('castle')">
				<h3>{{ $t('clanWar.spells.title') }}</h3>
				<ul class="works spells">
					<li v-for="row in member.spells" :key="row.spell" :class="{ held: row.held }">
						<p>
							<strong>{{ $t(`clanWar.spells.${row.spell}.name`) }}</strong>
							<span>{{ $t(`clanWar.spells.${row.spell}.effect`) }}</span>
						</p>
						<p v-if="row.held && row.until" class="finished">
							<ClanBattleCountdown :until="row.until" :clockOffset="clockOffset" :format="spellText" />
						</p>
						<p v-else-if="row.held" class="finished">
							{{ row.lasting ? $t('clanWar.spells.active') : $t('clanWar.spells.ready', { count: row.held }) }}
						</p>
						<div v-if="row.blocked !== 'active'" class="cast">
							<span class="gold" :class="{ short: userStore.gold < row.gold }">
								{{ $n(row.gold) }} <img :src="getImgURL('icons', 'small_gold')" alt="" />
							</span>
							<em v-if="row.blocked">{{ $t('clanWar.spells.today') }}</em>
							<button
								v-else-if="member.canManage"
								class="small"
								type="button"
								:disabled="busy || userStore.gold < row.gold"
								@click="castSpell(row)"
							>
								{{ $t('clanWar.spells.cast') }}
							</button>
						</div>
					</li>
				</ul>
				<p class="note">{{ $t('clanWar.spells.note') }}</p>
			</section>

			<section v-if="war.wars.length && shows('battle')">
				<h3>{{ $t('clanWar.wars') }}</h3>
				<article v-for="row in war.wars" :key="row.id" class="battle" :class="row.outcome">
					<header>
						<img :src="getImgURL('act', row.declared ? 'act_castle_war' : 'act_castle_defend')" alt="" />
						<RouterLink :to="{ name: 'ClanWar', params: { id: row.rivalId } }">{{ row.rivalName }}</RouterLink>
						<ClanBattleCountdown
							v-if="row.outcome === 'running'"
							class="end"
							:until="row.endAt"
							:clockOffset="clockOffset"
							:format="clock"
						/>
						<span v-else class="end">{{ outcome(row) }}</span>
					</header>
					<template v-if="row.siege">
						<div class="life rival">
							<i :style="{ width: `${(100 * row.siege.castleLife) / row.siege.castleMaxLife}%` }" />
							<span>{{ lifeText(row.siege.castleLife, row.siege.castleMaxLife) }}</span>
						</div>
						<p>
							<template v-if="row.siege.placeId">{{ placeName(row.siege.placeId) }}</template>
							<template v-else>{{ $t('clanWar.hidden') }}</template>
						</p>
					</template>
					<table class="tally">
						<thead>
							<tr>
								<th />
								<th>{{ $t('clanWar.damage') }}</th>
								<th>{{ $t('clanWar.mana') }}</th>
								<th>{{ $t('clanWar.raiders') }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="side in sides(row)" :key="side.name">
								<th>{{ side.name }}</th>
								<td>{{ side.damage }}</td>
								<td>{{ side.mana }}</td>
								<td>{{ side.dinoz }}</td>
							</tr>
						</tbody>
					</table>
					<ul v-if="fightersOf(row.id).length" class="fighters">
						<li v-for="fighter in fightersOf(row.id)" :key="fighter.dinozId" :class="{ fallen: fighter.fallen }">
							<strong>{{ fighter.name }}</strong>
							<ClanBattleCountdown
								v-if="fighter.recoversAt"
								:until="fighter.recoversAt"
								:clockOffset="clockOffset"
								:format="recovery"
							/>
							<span v-else-if="fighter.fallen">{{ $t('clanWar.fallen') }}</span>
							<ClanBattleCountdown
								v-else-if="fighter.restsUntil"
								:until="fighter.restsUntil"
								:clockOffset="clockOffset"
								:format="rest"
							/>
							<span v-else>{{ $t('clanWar.ready') }}</span>
						</li>
					</ul>
					<ul v-if="row.siege?.assaults.length" class="log">
						<li v-for="assault in row.siege.assaults" :key="assault.id" :class="assault.own ? 'own' : 'theirs'">
							<time>{{ date(assault.at) }}</time>
							<span>
								{{
									$t(assault.won ? 'clanWar.assaultWon' : 'clanWar.assaultLost', {
										name: assault.leader,
										damage: assault.damage,
										mana: assault.mana
									})
								}}
								<strong v-if="assault.heroic" class="heroic">
									{{ $t(`fight.heroic.${assault.heroic}`) }} {{ $t(`clanWar.heroic.${assault.heroic}`) }}
								</strong>
							</span>
							<button class="link" type="button" @click="watching = assault.archiveId">
								{{ $t('clanWar.watch') }}
							</button>
						</li>
					</ul>
				</article>
			</section>

			<section v-if="war.ranking.length && shows('battle')">
				<h3>{{ $t('clanWar.ranking') }}</h3>
				<div class="scroll">
					<table class="ranking">
						<tbody>
							<tr v-for="row in war.ranking" :key="row.clanId" :class="{ mine: row.clanId === clanId }">
								<td class="rank">{{ row.rank }}</td>
								<td class="name">
									<RouterLink :to="{ name: 'ClanWar', params: { id: row.clanId } }">{{ row.name }}</RouterLink>
									<small v-if="!row.standing">{{ $t('clanWar.inRuins') }}</small>
								</td>
								<td class="points">{{ $n(row.mana) }}</td>
								<td v-if="member?.canManage && fighting" class="declare">
									<template v-if="row.declaration && member">
										<em v-if="row.declaration.blocked">{{ $t(`clanWar.blocked.${row.declaration.blocked}`) }}</em>
										<template v-else>
											<ClanWarPrice :cost="row.declaration.cost" :treasure="member.treasure" />
											<button
												class="small"
												type="button"
												:disabled="busy || !canPay(row.declaration.cost)"
												@click="declare(row.clanId, row.name)"
											>
												{{ $t('clanWar.declare') }}
											</button>
										</template>
									</template>
								</td>
								<td v-if="row.alliance" class="declare">
									<button
										v-if="row.alliance === 'open'"
										class="small"
										type="button"
										:disabled="busy"
										@click="ally(row.clanId, row.name)"
									>
										{{ $t('clanWar.allies.ask') }}
									</button>
									<template v-else-if="row.alliance === 'asked'">
										<em>{{ $t('clanWar.allies.asked') }}</em>
										<button
											class="small"
											type="button"
											:disabled="busy"
											@click="run(() => service.dropAlly(row.clanId))"
										>
											{{ $t('clanWar.allies.cancel') }}
										</button>
									</template>
									<em v-else>{{ $t(`clanWar.allies.blocked.${row.alliance}`) }}</em>
								</td>
								<td v-else-if="choosing" />
							</tr>
						</tbody>
					</table>
				</div>
			</section>
		</template>
		<ClanBattleFight
			v-if="watching"
			:key="watching"
			:archiveId="watching"
			:closeLabel="$t('clanWar.close')"
			@close="closeFight"
		/>
	</div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import {
	CLAN_CASTLE_WALLS_LIFE,
	type ClanCastleWork,
	clanCastleArmor,
	clanCastleBuilderHours,
	clanCastleSwampDelay
} from '@dinorpg/core/models/clan/clanCastleWorks.js';
import { CLAN_MORALE_MAX } from '@dinorpg/core/models/clan/clanHeroics.js';
import { CLAN_WAR_MAX_ALLIES } from '@dinorpg/core/models/clan/clanWarTurnout.js';
import type { ClanWarCost } from '@dinorpg/core/models/clan/clanWar.js';
import type { ClanSpellView, ClanWarSummary, ClanWarView } from '@dinorpg/core/models/clan/clanWarView.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { ClanWarService } from '../../services/clanWar.service';
import { clanStore } from '../../store/clanStore';
import { userStore } from '../../store/userStore';
import { errorHandler } from '../../utils/errorHandler';
import DinozMini from '../dinoz/DinozMini.vue';
import DZDisclaimer from '../utils/DZDisclaimer.vue';
import ClanBattleCountdown from './ClanBattleCountdown.vue';
import ClanBattleFight from './ClanBattleFight.vue';
import ClanCastleScene from './ClanCastleScene.vue';
import ClanWarPrice from './ClanWarPrice.vue';

const REFRESH_MS = 60_000;
/** The most Dinoz that attack together, so the most that defend. */
const FULL_GROUP = 6;

type WarTab = 'battle' | 'castle' | 'clan';
type Guard = NonNullable<ClanWarView['member']>['guards'][number];

export default defineComponent({
	name: 'ClanWar',
	components: { ClanBattleCountdown, ClanBattleFight, ClanCastleScene, ClanWarPrice, DinozMini, DZDisclaimer },
	data() {
		return {
			clanStore: clanStore(),
			userStore: userStore(),
			service: ClanWarService,
			war: null as ClanWarView | null,
			loaded: false,
			busy: false,
			chosenTab: 'battle' as WarTab,
			/** The guard being moved, by dragging it or by choosing it and then its place. */
			picked: null as Guard | null,
			dragging: false,
			/** Changes of the guards still being saved, one after another. */
			saving: 0,
			queue: Promise.resolve() as Promise<unknown>,
			clockOffset: 0,
			watching: null as string | null,
			timer: 0,
			maxAllies: CLAN_WAR_MAX_ALLIES
		};
	},
	computed: {
		clanId(): number {
			return Number(this.$route.params.id);
		},
		member() {
			return this.war?.member ?? null;
		},
		/** Castles are up and running: from the truce to the end. */
		playing(): boolean {
			return !!this.war && ['truce', 'war', 'final'].includes(this.war.season.phase);
		},
		fighting(): boolean {
			return !!this.war && ['war', 'final'].includes(this.war.season.phase);
		},
		/** Only members have all the sections; visitors see theirs together. */
		tabs(): WarTab[] {
			if (!this.member || !this.war?.castle || !this.playing) return [];
			return this.war.castle.rebuildAt ? ['battle', 'clan'] : ['battle', 'castle', 'clan'];
		},
		tab(): WarTab {
			return this.tabs.includes(this.chosenTab) ? this.chosenTab : 'battle';
		},
		phaseEnd(): string | null {
			if (!this.war) return null;
			const { phase, startAt, truceEndAt, finalAt, endAt } = this.war.season;
			return { scheduled: startAt, truce: truceEndAt, war: finalAt, final: endAt, finished: null }[phase];
		},
		turnout() {
			return this.member!.turnout;
		},
		turnoutText(): string {
			return this.$t('clanWar.turnout.players', { players: this.turnout.players, members: this.turnout.members });
		},
		/** During the truce, whoever leads the war chooses the allies. */
		choosing(): boolean {
			return this.war?.ranking.some(row => row.alliance) ?? false;
		},
		moraleMax: () => CLAN_MORALE_MAX,
		moraleText(): string {
			return this.$t('clanWar.morale', { morale: this.member?.morale ?? 0, max: CLAN_MORALE_MAX });
		},
		workLevels() {
			return Object.fromEntries(this.member?.works.map(({ work, level }) => [work, level]) ?? []);
		},
		/** Those that would come out against a full group: the first of the list still able to fight. */
		standing() {
			const wars = this.war?.wars.filter(row => row.outcome === 'running').length ?? 0;
			const able = this.member?.guards.filter(guard => guard.life > 0 && (!wars || guard.fallenAgainst.length < wars));
			return able?.slice(0, FULL_GROUP) ?? [];
		},
		/** Only one work at a time. */
		building(): boolean {
			return this.member?.works.some(row => row.readyAt) ?? false;
		},
		/** The viewer's Dinoz at the castle: the ones elsewhere cannot defend it. */
		here() {
			return this.member?.candidates.filter(dinoz => dinoz.blocked !== 'elsewhere') ?? [];
		}
	},
	methods: {
		shows(tab: WarTab): boolean {
			return this.tabs.length === 0 || this.tab === tab;
		},
		show(war: ClanWarView | null) {
			// What is on the screen is newer until the last change is saved.
			if (this.saving) return;
			this.war = war;
			this.picked = this.member?.guards.find(guard => guard.dinozId === this.picked?.dinozId) ?? null;
			this.loaded = true;
			if (war) this.clockOffset = new Date(war.serverTime).getTime() - Date.now();
		},
		async load() {
			const { clanId } = this;
			try {
				const { war } = await ClanWarService.getWar(clanId);
				if (clanId === this.clanId) this.show(war);
			} catch (err) {
				errorHandler.handle(err, this.$toast);
			}
		},
		/** One change at a time; the answer is the new state, or else it is asked for again. */
		async run(change: () => Promise<ClanWarView | void>) {
			if (this.busy) return;
			this.busy = true;
			try {
				const war = await change();
				if (war) this.show(war);
				else await this.load();
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				await this.load();
			} finally {
				this.busy = false;
			}
		},
		/** Guards change on the screen at once, so that several can be moved or withdrawn in a row. */
		async save(change: () => Promise<void>) {
			this.saving++;
			this.queue = this.queue.then(change).catch(err => errorHandler.handle(err, this.$toast));
			await this.queue;
			if (--this.saving === 0) await this.load();
		},
		withdraw(dinozId: number) {
			const { guards } = this.member!;
			this.picked = null;
			guards.splice(
				guards.findIndex(guard => guard.dinozId === dinozId),
				1
			);
			return this.save(() => ClanWarService.removeGuard(dinozId));
		},
		moveText({ dinozId, name }: Guard): string {
			return this.picked && this.picked.dinozId !== dinozId
				? this.$t('clanWar.moveHere', { name: this.picked.name })
				: this.$t('clanWar.move', { name });
		},
		pick(guard: Guard) {
			this.dragging = false;
			this.picked = guard;
		},
		drag(event: DragEvent, guard: Guard) {
			event.dataTransfer?.setData('text/plain', guard.name);
			this.dragging = true;
			this.picked = guard;
		},
		/** Puts the chosen guard in a place of the list; in its own, it just stays. */
		place(index: number) {
			if (!this.picked) return;
			const { guards } = this.member!;
			const from = guards.findIndex(guard => guard.dinozId === this.picked!.dinozId);
			this.picked = null;
			if (from < 0 || from === index) return;
			guards.splice(index, 0, ...guards.splice(from, 1));
			const order = guards.map(guard => guard.dinozId);
			return this.save(() => ClanWarService.orderGuards(order));
		},
		async declare(clanId: number, name: string) {
			const accepted = await this.$confirm({
				message: this.$t('clanWar.declareConfirm', { clan: name }),
				header: this.$t('popup.attention'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-exclamation-triangle'
			}).catch(() => false);
			if (accepted) await this.run(() => ClanWarService.declare(clanId));
		},
		/** An alliance lasts for the whole war, so it is asked first. */
		async ally(clanId: number, name: string) {
			const accepted = await this.$confirm({
				message: this.$t('clanWar.allies.confirm', { clan: name }),
				header: this.$t('popup.attention'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-exclamation-triangle'
			}).catch(() => false);
			if (accepted) await this.run(() => ClanWarService.askAlly(clanId));
		},
		/** The gold is the player's own, so it is asked first. */
		async castSpell({ spell, gold }: ClanSpellView) {
			const accepted = await this.$confirm({
				message: this.$t('clanWar.spells.confirm', {
					spell: this.$t(`clanWar.spells.${spell}.name`),
					gold: this.$n(gold)
				}),
				header: this.$t('popup.attention'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-exclamation-triangle'
			}).catch(() => false);
			if (!accepted) return;
			await this.run(() => ClanWarService.castSpell(spell));
			await this.$refreshGold();
		},
		canPay(cost: ClanWarCost): boolean {
			return cost.every(({ ingredientId, quantity }) => (this.member?.treasure[ingredientId] ?? 0) >= quantity);
		},
		sides(row: ClanWarSummary) {
			return [
				{ name: this.clanStore.getClan?.name ?? '', ...row.own },
				{ name: row.rivalName, ...row.rival }
			];
		},
		/** A war of ours cut short by a third clan was paid for nothing: it says that we got it back. */
		outcome({ outcome, declared }: ClanWarSummary): string {
			return this.$t(outcome === 'cancelled' && declared ? 'clanWar.refunded' : `clanWar.outcome.${outcome}`);
		},
		fightersOf(warId: number) {
			return this.member?.fighters.filter(fighter => fighter.warId === warId) ?? [];
		},
		placeName(placeId: number): string {
			const place = Object.values(placeListv2).find(entry => entry.placeId === placeId);
			return place ? this.$t(`place.name.${place.name}`) : '';
		},
		lifeText(life: number, max: number): string {
			return this.$t('clanWar.life', { life, max });
		},
		date(iso: string): string {
			return new Date(iso).toLocaleString(this.$i18n.locale, {
				timeZone: 'UTC',
				day: '2-digit',
				month: '2-digit',
				hour: '2-digit',
				minute: '2-digit'
			});
		},
		clock(ms: number): string {
			const minutes = Math.ceil(ms / 60_000);
			const [days, hours] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60)];
			if (days > 0) return this.$t('clanWar.time.days', { days, hours });
			if (hours > 0) return this.$t('clanWar.time.hours', { hours, minutes: minutes % 60 });
			return this.$t('clanWar.time.minutes', { minutes });
		},
		phaseText(ms: number): string {
			return this.$t(`clanWar.phase.${this.war?.season.phase}`, { time: this.clock(ms) });
		},
		rebuildText(ms: number): string {
			return this.$t('clanWar.rebuild', { time: this.clock(ms) });
		},
		protectedText(ms: number): string {
			return this.$t('clanWar.protected', { time: this.clock(ms) });
		},
		spellText(ms: number): string {
			return this.$t('clanWar.spells.activeFor', { time: this.clock(ms) });
		},
		workReady(ms: number): string {
			return this.$t('clanWar.works.ready', { time: this.clock(ms) });
		},
		/** What a level of a work gives. */
		workEffect(work: ClanCastleWork, level: number): string {
			const values: Record<ClanCastleWork, Record<string, unknown>> = {
				armor: { life: clanCastleArmor(level) },
				swamp: { time: this.clock(clanCastleSwampDelay(level)) },
				walls: { life: CLAN_CASTLE_WALLS_LIFE * level },
				builder: { hours: clanCastleBuilderHours(level) },
				cage: {}
			};
			return this.$t(`clanWar.works.${work}.effect`, values[work]);
		},
		rest(ms: number): string {
			return ms > 0 ? this.$t('clanWar.resting', { time: this.clock(ms) }) : this.$t('clanWar.ready');
		},
		recovery(ms: number): string {
			return this.$t('clanWar.recovers', { time: this.clock(ms) });
		},
		/** An attack from the Dinoz page lands here with its fight in the address. */
		closeFight() {
			this.watching = null;
			if (this.$route.query.fight) void this.$router.replace({ query: {} });
		}
	},
	watch: {
		clanId() {
			this.war = null;
			this.loaded = false;
			void this.load();
		}
	},
	async created() {
		const { fight } = this.$route.query;
		if (typeof fight === 'string') this.watching = fight;
		await this.load();
	},
	mounted() {
		this.timer = window.setInterval(() => {
			if (!document.hidden && !this.busy) void this.load();
		}, REFRESH_MS);
	},
	beforeUnmount() {
		window.clearInterval(this.timer);
	}
});
</script>

<style lang="scss" scoped>
.war {
	padding: 6px 8px 10px;
	color: #7b3a1c;
	p {
		margin: 4px 0;
	}
}
h3,
h4 {
	color: #a5512d;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', 'Segoe UI', Arial, sans-serif;
	font-variant: small-caps;
	font-weight: bold;
	text-shadow: none;
}
h3 {
	margin: 14px 0 6px;
	font-size: 18px;
	border-bottom: 1px solid #e0b27a;
}
h4 {
	margin: 0 0 4px;
	font-size: 14px;
}
.phase {
	padding: 8px 10px;
	border: 1px solid #c97d49;
	border-radius: 6px;
	background: #f9ddb0;
	font-weight: bold;
	text-align: center;
}
.tabs {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	margin-top: 10px;
	border-bottom: 2px solid #a5512d;
	button {
		padding: 5px 12px;
		border: 1px solid #c97d49;
		border-bottom: 0;
		border-radius: 6px 6px 0 0;
		background: #f9ddb0;
		color: #a5512d;
		font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', 'Segoe UI', Arial, sans-serif;
		font-size: 16px;
		font-variant: small-caps;
		font-weight: bold;
		cursor: pointer;
		&.active {
			background: linear-gradient(#c97d49, #a5512d);
			color: #fff;
		}
		@media (max-width: 539px) {
			padding: 5px 6px;
			font-size: 13px;
		}
	}
}
.alert {
	color: #c22a12;
	font-weight: bold;
}
.note {
	font-style: italic;
	text-align: center;
}
.castle {
	display: grid;
	grid-template-columns: 1fr auto;
	margin-top: 8px;
	overflow: hidden;
	border: 1px solid #c97d49;
	border-radius: 6px;
	background: linear-gradient(105deg, #fbe5c0 40%, #dcc48a);
	@media (max-width: 539px) {
		grid-template-columns: 1fr;
		justify-items: center;
	}
}
.keep {
	min-width: 0;
	padding: 12px;
	@media (max-width: 539px) {
		order: 1;
		width: 100%;
		box-sizing: border-box;
	}
}
.place {
	font-size: 15px;
	font-weight: bold;
}
.life {
	position: relative;
	height: 18px;
	max-width: 320px;
	overflow: hidden;
	border: 1px solid #6b2a10;
	border-radius: 9px;
	background: #5b3320;
	i {
		position: absolute;
		inset: 0 auto 0 0;
		background: linear-gradient(#b9e45f, #79b52a 60%, #5e9a1c);
	}
	span {
		position: relative;
		display: block;
		color: #fff;
		font-size: 11px;
		font-weight: bold;
		line-height: 17px;
		text-align: center;
		text-shadow: 0 1px 1px #2b1508;
	}
	&.rival i {
		background: linear-gradient(#f3a05a, #d4622a 60%, #a8421a);
	}
	&.morale {
		margin: 6px 0 2px;
	}
	&.morale i {
		background: linear-gradient(#ffe08a, #e9ab22 60%, #b97c0c);
	}
}
.mana {
	display: flex;
	flex-wrap: wrap;
	gap: 6px 24px;
	margin: 10px 0;
	dt {
		font-size: 12px;
	}
	dd {
		margin: 0;
		font-size: 24px;
		font-weight: bold;
	}
}
.recipe {
	display: flex;
	flex-wrap: wrap;
	grid-column: 1 / -1;
	align-items: center;
	gap: 6px 14px;
	padding: 8px 12px;
	border-top: 1px solid #e0b27a;
	@media (max-width: 539px) {
		order: 2;
		width: 100%;
		box-sizing: border-box;
	}
	h4,
	p {
		margin: 0;
	}
}
.build .button {
	display: block;
	margin-top: 8px;
}
.build {
	margin-top: 8px;
	padding: 12px;
	border: 1px solid #c97d49;
	border-radius: 6px;
	background: #fbe5c0;
	text-align: center;
	.button {
		margin-inline: auto;
	}
}
.works {
	display: grid;
	gap: 6px;
	grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
	margin: 0 0 6px;
	padding: 0;
	list-style: none;
	li {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		padding: 8px 10px;
		border: 1px solid #e0b27a;
		border-radius: 4px;
		background: #f9ddb0;
		font-size: 12px;
	}
	p {
		margin: 0;
	}
	strong {
		display: block;
		font-size: 14px;
	}
	.finished {
		width: 100%;
		color: #2f7d1a;
		&:not(:last-child) {
			padding-bottom: 6px;
			border-bottom: 1px solid #e0b27a;
		}
	}
	.small {
		margin-top: auto;
	}
	.ready {
		font-weight: bold;
	}
}
.turnout {
	.done {
		color: #2f7d1a;
		font-weight: bold;
	}
	.note {
		text-align: left;
	}
}
.allies {
	a {
		color: #7b3a1c;
		font-size: 14px;
		font-weight: bold;
	}
	.life {
		width: 100%;
	}
	.request {
		border-color: #a5512d;
	}
	.answer {
		display: flex;
		gap: 6px;
	}
}
.spells {
	.held {
		border-color: #2f7d1a;
	}
	.finished:not(:last-child) {
		padding: 0;
		border: 0;
	}
	.finished {
		font-weight: bold;
	}
	.cast {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 4px 8px;
		width: 100%;
		margin-top: auto;
	}
	.gold {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		font-weight: bold;
	}
	.short {
		color: #c22a12;
	}
}
.guards,
.candidates {
	display: grid;
	gap: 4px;
	grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
	margin: 0 0 8px;
	padding: 0;
	list-style: none;
	li {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		padding: 2px 6px 2px 4px;
		border: 1px solid #e0b27a;
		border-radius: 4px;
		background: #f9ddb0;
		> div {
			flex: 1;
			min-width: 0;
		}
	}
	strong,
	span {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	span {
		font-size: 12px;
	}
	em {
		font-size: 12px;
	}
	.tools {
		display: flex;
		flex: none;
		align-items: center;
		gap: 4px;
	}
}
.candidates li {
	border-style: dashed;
	background: transparent;
}
.guards {
	grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
	li {
		display: block;
		padding: 3px 5px 4px;
		text-align: center;
		line-height: 1.2;
	}
	.top {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: start;
	}
	.order {
		text-align: left;
	}
	// As in the championship: the tall Dinoz need the high frame, whose lower part is empty.
	.portrait {
		margin-bottom: -32px;
		pointer-events: none;
	}
	.tools {
		flex-direction: column;
		align-items: flex-end;
	}
	li[draggable='true'] {
		cursor: grab;
	}
	.picked {
		border-color: #a5512d;
		background: #f2c27e;
	}
	.target {
		border-style: dashed;
		border-color: #a5512d;
		cursor: pointer;
	}
	.fallen {
		.portrait {
			opacity: 0.45;
		}
		em {
			display: block;
			color: #a5170a;
			line-height: 1.1;
		}
	}
	.up {
		width: 22px;
		height: 20px;
		padding: 0;
		font-size: 10px;
		line-height: 1;
	}
	.life {
		height: 14px;
		margin: 2px 0;
		span {
			font-size: 10px;
			line-height: 13px;
		}
	}
}
.order {
	width: 18px;
	text-align: center;
}
.portrait {
	flex: none;
}
.small,
.up {
	padding: 3px 8px;
	border: 1px solid #6b2a10;
	border-radius: 4px;
	background: linear-gradient(#c97d49, #a5512d);
	color: #fff;
	font-size: 12px;
	font-weight: bold;
	cursor: pointer;
	&:disabled {
		filter: grayscale(1);
		opacity: 0.6;
		cursor: default;
	}
}
.up {
	padding: 3px 6px;
}
.link {
	border: 0;
	background: none;
	color: #a5512d;
	font-weight: bold;
	text-decoration: underline;
	cursor: pointer;
}
.battle {
	margin-bottom: 8px;
	padding: 8px 10px;
	border: 1px solid #e0b27a;
	border-radius: 6px;
	background: #fbe5c0;
	&.running {
		border-color: #a5512d;
	}
	header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 6px;
		img {
			width: 28px;
			height: 28px;
		}
		a {
			color: #7b3a1c;
			font-size: 15px;
			font-weight: bold;
		}
		.end {
			margin-left: auto;
			font-weight: bold;
		}
	}
	&.won .end {
		color: #2f7d1a;
	}
	&.lost .end {
		color: #c22a12;
	}
}
.tally {
	width: 100%;
	margin-top: 6px;
	border-collapse: collapse;
	font-size: 12px;
	th,
	td {
		padding: 2px 6px;
		text-align: right;
	}
	th:first-child {
		text-align: left;
	}
	tbody tr {
		border-top: 1px solid #e9bf87;
	}
}
.fighters,
.log {
	margin: 8px 0 0;
	padding: 0;
	list-style: none;
	font-size: 12px;
	li {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 8px;
		padding: 3px 6px;
	}
}
.fighters .fallen {
	opacity: 0.6;
}
.log {
	max-height: 220px;
	overflow-y: auto;
	border-top: 1px solid #e0b27a;
	li {
		border-left: 3px solid #71b703;
		& + li {
			border-top: 1px solid #f0cf9b;
		}
	}
	.theirs {
		border-left-color: #c22a12;
	}
	span {
		flex: 1;
		min-width: 160px;
	}
}
.scroll {
	overflow-x: auto;
}
.ranking {
	width: 100%;
	border-collapse: separate;
	border-spacing: 0 1px;
	font-size: 13px;
	td {
		padding: 4px 8px;
		border-top: 1px solid #e9bf87;
		border-bottom: 1px solid #c98d52;
		background: #f6d6a4;
	}
	.rank {
		width: 28px;
		font-weight: bold;
		text-align: center;
	}
	.points {
		width: 80px;
		font-weight: bold;
		text-align: right;
		white-space: nowrap;
	}
	.name a {
		color: #7b3a1c;
		font-weight: bold;
	}
	small {
		margin-left: 6px;
		color: #c22a12;
	}
	.declare {
		text-align: right;
		.small {
			margin-left: 8px;
			white-space: nowrap;
		}
		em {
			font-size: 12px;
		}
	}
	.mine td {
		border-color: #6b2a10;
		background: #8e3e1b;
		color: #fff;
		a,
		small {
			color: #fff;
		}
	}
}
@media (max-width: 480px) {
	.wall {
		width: 96px;
		height: auto;
	}
}
</style>
