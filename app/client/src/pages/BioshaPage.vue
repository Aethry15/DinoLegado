<template>
	<TitleHeader :title="t('pageTitle.biosha')" :header="t('biosha.title')" />
	<div v-if="replay" ref="scene" class="biosha-fight">
		<FullFightAnimation
			:key="attacks"
			:fight="replay"
			talk-while-fighting
			@animation-ended="ended = true"
			@animation-failed="ended = true"
		/>
		<div v-if="result" class="biosha-result" role="status">
			<!-- A fight lasts more than a minute and there is no limit of attacks: nobody has to watch them all. -->
			<DZButton v-if="!ended" @click="ended = true">{{ t('biosha.skip') }}</DZButton>
			<template v-else>
				<p class="biosha-result__damage">{{ t('biosha.result', { damage: format(result.damage) }) }}</p>
				<p v-if="result.defeated">{{ t('biosha.finalBlow') }}</p>
				<p>{{ t('biosha.mine', { position: result.position, damage: format(result.totalDamage) }) }}</p>
				<p>{{ t('biosha.reward', { gold: format(reward.gold), xp: format(reward.xp) }) }}</p>
				<p v-if="result.eggRank" class="biosha-result__egg">
					<img :src="getImgURL('item', `item_clan_egg_${result.eggRank.toLowerCase()}`)" alt="" />
					{{ t('biosha.eggFound', { rank: result.eggRank, found: result.eggs, max: BIOSHA_MAX_EGGS }) }}
				</p>
				<p v-if="reward.levelUp">{{ t('biosha.levelUp') }}</p>
				<DZButton @click="back">{{ t('biosha.back') }}</DZButton>
			</template>
		</div>
	</div>
	<template v-else-if="state?.event">
		<div class="biosha">
			<img
				v-if="state.event.finalPhase"
				class="biosha__boss"
				:src="bossRage"
				:alt="t('biosha.bossRage')"
				width="560"
				height="602"
			/>
			<img v-else class="biosha__boss" :src="boss" :alt="t('biosha.boss')" width="520" height="473" />
			<div class="biosha__panel">
				<BioshaLife :event="state.event" />
				<template v-if="state.event.status === 'active' && state.player">
					<p v-if="wait.left.value" class="biosha__cost" role="timer">
						{{ t('biosha.nextAttack', { time: wait.text.value }) }}
					</p>
					<p v-else-if="cost" class="biosha__cost">
						<img v-if="cost.potions" :src="getImgURL('item', 'item_potion_irma')" alt="" />
						<span v-if="cost.potions > cost.stock">{{ t('biosha.potionsMissing', { ...cost }, cost.potions) }}</span>
						<span v-else-if="cost.potions">{{ t('biosha.potionsSpent', { ...cost }, cost.potions) }}</span>
						<span v-else>{{ t('biosha.actionSpent', { ...cost }, cost.dinoz) }}</span>
					</p>
					<button
						class="biosha__attack"
						type="button"
						:disabled="attacking || wait.left.value > 0 || (cost ? cost.potions > cost.stock : false)"
						@click="attack"
					>
						<img :src="getImgURL('act', 'act_attack')" alt="" />
						<span role="status">{{ t(attacking ? 'biosha.waiting' : 'biosha.attack') }}</span>
					</button>
				</template>
			</div>
		</div>
		<DZDisclaimer help round content="biosha.rules" />
		<h3 class="biosha__ranking-title">{{ t('biosha.ranking') }}</h3>
		<BioshaBoard :ranking="state.ranking" :player="state.player" />
		<BioshaPrizes />
	</template>
	<DZDisclaimer v-else-if="loaded" round content="biosha.notStarted" />
</template>

<script setup lang="ts">
import { BIOSHA_MAX_EGGS, type BioshaAttackResult } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { preFightLoader } from '@dinorpg/core/models/fight/transpiler.js';
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useToast } from 'vue-toast-notification';

import boss from '../assets/biosha/boss.webp';
import bossRage from '../assets/biosha/boss_rage.webp';
import BioshaBoard from '../components/biosha/BioshaBoard.vue';
import BioshaLife from '../components/biosha/BioshaLife.vue';
import BioshaPrizes from '../components/biosha/BioshaPrizes.vue';
import DZButton from '../components/utils/DZButton.vue';
import DZDisclaimer from '../components/utils/DZDisclaimer.vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import { resolveFightingPlace, transpileFight } from '../fight/transpileFight';
import { BioshaService } from '../services/biosha.service';
import { useBiosha } from '../utils/biosha/useBiosha';
import { useBioshaClock } from '../utils/biosha/useBioshaClock';
import { errorHandler } from '../utils/errorHandler';
import { getImgURL } from '../utils/getImgURL';

