<script setup lang="ts">
import { skillList, type Skill } from '@dinorpg/core/models/skills/skillList.js';
import { computed, ref } from 'vue';

import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { SkillTreeType } from '@dinorpg/core/models/enums/SkillTreeType.js';

import TitleHeader from '../components/utils/TitleHeader.vue';
import SkillTree from '../components/dinoz/SkillTree.vue';
import { userStore } from '../store/userStore';

const uStore = userStore();
const showEther = ref(false);
const hasEther = computed(() => uStore.discoveredSkills.some(id => skillList[id as Skill]?.tree === SkillTreeType.ETHER));

const elements = [ElementType.FIRE, ElementType.WOOD, ElementType.WATER, ElementType.LIGHTNING, ElementType.AIR];

const hasDiscoveredSkills = computed(() => uStore.discoveredSkills.length > 0);
</script>

<template>
	<main class="skill-trees-page">
		<TitleHeader :title="$t('pageTitle.skillTrees')" :header="$t('skillTrees.title')" />
		<p class="intro">
			{{ $t('skillTrees.description') }}
		</p>
		<p v-if="!hasDiscoveredSkills" class="empty">
			{{ $t('skillTrees.empty') }}
		</p>
		<label v-if="hasEther" class="intro">
			<input v-model="showEther" type="checkbox" />
			{{ $t('status.name.53') }}
		</label>
		<section class="trees">
			<SkillTree v-for="element in elements" :key="element" :type="element" :tree-type="hasEther && showEther ? SkillTreeType.ETHER : SkillTreeType.VANILLA" />
		</section>
	</main>
</template>

<style scoped lang="scss">
.skill-trees-page {
	display: grid;
	gap: 12px;
}

.intro,
.empty {
	margin: 0 8px;
	text-align: center;
	font-size: 9pt;
}

.empty {
	font-weight: bold;
	color: #793f1f;
}

.trees {
	display: grid;
	gap: 8px;
}
</style>
