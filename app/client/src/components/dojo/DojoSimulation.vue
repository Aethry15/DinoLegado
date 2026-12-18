<!-- A random fight between a player's own Dinoz (up to 3 vs 3), opened from their profile. A new match on every visit. -->
<template>
	<div id="dojoSimulation">
		<TitleHeader :title="$t('pageTitle.dojo')" />
		<p class="intro">{{ $t('dojo.simulation.intro') }}</p>
		<FightHeader v-if="fight" :leftPlayer="player" :rightPlayer="player" />
		<div v-if="fight" class="content">
			<Suspense :key="round">
				<FullFightAnimation :fight="fight" />
				<template #fallback> <Loading /> </template>
			</Suspense>
		</div>
		<p v-else-if="empty" class="intro">{{ $t('dojo.simulation.notEnoughDinoz') }}</p>
		<Loading v-else />
		<div class="actions">
			<DZButton @click="simulate()">{{ $t('dojo.simulation.again') }}</DZButton>
		</div>
	</div>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, toRaw } from 'vue';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import type { preFightLoader } from '@dinorpg/core/models/fight/transpiler.js';
import type { UserToolTip } from '@dinorpg/core/models/user/userToolTip.js';
import { resolveFightingPlace, transpileFight } from '../../fight/transpileFight.js';
import { DojoService } from '../../services/dojo.service.js';
import { errorHandler } from '../../utils/errorHandler.js';
import DZButton from '../utils/DZButton.vue';
import Loading from '../utils/Loading.vue';
import TitleHeader from '../utils/TitleHeader.vue';
import FightHeader from '../fight/FightHeader.vue';

export default defineComponent({
	name: 'DojoSimulation',
	components: {
		TitleHeader,
		FightHeader,
		DZButton,
		Loading,
		FullFightAnimation: defineAsyncComponent(() => import('../fight/FightAnimation.vue'))
	},
	data() {
		return {
			fight: undefined as undefined | preFightLoader,
			player: null as null | UserToolTip,
			empty: false,
			round: 0
		};
	},
	async mounted() {
		await this.simulate();
	},
	methods: {
		async simulate() {
			this.fight = undefined;
			this.empty = false;
			try {
				const { fight } = await DojoService.getSimulation(this.$route.params.userId.toString());
				if (!fight) {
					this.empty = true;
					return;
				}
				const history = transpileFight(
					structuredClone(toRaw(fight.fighters as FighterRecap[])),
					fight.history as FightStep[],
					this.$t,
					fight.result,
					undefined,
					undefined,
					true
				);
				if (!history) return;
				this.player = fight.leftPlayer;
				this.round++;
				this.fight = {
					...resolveFightingPlace(fight.place, fight.background),
					history: history.filter(step => step != undefined)
				};
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			}
		}
	}
});
</script>

<style lang="scss" scoped>
#dojoSimulation {
	align-self: center;
}
.intro {
	text-align: center;
	margin: 6px 0;
}
.content,
.actions {
	display: flex;
	justify-content: center;
	margin-top: 6px;
}
</style>
