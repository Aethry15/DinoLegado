<template>
	<article class="demon-card" :class="{ trade: dino.name, compact }">
		<div v-if="dino.display" class="portrait">
			<DinozAnimation :display="dino.display" :life="lifeRatio" />
		</div>
		<div class="summary">
			<h3>{{ dino.name || raceName }}</h3>
			<p class="stats">
				<span v-if="dino.name">{{ raceName }}</span>
				<span>{{ $t('demonShop.level', { level: dino.level }) }}</span>
				<span v-if="dino.life !== undefined && dino.maxLife !== undefined">
					{{ $t('demonShop.life', { life: $n(dino.life), max: $n(dino.maxLife) }) }}
				</span>
			</p>
			<Elements v-if="dino.elements" v-bind="dino.elements" />
			<p v-if="$slots.note" class="note"><slot name="note" /></p>
		</div>
		<div v-if="$slots.actions" class="actions">
			<slot name="actions" />
			<DZButton
				v-if="!compact && skills.length"
				size="small"
				:aria-expanded="expanded"
				:aria-controls="detailsId"
				@click="expandedKey = expanded ? null : detailKey"
			>
				{{ $t(expanded ? 'demonShop.hideDetails' : 'demonShop.details') }}
			</DZButton>
		</div>
		<div v-if="!compact && skills.length" v-show="expanded" :id="detailsId" class="skills">
			<DZTable class="skill-table" :aria-label="$t('demonShop.attacks')">
				<tr>
					<th scope="col">{{ $t('dinozPage.details.th.comp') }}</th>
					<th scope="col" class="skill-type">{{ $t('common.type') }}</th>
				</tr>
				<tr v-for="skill in skills" :key="skill.id">
					<td>
						<details>
							<summary class="skill-label">
								<img
									v-for="element in skill.element"
									:key="element"
									:src="getImgURL('elements', 'elem_' + ElementNames[element])"
									alt=""
									width="20"
									height="20"
								/>
								{{ $t('skill.name.' + skill.name) }}
							</summary>
							<p class="skill-description" v-html="formatText($t('skill.description.' + skill.name))" />
						</details>
					</td>
					<td class="skill-type" :title="$t('dinozPage.details.type.name.' + skill.type)">{{ skill.type }}</td>
				</tr>
			</DZTable>
		</div>
	</article>
</template>

<script setup lang="ts">
import { raceList } from '@dinorpg/core/models/dinoz/raceList.js';
import { ElementNames, ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { skillList, type Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { DemonShopDino, DemonShopTrade } from '@dinorpg/core/models/shop/demonShop.js';
import { computed, defineAsyncComponent, useId } from 'vue';
import { useI18n } from 'vue-i18n';

import { formatText } from '../../utils/formatText.js';
import { getImgURL } from '../../utils/getImgURL.js';
import DZButton from '../utils/DZButton.vue';
import DZTable from '../utils/DZTable.vue';
import Elements from './Elements.vue';

const props = defineProps<{
	dino: DemonShopDino & Partial<Pick<DemonShopTrade, 'name' | 'life' | 'maxLife'>>;
	compact?: boolean;
	detailKey?: string;
}>();

const expandedKey = defineModel<string | null>('expandedKey');
const detailsId = useId();
const expanded = computed(() => !!props.detailKey && expandedKey.value === props.detailKey);
const DinozAnimation = defineAsyncComponent(() => import('./DinozAnimation.vue'));
const { t } = useI18n();
const raceName = computed(() => {
	const race = raceList[props.dino.raceId];
	return race ? t('race.name.' + race.name) : '';
});
const lifeRatio = computed(() =>
	props.dino.maxLife ? (props.dino.life ?? props.dino.maxLife) / props.dino.maxLife : 1
);
const skills = computed(() =>
	(props.dino.skillIds ?? [])
		.map(id => skillList[id as Skill])
		.filter(skill => Boolean(skill))
		.sort(
			(first, second) =>
				Number(first.element.includes(ElementType.VOID)) - Number(second.element.includes(ElementType.VOID))
		)
);
</script>

<style scoped>
.demon-card {
	display: grid;
	grid-template-columns: 6.5rem minmax(0, 1fr) auto;
	align-items: center;
	gap: 0.55rem 0.8rem;
	padding: 0.55rem;
	border: 1px solid #9a572c;
	color: #632d16;
	background: #edc387;
}
.demon-card.trade {
	border: 1px solid #945122;
	box-shadow:
		inset 0 0 0 2px #f9dda1,
		0 2px 0 #9a572c3d;
	background: linear-gradient(110deg, #ebbc78, #f8d79c 58%, #edc187);
}
.demon-card.compact {
	grid-template-columns: 5rem minmax(0, 1fr);
}
.portrait {
	grid-column: 1;
	display: grid;
	place-items: center;
	aspect-ratio: 190 / 165;
}
.trade .portrait {
	border: 1px solid #9e5d33;
	background: radial-gradient(ellipse at 50% 65%, #fbd78d, #d59559);
	box-shadow: inset 0 0 0 2px #f2bc75;
}
.portrait img {
	display: block;
	width: 100%;
	height: auto;
}
.summary {
	grid-column: 2;
	min-width: 0;
	overflow-wrap: anywhere;
}
.summary h3 {
	margin: 0 0 0.23rem;
	font-size: 1.08rem;
	line-height: 1.2;
}
.stats {
	display: flex;
	flex-wrap: wrap;
	gap: 0.12rem 0.62rem;
	margin: 0 0 0.28rem;
	font-size: 0.85rem;
}
.note {
	margin: 0.28rem 0 0;
	font-size: 0.85rem;
	font-weight: bold;
}
.summary :deep(.element) {
	flex-wrap: wrap;
	justify-content: flex-start;
}
.actions {
	grid-column: 3;
	display: grid;
	justify-items: center;
	gap: 0.35rem;
	text-align: center;
}
.skills {
	grid-column: 1 / -1;
	border-top: 1px solid #9a572c65;
	padding-top: 0.25rem;
	overflow-wrap: anywhere;
}
.skill-table {
	width: 100%;
	margin: 0.25rem 0 0;
	border: 1px solid #bc683c;
	border-collapse: collapse;
}
.skill-type {
	width: 3rem;
	text-align: center;
	white-space: nowrap;
}
td.skill-type {
	color: #8d4628;
	font-weight: bold;
}
.skill-label {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.25rem;
	padding: 0 0.4rem;
	list-style: none;
	cursor: pointer;
}
.skill-label::-webkit-details-marker {
	display: none;
}
.skill-description {
	margin: 0.3rem 0.55rem;
}
@media (max-width: 540px) {
	.demon-card {
		grid-template-columns: 4.75rem minmax(0, 1fr);
	}
	.actions {
		grid-column: 1 / -1;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		justify-items: start;
		text-align: start;
	}
}
</style>
