<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/modal/ResurrectModal.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors from 2026-02-25 through 2026-05-27.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div v-if="enabled" class="modal-background">
		<div class="modal-box">
			<button class="modal-close" @click="$emit('close')">{{ $t(`modal.close`) }}</button>
			<p v-if="isCursed" role="status">{{ $t('toast.demyomRestriction.reincarnate') }}</p>
			<div v-else class="details">
				<div v-if="specialEligible && specialRemaining" class="choice">
					<div class="title">
						<p
							v-html="
								formatContent(
									$t('reincarnate.choice1.name', {
										price: $n(renacerPrice),
										goldIcon: `<img src='${getImgURL('icons', 'small_gold')}' alt='gold'/>`
									})
								)
							"
						/>
					</div>
					<p role="status">
						{{ $t('reincarnate.quota', { remaining: specialRemaining, limit: specialLimit }) }}
						{{ $t('reincarnate.yearly', { count: yearlyRefund }) }}
					</p>
					<a class="button" @click="reincarnate(true)">{{ $t(`reincarnate.choice1.action`) }}</a>
					<p>
						{{ $t(`reincarnate.choice1.explanation`) }}
					</p>
					<ul>
						<li>{{ $t(`reincarnate.choice1.list1`) }}</li>
						<li>{{ $t(`reincarnate.choice1.list2`) }}</li>
					</ul>
				</div>

				<div v-if="canReincarnateHere" class="choice">
					<div class="title">
						<p v-html="formatContent($t(`reincarnate.choice2.name`))" />
					</div>
					<p v-if="specialEligible && !specialRemaining" role="status">
						{{ $t('toast.specialReincarnationLimit') }}
						{{ $t('reincarnate.yearly', { count: yearlyRefund }) }}
					</p>
					<a class="button" @click="reincarnate(false)">{{ $t(`reincarnate.choice2.action`) }}</a>
					<p>
						{{ $t(`reincarnate.choice2.explanation`) }}
					</p>
					<ul>
						<li>{{ $t(`reincarnate.choice1.list1`) }}</li>
						<li>{{ $t(`reincarnate.choice2.list2`) }}</li>
					</ul>
				</div>
			</div>
		</div>
	</div>
</template>

<script lang="ts">
import { DinozService } from '../../services/index.js';
import { defineComponent, type PropType } from 'vue';
import { errorHandler } from '../../utils/errorHandler.js';
import eventBus from '../../events/index.js';
import { getImgURL } from '../../utils/getImgURL.js';
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import {
	canReincarnate,
	getSpecialReincarnationPrice,
	remainingSpecialReincarnations,
	SPECIAL_REINCARNATION_LIMIT,
	SPECIAL_REINCARNATION_YEARLY_REFUND
} from '@dinorpg/core/models/dinoz/reincarnation.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { userStore } from '../../store/userStore.js';

export default defineComponent({
	name: 'Reincarnate',
	props: {
		enabled: Boolean,
		dinoz: {
			type: Object as PropType<DinozFiche>,
			required: true,
			default: 1
		}
	},
	setup() {
		const uStore = userStore();
		return {
			uStore,
			getImgURL,
			specialLimit: SPECIAL_REINCARNATION_LIMIT,
			yearlyRefund: SPECIAL_REINCARNATION_YEARLY_REFUND
		};
	},
	computed: {
		isCursed(): boolean {
			return this.dinoz.status.some(status => status.statusId === DinozStatusId.CUSCOUZ_MALEDICTION);
		},
		canReincarnateHere(): boolean {
			return canReincarnate(this.dinoz);
		},
		specialEligible(): boolean {
			return canReincarnate(this.dinoz, 'special');
		},
		specialRemaining(): number {
			return remainingSpecialReincarnations(this.uStore.keepSeedReincarnationCount);
		},
		renacerPrice(): number {
			return getSpecialReincarnationPrice(this.uStore.keepSeedReincarnationCount);
		}
	},
	methods: {
		async reincarnate(keepSeed: boolean): Promise<void> {
			if (this.isCursed || !this.canReincarnateHere || (keepSeed && (!this.specialEligible || !this.specialRemaining)))
				return;
			const dinozId = parseInt(this.$route.params.id as string);
			const expectedPrice = keepSeed ? this.renacerPrice : undefined;

			const confirmFinal = await this.$confirm({
				header: this.$t('popup.attention'),
				message:
					expectedPrice === undefined
						? this.$t('reincarnate.finalWarning')
						: this.$t('reincarnate.renacerWarning', { price: this.$n(expectedPrice) }),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject')
			});
			if (!confirmFinal) return;

			try {
				await DinozService.reincarnate(dinozId, keepSeed, expectedPrice);
				if (keepSeed) {
					this.uStore.incrementKeepSeedReincarnationCount();
				} else {
					this.uStore.incrementClassicReincarnationCount();
				}
				this.$toast.open({
					message: this.$t('toast.reincarnation'),
					type: 'info'
				});

				await this.$refreshGold();
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			}
			eventBus.emit('refreshDinoz', true);
			eventBus.emit('refreshInventory', true);
			this.$emit('close');
		}
	}
});
</script>

<style lang="scss" scoped>
@use 'sass:color';
.choice {
	display: flex;
	flex-direction: column;
	position: relative;
	width: 260px;
	min-height: 235px;
	padding: 5px;
	background-color: #bc683c;
	font-size: 10pt;
	border-radius: 10px;
	-webkit-border-radius: 10px;
	.title {
		min-height: 34px;
		margin-bottom: 5px;
		color: #ffee92;
		font-size: 13pt;
		line-height: 11pt;
		border-bottom: 1px solid #ffee92;
		img {
			display: block;
			float: left;
			margin-right: 5px;
			position: relative;
		}
	}
	.button {
		order: 1;
		margin: auto auto 0;
	}
	ul {
		list-style: square;
		margin: 0px;
		padding: 0px;
		padding-left: 30px;
		color: #fce3bc;
	}
}
.details {
	margin-top: 10px;
	font-size: 0.65em;
	display: flex;
	gap: 12px;
	flex-wrap: wrap;
	justify-content: space-around;
}
.modal-background {
	position: fixed;
	background: color.adjust(#09092d65, $alpha: 0.4);
	top: 0;
	right: 0;
	bottom: 0;
	left: 0;
	z-index: 999;
	transition: all 0.3s;
	display: flex;
	justify-content: center;
	align-items: center;
	.modal-box {
		max-width: min(600px, 100vw);
		max-height: 95vh;
		box-sizing: border-box;
		overflow: auto;
		position: absolute;
		padding: 2em 12px 12px;
		font-size: 1.1em;
		background-color: #fff0d1;
		border-radius: 3px;
		border: 1px solid #efbf86;
		box-shadow:
			0 0 0 1px #aa885f,
			0 0 5px 1px #aa885f;
		animation: blowUpModal 0.5s cubic-bezier(0.165, 0.84, 0.44, 1) forwards;
	}
}
.modal-close {
	cursor: pointer;
	position: absolute;
	text-align: center;
	right: 0;
	top: 0;
	padding: 5px;
	background-color: #fadcb0;
	color: color.adjust(brown, $alpha: -0.4);
	font-size: 0.85em;
	letter-spacing: 0.03em;
	text-decoration: none;
	font-variant: small-caps;
	transition: all 0.15s;
	&:hover,
	&:focus,
	&:active {
		color: black;
	}
}
@keyframes blowUpModal {
	0% {
		transform: scale(0);
	}
	100% {
		transform: scale(1);
	}
}
@media (max-width: 699px) {
	.details {
		flex-direction: column;
		gap: 20px;
	}
}
</style>
