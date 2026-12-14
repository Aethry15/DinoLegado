<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/dinoz/DinozStatus.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors on 2026-02-09.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div class="fx" @click="displayStatus = !displayStatus">
		<p>{{ $t('dinozPage.fx') }}</p>
		<div class="status">
			<template v-for="status in dinozStatus" :key="status.statusId">
				<Tippy theme="normal" v-if="statusList.displayed[status.statusId]">
					<img
						:src="getImgURL('status', `fx_${statusList.imgName[status.statusId]}`)"
						:alt="statusList.imgName[status.statusId]"
					/>
					<template #content>
						<h1 v-html="formatContent($t(`status.name.${status.statusId}`))"></h1>
						<p v-html="formatContent($t(`status.description.${status.statusId}`))"></p>
					</template>
				</Tippy>
			</template>
			<!-- Concentración (portal del Mundo Sombra) o formación (puerta de Caushemesh): un puesto por Dino. -->
			<Tippy v-if="concentration" theme="normal" class="concentration">
				<span class="concentration-title">
					{{ $t(`dinozPage.concentration.title.${concentration.kind}`) }}
					<b>{{ concentration.participants }} / {{ concentration.required }}</b>
				</span>
				<span class="concentration-places" :class="{ many: concentration.required > 7 }">
					<span
						v-for="place in concentration.required"
						:key="place"
						class="concentration-place"
						:class="{ taken: place <= concentration.participants }"
					>
						<img :src="getImgURL('icons', 'small_member')" alt="" />
					</span>
				</span>
				<template #content>
					<h1>{{ $t(`dinozPage.concentration.title.${concentration.kind}`) }}</h1>
					<p>
						{{
							concentration.open
								? $t(`dinozPage.concentration.open.${concentration.kind}`)
								: $t(`dinozPage.concentration.missing.${concentration.kind}`, {
										count: concentration.required - concentration.participants
									})
						}}
					</p>
				</template>
			</Tippy>
		</div>
	</div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import { statusList } from '../../constants/status';
import type { DinozConcentrationProgress } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import type { DinozStatusLite } from '@dinorpg/core/models/dinoz/dinozStatus.js';

export default defineComponent({
	name: 'DinozStatus',
	data() {
		return {
			statusList: statusList,
			displayStatus: false as boolean
		};
	},
	props: {
		dinozStatus: Array as PropType<DinozStatusLite[]>,
		concentration: Object as PropType<DinozConcentrationProgress | null>
	}
});
</script>

<style lang="scss" scoped>
.fx {
	grid-area: status;
	justify-self: stretch;
	display: flex;
	flex-direction: column;
	background:
		url('../../assets/background/banniere_left.webp') no-repeat,
		url('../../assets/background/banniere_middle.webp') repeat-x,
		url('../../assets/background/banniere_right.webp') no-repeat;
	background-position-x: left, center, right;
	background-size: auto;
	box-shadow: inset 0 0 1px 2px #d3a76a;
	border-style: hidden solid solid solid;
	border-width: 0 1px 1px 1px;
	border-color: #9f5841;
	p {
		color: white;
		padding-left: 2px;
		font-size: 7.5pt;
		text-shadow: 0.5px 0 1px grey;
		text-transform: uppercase;
		font-family: 'Trebuchet MS', Arial, sans-serif;
		font-weight: bold;
		margin-top: 1.2px;
	}
	img {
		border: 1px solid transparent;
		border-radius: 5px;
		&:hover {
			border-color: white;
		}
	}
	.status {
		background: linear-gradient(180deg, rgba(186, 107, 66, 1) 0%, rgba(211, 152, 96, 1) 100%);
		display: flex;
		flex-wrap: wrap;
		height: 100%;
		align-content: baseline;
	}
	.concentration {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 3px 4px 4px;
		margin-top: 2px;
		border-top: 1px solid rgba(159, 88, 65, 0.6);
	}
	.concentration-title {
		color: white;
		font-size: 7.5pt;
		font-family: 'Trebuchet MS', Arial, sans-serif;
		font-weight: bold;
		text-transform: uppercase;
		text-shadow: 0.5px 0 1px #6b3a24;
		b {
			color: #ffe7a8;
			margin-left: 3px;
		}
	}
	.concentration-places {
		display: flex;
		flex-wrap: wrap;
		gap: 3px;
	}
	.concentration-place {
		width: 17px;
		height: 17px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 1px solid #9f5841;
		background: rgba(107, 58, 36, 0.35);
		box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.35);
		img {
			width: 11px;
			height: 11px;
			border: none;
			filter: grayscale(1) brightness(0.8);
			opacity: 0.35;
		}
		&.taken {
			background: radial-gradient(circle at 35% 30%, #fff3c4 0%, #f2c46b 55%, #d3a76a 100%);
			box-shadow:
				inset 0 0 1px 1px #fff3c4,
				0 0 2px #6b3a24;
			img {
				filter: none;
				opacity: 1;
			}
		}
	}
	.concentration-places.many .concentration-place {
		width: 14px;
		height: 14px;
		img {
			width: 9px;
			height: 9px;
		}
	}
}
@media (max-width: 539px) {
	.fx {
		width: calc(100% - 1px);
	}
}
</style>
