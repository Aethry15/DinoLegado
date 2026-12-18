<!-- A random fight between a player's own Dinoz (up to 3 vs 3), opened from their profile. Reloading the page shows the same match; the button asks for a new one. -->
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
		<div class="actions">
			<DZButton :disabled="loading || waitSeconds > 0" @click="next()">
				{{ $t('dojo.simulation.next') }}<template v-if="waitSeconds > 0"> ({{ waitSeconds }})</template>
			</DZButton>
		</div>
	</div>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, toRaw } from 'vue';
import type { DojoFightResume } from '@dinorpg/core/models/dojo/dojoFightResume.js';
import { DOJO_SIMULATION_COOLDOWN_MS } from '@dinorpg/core/models/dojo/constants.js';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import type { preFightLoader } from '@dinorpg/core/models/fight/transpiler.js';
import { resolveFightingPlace, transpileFight } from '../../fight/transpileFight.js';
import { DojoService } from '../../services/dojo.service.js';
import { loadStoredSimulation, remainingSeconds, storeSimulation } from '../../utils/dojoSimulationStorage.js';
import { errorHandler } from '../../utils/errorHandler.js';
import DZButton from '../utils/DZButton.vue';
import Loading from '../utils/Loading.vue';
import TitleHeader from '../utils/TitleHeader.vue';

export default defineComponent({
	name: 'DojoSimulation',
	components: {
		TitleHeader,
		Loading,
		DZButton,
		FullFightAnimation: defineAsyncComponent(() => import('../fight/FightAnimation.vue'))
	},
	data() {
		return {
			fight: undefined as undefined | preFightLoader,
			empty: false,
			busy: false,
			loading: false,
			waitSeconds: 0,
			timer: undefined as undefined | ReturnType<typeof setInterval>,
			round: 0
		};
	},
	computed: {
		profileId(): string {
			return this.$route.params.userId.toString();
		}
	},
	async mounted() {
		const stored = loadStoredSimulation(this.profileId);
		if (stored) {
			this.show(stored);
			this.startWait(stored.readyAt ?? 0);
		} else await this.next();
	},
	beforeUnmount() {
		clearInterval(this.timer);
	},
	methods: {
		async next() {
			if (this.loading || this.waitSeconds > 0) return;
			const profileId = this.profileId;
			// The current animation is closed before the next one is built: two at once leave the new one loading.
			this.fight = undefined;
			this.loading = true;
			this.busy = false;
			this.empty = false;
			try {
				const { fight, busy } = await DojoService.getSimulation(profileId);
				if (this.$route.params.userId !== profileId) return;
				if (!fight) {
					this.fight = undefined;
					this.busy = busy === true;
					this.empty = !this.busy;
					return;
				}
				storeSimulation(this.profileId, fight);
				this.show(fight);
				this.startWait();
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			} finally {
				this.loading = false;
			}
		},
		/** The server gives a new simulation at most this often; the button waits as long. */
		startWait(readyAt = Date.now() + DOJO_SIMULATION_COOLDOWN_MS) {
			clearInterval(this.timer);
			this.waitSeconds = remainingSeconds(readyAt);
			if (!this.waitSeconds) return;
			this.timer = setInterval(() => {
				this.waitSeconds = remainingSeconds(readyAt);
				if (this.waitSeconds <= 0) clearInterval(this.timer);
			}, 1000);
		},
		show(fight: DojoFightResume) {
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
