<!-- A random fight between a player's own Dinoz (up to 3 vs 3), opened from their profile. Reloading the page plays a new match. -->
<template>
	<div id="dojoSimulation">
		<TitleHeader :title="$t('pageTitle.dojo')" />
		<div v-if="fight" class="content">
			<Suspense :key="round">
				<FullFightAnimation :fight="fight" />
				<template #fallback> <Loading /> </template>
			</Suspense>
		</div>
		<p v-else-if="busy" class="intro">{{ $t('dojo.simulation.busy') }}</p>
		<p v-else-if="empty" class="intro">{{ $t('dojo.simulation.notEnoughDinoz') }}</p>
		<Loading v-else />
	</div>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, toRaw } from 'vue';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import type { preFightLoader } from '@dinorpg/core/models/fight/transpiler.js';
import { resolveFightingPlace, transpileFight } from '../../fight/transpileFight.js';
import { DojoService } from '../../services/dojo.service.js';
import { errorHandler } from '../../utils/errorHandler.js';
import Loading from '../utils/Loading.vue';
import TitleHeader from '../utils/TitleHeader.vue';

export default defineComponent({
	name: 'DojoSimulation',
	components: {
		TitleHeader,
		Loading,
		FullFightAnimation: defineAsyncComponent(() => import('../fight/FightAnimation.vue'))
	},
	data() {
		return {
			fight: undefined as undefined | preFightLoader,
			empty: false,
			busy: false,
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
			this.busy = false;
			try {
				const { fight, busy } = await DojoService.getSimulation(this.$route.params.userId.toString());
				if (!fight) {
					this.busy = busy === true;
					this.empty = !this.busy;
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
.content {
	display: flex;
	justify-content: center;
	margin-top: 6px;
}
</style>
