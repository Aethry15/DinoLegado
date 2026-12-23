<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/dinoz/ChooseDinozName.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors from 2026-02-09 through 2026-05-10.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<TitleHeader :title="`${$t('pageTitle.dinozNaming')}`" :header="$t(`dinozPage.chooseDinoz.pageName`)"></TitleHeader>
	<DZDisclaimer help round content="dinozPage.chooseDinoz.information" />
	<div id="chooseDinozName">
		<div class="dinoz_display">
			<Suspense>
				<DinozAnimation
					:key="dinozData.display"
					:display="dinozData.display"
					:life="1"
					flip
					:race="dinozData.race.raceId"
				></DinozAnimation>
				<template #fallback> <Loading /> </template>
			</Suspense>
		</div>
		<div class="naming">
			<label for="namingDinoz" class="name">{{ $t('dinozPage.chooseDinoz.nomDuDinoz') }}</label>
			<div class="name-field">
				<DZInput
					id="namingDinoz"
					v-model="dinozName"
					type="text"
					:maxlength="DINOZ_NAME_MAX_LENGTH"
					aria-describedby="dinoz-name-count"
				/>
				<span id="dinoz-name-count">{{ dinozName.length }}/{{ DINOZ_NAME_MAX_LENGTH }}</span>
			</div>
			<DZButton :disabled="!dinozName.trim()" @click="nameDinoz()">{{ $t('button.name') }}</DZButton>
		</div>
	</div>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, type PropType } from 'vue';
import { errorHandler } from '../../utils/errorHandler';
import { DinozService } from '../../services/dinoz.service';
import { dinozStore } from '../../store/dinozStore';
import { DINOZ_NAME_MAX_LENGTH, type DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import TitleHeader from '../../components/utils/TitleHeader.vue';
import DZDisclaimer from '../utils/DZDisclaimer.vue';
import DZButton from '../utils/DZButton.vue';
import DZInput from '../utils/DZInput.vue';
import { useTutorialStore } from '../../store/tutorialStore';

export default defineComponent({
	name: 'ChooseDinozName',
	components: {
		DZButton,
		DZDisclaimer,
		DZInput,
		TitleHeader,
		DinozAnimation: defineAsyncComponent(() => import('./DinozAnimation.vue'))
	},
	data() {
		return {
			dinozStore: dinozStore(),
			tutorialStore: useTutorialStore(),
			dinozName: '',
			DINOZ_NAME_MAX_LENGTH
		};
	},
	props: {
		dinozData: { type: Object as PropType<DinozFiche>, required: true }
	},
	emits: ['setNameChoosen'],
	methods: {
		async nameDinoz(): Promise<void> {
			const name = this.dinozName.trim();
			if (name && name.length <= DINOZ_NAME_MAX_LENGTH) {
				try {
					await DinozService.setDinozName(this.dinozData.id, name);
				} catch (err) {
					errorHandler.handle(err, this.$toast);
					return;
				}
				// Update dinozList in store
				const dinozList: Array<DinozFiche> = this.dinozStore.getDinozList;
				const dinozToUpdate = dinozList.find(dinoz => dinoz.id == this.dinozData.id);
				if (!dinozToUpdate) {
					this.$toast.open({
						message: this.$t('toast.dinozNotFound'),
						type: 'error'
					});
					return;
				}
				dinozToUpdate.name = name;
				this.dinozStore.setDinozList(dinozList);
				// Set parent's data to display dinoz page
				this.$emit('setNameChoosen', name);
				try {
					await this.tutorialStore.load();
				} catch (err) {
					console.error('[tutorial] Failed to refresh tutorial after Dinoz naming', err);
				}
			}
		}
	},
	mounted() {}
});
</script>

<style lang="scss" scoped>
.disclaimer {
	margin: 10px auto;
	justify-content: center;
}
#chooseDinozName {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	align-items: center;
}
.naming {
	display: flex;
	align-items: center;
	max-width: 310px;
	flex-wrap: wrap;
	justify-content: center;
	gap: 10px;
}
.name {
	width: 95px;
	text-align: center;
	font-variant: normal;
	font-weight: bold;
	font-size: 8pt;
	color: #ffee92;
	background-color: #e4aa69;
	border-radius: 10px;
	-webkit-border-radius: 10px;
	grid-column: 1;
	grid-row: 1;
}
.name-field {
	position: relative;
	width: 200px;
	max-width: 100%;
	input {
		width: 100%;
		padding-right: 46px;
	}
	#dinoz-name-count {
		position: absolute;
		right: 8px;
		top: 50%;
		transform: translateY(-50%);
		font-size: 11px;
		font-weight: bold;
		font-variant-numeric: tabular-nums;
		color: #fff3b3;
		pointer-events: none;
	}
}
.button {
	grid-row: 2;
	grid-column: 1 / 2;
}
</style>
