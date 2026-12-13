<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/modal/ResurrectModal.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors from 2026-02-25 through 2026-05-08.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div v-if="enabled" class="modal-background">
		<div class="modal-box">
			<button class="modal-close" @click="$emit('close')">{{ $t(`modal.close`) }}</button>
			<div class="details">
				<div class="choice">
					<div class="title">
						<img :src="getImgURL('act', 'act_default')" alt="icon" />
						<p v-html="formatContent($t(`resurrection.choice1.name`))" />
					</div>
					<a class="button" @click="resurrect()">{{ $t(`resurrection.choice1.resurrect`) }}</a>
					<p>
						{{ $t(`resurrection.choice1.explanation`) }}
					</p>
					<ul>
						<li>{{ $t(`resurrection.choice1.list1`) }}</li>
						<li>{{ $t(`resurrection.choice1.list2`) }}</li>
					</ul>
					<p></p>
				</div>
				<div class="choice">
					<div class="title">
						<img :src="getImgURL('act', 'act_angel')" alt="icon" />
						<p v-html="formatContent($t(`resurrection.choice2.name`))" />
					</div>
					<a class="button" @click="useAngelPotion()">{{ $t(`resurrection.choice2.resurrect`) }}</a>
					<p>
						<i18n-t keypath="resurrection.choice2.explanation" tag="div" class="text">
							<template v-slot:boutique>
								<a class="link" @click="$router.push({ name: 'ShopItems', params: { name: 'flying' } })"> boutique </a>
							</template>
						</i18n-t>
					</p>
					<ul>
						<li>{{ $t(`resurrection.choice2.list1`) }}</li>
						<li>{{ $t(`resurrection.choice2.list2`) }}</li>
					</ul>
					<p></p>
				</div>
			</div>
			<fieldset v-if="dinoz.renaissance" class="renaissance">
				<legend>{{ $t('renaissance.title') }}</legend>
				<p>{{ $t('renaissance.description') }}</p>
				<p>{{ $t('renaissance.price', { price: $n(dinoz.renaissance.price) }) }}</p>
				<label>
					{{ $t('renaissance.skill') }}
					<select v-model="retainedSkillId" :disabled="renaissancePending">
						<option :value="null" disabled>{{ $t('renaissance.select') }}</option>
						<option v-for="skillId in dinoz.renaissance.skillIds" :key="skillId" :value="skillId">
							{{ skillName(skillId) }}
						</option>
					</select>
				</label>
				<button
					type="button"
					class="button"
					:disabled="retainedSkillId === null || renaissancePending"
					@click="renaissance"
				>
					{{ $t('renaissance.action') }}
				</button>
			</fieldset>
		</div>
	</div>
</template>

<script lang="ts">
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { type Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { DinozService, InventoryService } from '../../services/index.js';
import { defineComponent, type PropType } from 'vue';
import { errorHandler } from '../../utils/errorHandler.js';
import { ItemEffect } from '@dinorpg/core/models/enums/ItemEffect.js';
import { formatText } from '../../utils/formatText.js';
import eventBus from '../../events/index.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';

export default defineComponent({
	name: 'Resurrect',
	props: {
		enabled: Boolean,
		dinoz: { type: Object as PropType<DinozFiche>, required: true }
	},
	data() {
		return { retainedSkillId: null as number | null, renaissancePending: false };
	},
	watch: {
		enabled() {
			this.retainedSkillId = null;
		},
		'dinoz.id'() {
			this.retainedSkillId = null;
		}
	},
	methods: {
		skillName(skillId: number): string {
			return this.$t(`skill.name.${skillList[skillId as Skill].name}`);
		},
		async renaissance(): Promise<void> {
			const dinozId = this.dinoz.id;
			const offer = this.dinoz.renaissance;
			const skillId = this.retainedSkillId;
			if (this.renaissancePending || !offer || skillId === null || !offer.skillIds.includes(skillId)) return;
			this.renaissancePending = true;
			try {
				const confirmed = await this.$confirm({
					header: this.$t('renaissance.title'),
					message: this.$t('renaissance.confirm', { skill: this.skillName(skillId), price: this.$n(offer.price) }),
					acceptLabel: this.$t('popup.accept'),
					rejectLabel: this.$t('popup.reject')
				});
				if (!confirmed || this.dinoz.id !== dinozId || !this.enabled) return;
				await DinozService.renaissance(dinozId, skillId, offer.price);
				eventBus.emit('refreshDinoz', true);
				eventBus.emit('refreshInventory', true);
				this.$emit('close');
				await this.$refreshGold();
			} catch (e) {
				errorHandler.handle(e, this.$toast);
				eventBus.emit('refreshDinoz', true);
			} finally {
				this.renaissancePending = false;
			}
		},
		async resurrect(): Promise<void> {
			const dinozId = parseInt(this.$route.params.id as string);
			try {
				const rez = await DinozService.resurrectDinoz(dinozId);
				if (rez && rez.category === ItemEffect.QUEST) {
					this.$toast.open({
						message: formatText(this.$t(String(rez.value))),
						type: 'info'
					});
				}
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			}
			eventBus.emit('refreshDinoz', true);
			this.$emit('close');
		},
		async useAngelPotion(): Promise<void> {
			const dinozId = parseInt(this.$route.params.id as string);
			try {
				await InventoryService.useInventoryItem(Item.POTION_ANGEL, dinozId);
			} catch (e) {
				errorHandler.handle(e, this.$toast);
			}
			eventBus.emit('refreshDinoz', true);
			this.$emit('close');
		}
	}
});
</script>

<style lang="scss" scoped>
@use 'sass:color';
.choice {
	float: left;
	position: relative;
	width: 250px;
	height: 220px;
	padding: 5px;
	background-color: #bc683c;
	font-size: 10pt;
	border-radius: 10px;
	-webkit-border-radius: 10px;
	.link {
		color: white;
		cursor: pointer;
		text-decoration: underline;
		font-variant: small-caps;
		font-weight: bold;
	}
	.title {
		height: 34px;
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
		position: absolute;
		margin-top: 130px;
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
	gap: 80px;
	justify-content: space-around;
}
.renaissance {
	margin: 1em 0 0;
	min-width: 0;
	border: 1px solid #aa885f;
	padding: 0.6em;
	font-size: 0.8em;
	p {
		margin: 0 0 0.5em;
	}
	select {
		display: block;
		margin: 0.4em 0 0.6em;
		max-width: 100%;
	}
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
		max-width: 600px;
		position: absolute;
		padding: 2em;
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
