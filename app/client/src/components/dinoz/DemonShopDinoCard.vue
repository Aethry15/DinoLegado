<template>
	<article class="demon-card" :class="{ trade: dino.name, compact }">
		<div class="classic-row">
			<div v-if="dino.display" class="portrait">
				<DinozAnimation :display="dino.display" :life="lifeRatio" flip />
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
				<DZButton
					v-if="!compact && $slots.actions && skills.length"
					class="details-toggle"
					size="small"
					:aria-expanded="expanded"
					:aria-controls="detailsId"
					@click="expandedKey = expanded ? null : detailKey"
				>
					{{ $t(expanded ? 'demonShop.hideDetails' : 'demonShop.details') }}
				</DZButton>
				<p v-if="$slots.note" class="note"><slot name="note" /></p>
			</div>
			<div v-if="$slots.actions" class="actions">
				<slot name="actions" />
			</div>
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
function skillGroup(elements: ElementType[]) {
	return elements.includes(ElementType.VOID) ? ElementType.VOID : (elements[0] ?? ElementType.VOID);
}
const skills = computed(() =>
	(props.dino.skillIds ?? [])
		.map(id => skillList[id as Skill])
		.filter(skill => Boolean(skill))
		.sort((first, second) =>
			props.detailKey?.startsWith('recover-')
				? skillGroup(first.element) - skillGroup(second.element) || first.id - second.id
				: Number(first.element.includes(ElementType.VOID)) - Number(second.element.includes(ElementType.VOID))
		)
);
</script>

<style scoped>
.demon-card {
	max-width: 550px;
	margin: 32px auto 0;
	container-type: inline-size;
}
.classic-row {
	display: grid;
	grid-template-columns: 28% minmax(0, 1fr) 108px;
	align-items: center;
	gap: 6px;
	padding: 8px 12px 8px 0;
	box-sizing: border-box;
	min-height: 90px;
	background: url('../../assets/background/shop_dinoz_bg.webp') center / 100% 100% no-repeat;
	color: #fff1bf;
}
.compact {
	margin: 0;
}
.compact .classic-row {
	grid-template-columns: 28% minmax(0, 1fr);
}
.portrait {
	grid-column: 1;
	position: relative;
	align-self: stretch;
}
.portrait img {
	position: absolute;
	bottom: -14px;
	width: 112%;
	height: calc(100% + 42px);
	max-height: 128px;
	left: -6%;
	object-fit: contain;
	object-position: center bottom;
}
.summary {
	grid-column: 2;
	min-width: 0;
	overflow-wrap: anywhere;
}
.summary h3 {
	margin: 0;
	background: #953e29;
	color: #ffed9a;
	border-radius: 10px;
	padding: 2px 9px;
	font-size: 15px;
	line-height: 1.2;
}
.stats {
	display: flex;
	flex-wrap: wrap;
	gap: 2px 8px;
	margin: 2px 0;
	font-size: 13px;
	color: white;
}
.note {
	margin: 3px 0 0;
	font-weight: bold;
	font-size: 13px;
	color: white;
}
.summary :deep(.element) {
	justify-content: flex-start;
}
.summary .details-toggle {
	background: #a44e2d;
	border: 1px solid #ffd7a0;
	color: #fff2cb;
	width: auto;
	height: auto;
	min-height: 22px;
	padding: 2px 7px;
	margin: 2px 0;
}
.actions {
	grid-column: 3;
	display: grid;
	justify-items: center;
	gap: 4px;
	text-align: center;
	overflow-wrap: anywhere;
}
.skills {
	padding: 7px;
	margin-top: 7px;
	background: #b5673f;
	border-radius: 7px;
	color: #692a12;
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

@container (max-width: 465px) {
	.classic-row {
		grid-template-columns: 28% minmax(0, 1fr);
		padding-right: 8px;
	}
	.actions {
		grid-column: 1/-1;
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding-left: 10px;
		flex-wrap: wrap;
	}
	.portrait img {
		bottom: 0;
	}
	.summary .details-toggle {
		min-height: 28px;
	}
}
</style>