const FullFightAnimation = defineAsyncComponent(() => import('../components/fight/FightAnimation.vue'));

const { t, locale } = useI18n({ useScope: 'global' });
const toast = useToast();
const route = useRoute();
const dinozId = computed(() => Number(route.params.id));
const { state, loaded, refresh } = useBiosha(
	error => errorHandler.handle(error, toast),
	() => dinozId.value
);
const cost = computed(() => state.value?.cost);
/** Counted from the attack, so the time of watching it is already part of the wait. */
const wait = useBioshaClock(() => state.value?.player?.nextAttackAt);

const attacking = ref(false);
const attacks = ref(0);
const replay = shallowRef<preFightLoader>();
const result = ref<BioshaAttackResult>();
const reward = ref({ gold: 0, xp: 0, levelUp: false });
const ended = ref(false);
const scene = useTemplateRef<HTMLElement>('scene');
const format = (value: number) => value.toLocaleString(locale.value);

async function attack() {
	if (attacking.value) return;
	attacking.value = true;
	try {
		const fight = await BioshaService.attack(dinozId.value, cost.value?.potions ?? 0);
		result.value = fight.biosha;
		reward.value = { gold: fight.goldEarned, xp: fight.xpEarned, levelUp: fight.levelUp };
		ended.value = false;
		attacks.value++;
		const history = transpileFight(fight.fighters, fight.history, t, fight.result, undefined, undefined, true);
		const place = resolveFightingPlace(PlaceEnum.FORCEBRUT);
		if (history && place) replay.value = { ...place, history: history.filter(Boolean) } as preFightLoader;
		// The button is under the picture: the fight would start above what is on the screen.
		await nextTick();
		scene.value?.scrollIntoView({ block: 'nearest' });
		// The new life of the bar waits behind the fight.
		await refresh().catch(() => undefined);
	} catch (error) {
		errorHandler.handle(error, toast);
		// He may have fallen, or run away, since the page was opened.
		await refresh().catch(() => undefined);
	} finally {
		attacking.value = false;
	}
}

function back() {
	replay.value = undefined;
	result.value = undefined;
}
</script>

<style lang="scss" scoped>
.biosha {
	align-self: center;
	box-sizing: border-box;
	display: grid;
	justify-items: center;
	width: 100%;
	max-width: 520px;
	overflow: hidden;
	border: 3px solid #7a4528;
	border-radius: 10px;
	background: #5b2c18 url('../assets/place/forcebrut.webp') top center / cover no-repeat;
}
.biosha__boss {
	width: min(300px, 78%);
	height: auto;
	margin-top: 12px;
	filter: drop-shadow(0 6px 5px rgb(0 0 0 / 55%));
}
.biosha__panel {
	box-sizing: border-box;
	display: grid;
	gap: 10px;
	width: 100%;
	padding: 12px;
	background: rgb(60 24 12 / 92%);
	color: #fce3bc;
}
.biosha__cost {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	margin: 0;
	text-align: center;

	img {
		width: auto;
		height: 24px;
	}
}
.biosha__attack {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 10px;
	justify-self: center;
	min-height: 44px;
	padding: 4px 18px;
	border: 1px solid #fce3bc;
	border-radius: 10px;
	background: #9a2414;
	color: #fff2d8;
	font-size: 13pt;
	font-weight: bold;
	cursor: pointer;

	&:hover:not(:disabled) {
		background: #7a180b;
	}
	&:focus-visible {
		outline: 2px solid #fce3bc;
		outline-offset: 2px;
	}
	&:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
}
.biosha__ranking-title {
	margin: 12px 4px 4px;
}
.biosha-fight {
	align-self: center;
	max-width: 100%;
	/* Under the bar that stays at the top. */
	scroll-margin-top: 56px;
}
.biosha-result {
	display: grid;
	justify-items: center;
	gap: 6px;
	margin-top: 10px;
	padding: 12px;
	border: 3px solid #7a4528;
	border-radius: 10px;
	background: #5b2c18;
	color: #fce3bc;
	text-align: center;

	p {
		margin: 0;
	}
}
.biosha-result__egg {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	font-weight: bold;

	img {
		width: auto;
		height: 32px;
	}
}
.biosha-result__damage {
	font-size: 1.15em;
	font-weight: bold;
}
</style>
