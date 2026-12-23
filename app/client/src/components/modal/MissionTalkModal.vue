<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/modal/NPCModal.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors from 2026-04-13 through 2026-04-20.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<Transition>
		<div v-if="textKey" class="modal-background" @click="$emit('close')">
			<div class="box" role="dialog" aria-modal="true" :aria-label="$t(nameKey)" @click.stop>
				<p class="name">{{ $t(nameKey) }}</p>
				<div class="dialog" tabindex="0" v-html="formatContent($t(textKey).toString())" />
				<DZButton class="continue" @click="$emit('close')">
					{{ $t('button.continue') }}
				</DZButton>
			</div>
		</div>
	</Transition>
</template>

<script lang="ts">
import { defineComponent } from 'vue';

import DZButton from '../utils/DZButton.vue';

export default defineComponent({
	name: 'MissionTalkModal',
	components: {
		DZButton
	},
	props: {
		textKey: {
			type: String,
			required: true
		},
		nameKey: {
			type: String,
			required: true
		}
	},
	emits: ['close']
});
</script>

<style lang="scss" scoped>
@use 'sass:color';
.modal-background {
	position: fixed;
	background: color.adjust(#09092d, $alpha: -0.4);
	top: 0;
	right: 0;
	bottom: 0;
	left: 0;
	z-index: 999;
	transition: all 0.3s;
	display: flex;
	justify-content: center;
	align-items: center;
	.box {
		box-sizing: border-box;
		width: min(510px, calc(100% - 24px));
		max-height: calc(100vh - 32px);
		max-height: calc(100dvh - 32px);
		padding: 20px 20px 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		overflow-wrap: anywhere;
		background:
			url('../../assets/background/dialog_top_left.webp'), url('../../assets/background/dialog_top_right.webp'),
			url('../../assets/background/dialog_top_center.webp'), url('../../assets/background/dialog_footer_left.webp'),
			url('../../assets/background/dialog_footer_right.webp'), url('../../assets/background/dialog_footer_center.webp'),
			url('../../assets/background/dialog_center_left.webp'), url('../../assets/background/dialog_center_right.webp'),
			url('../../assets/background/dialog_center_center.webp');
		background-position-x: left, right, center, left, right, center, left, right, center;
		background-position-y: top, top, top, bottom, bottom, bottom, 40px, 40px, 40px;
		background-repeat: no-repeat, no-repeat, repeat-x, no-repeat, no-repeat, repeat-x, repeat-y, repeat-y, repeat;
		.name {
			margin: 0;
			font-variant: small-caps;
			font-weight: bold;
			font-size: 16px;
			line-height: 1.2;
			color: #693118;
		}
		.dialog {
			min-height: 0;
			overflow-y: auto;
			overscroll-behavior: contain;
			color: #fff3b3;
			font-size: 14px;
			font-style: italic;
			line-height: 1.45;
			text-align: justify;
			text-align-last: start;
			hyphens: auto;
			hyphenate-limit-chars: 7 3 3;
		}
		.continue {
			align-self: center;
			flex-shrink: 0;
		}
	}
}
</style>
