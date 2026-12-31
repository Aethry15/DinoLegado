<template>
	<TitleHeader :title="pageTitle" />
	<section class="pmi-page" :aria-busy="loading" aria-labelledby="pmi-heading">
		<h1 id="pmi-heading" ref="heading" tabindex="-1">{{ pageTitle }}</h1>
		<RouterLink
			v-if="isDetail && mayRead"
			class="return-link"
			data-testid="pmi-return"
			:to="{ name: 'PmiMissionOverview' }"
		>
			{{ t('pmi.back') }}
		</RouterLink>
		<p v-if="!mayRead" class="message" data-testid="pmi-unavailable">{{ t('pmi.notOwned') }}</p>
		<p v-else-if="loading" class="message" role="status">{{ t('pmi.loading') }}</p>
		<p v-else-if="!data" class="message" role="alert" data-testid="pmi-unavailable">{{ t('pmi.unavailable') }}</p>

		<div v-else-if="!isDetail" data-testid="pmi-overview">
			<p class="book-note">
				<span aria-hidden="true">?</span>
				<i18n-t keypath="pmi.intro" scope="global"
					><template #book
						><strong>{{ t('pmi.title') }}</strong></template
					></i18n-t
				>
			</p>
			<p class="sr-only">
				{{
					t('pmi.accountCount', { completed: n(data.overview.counts.completed), total: n(data.overview.counts.total) })
				}}
			</p>
			<p v-if="!data.overview.dinoz.length" class="message">{{ t('pmi.noDinoz') }}</p>
			<table v-else class="book" aria-labelledby="pmi-heading">
				<thead>
					<tr>
						<th scope="col">{{ t('pmi.dinos') }}</th>
						<th scope="col">{{ t('pmi.missions') }}</th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="dinoz in rows" :key="dinoz.id" data-testid="pmi-dinoz-row">
						<th scope="row">
							<RouterLink
								class="portrait"
								data-testid="pmi-dinoz-profile"
								:to="{ name: 'DinozPage', params: { id: dinoz.id } }"
								:aria-label="t('pmi.profileLink', { dinoz: dinoz.name })"
								:title="dinoz.name"
							>
								<PmiDinozThumbnail :display="dinoz.display" :frozen="dinoz.frozen" />
								<span>{{ dinoz.name }}</span>
							</RouterLink>
							<span v-if="dinoz.frozen" class="frozen">{{ t('pmi.frozen') }}</span>
						</th>
						<td>
							<RouterLink
								class="progress-link"
								data-testid="pmi-dinoz-detail"
								:to="{ name: 'PmiMissionDetail', params: { id: dinoz.id } }"
								:title="t('pmi.detailLink', { dinoz: dinoz.name })"
							>
								<span class="sr-only"
									>{{ t('pmi.detailLink', { dinoz: dinoz.name }) }}.
									{{ missionCount(dinoz.counts.completed, dinoz.counts.total) }}</span
								>
								<ul>
									<li v-for="(group, index) in dinoz.groups" :key="index">
										{{ group.completed }}/{{ group.total }} {{ group.label }}
									</li>
									<li>
										{{ t('pmi.total') }}:
										<strong>{{ dinoz.counts.completed }}/{{ dinoz.catalogTotal ?? dinoz.counts.total }}</strong>
									</li>
								</ul>
							</RouterLink>
						</td>
					</tr>
				</tbody>
			</table>
		</div>

		<div v-else-if="selected" data-testid="pmi-detail">
			<div class="dinoz-entry">
				<PmiDinozThumbnail :display="selected.display" :frozen="selected.frozen" />
				<div class="dinoz-info">
					<span v-if="selected.frozen" class="frozen">{{ t('pmi.frozen') }}</span>
					<p class="dinoz-count">{{ missionCount(selected.counts.completed, selected.counts.total) }}</p>
				</div>
				<div class="actions">
					<RouterLink
						class="action-link secondary"
						data-testid="pmi-dinoz-profile"
						:to="{ name: 'DinozPage', params: { id: selected.id } }"
						:aria-label="t('pmi.profileLink', { dinoz: selected.name })"
					>
						{{ t('pmi.view') }}
					</RouterLink>
				</div>
			</div>
			<p v-if="!data.groups.length" class="message">{{ t('pmi.empty') }}</p>
			<section v-for="group in data.groups" :key="group.group" class="mission-group">
				<header>
					<h2>{{ textFor(group.npcNameKey, 'pmi.unknownNpc') }}</h2>
					<p class="dinoz-count">{{ groupMissionCount(group) }}</p>
					<p v-if="placeKey(group.placeId)" class="place">{{ textFor(placeKey(group.placeId), 'pmi.unknownPlace') }}</p>
				</header>
				<ul class="mission-list">
					<li v-for="mission in group.missions" :key="mission.key" class="mission">
						<div class="mission-summary">
							<strong>{{ textFor(mission.nameKey, 'pmi.unknownMission') }}</strong>
							<span class="status" :class="{ completed: mission.status === 'COMPLETED' }">
								{{ t('pmi.status.' + mission.status) }}
							</span>
							<span v-if="mission.status === 'IN_PROGRESS'">{{ t('pmi.step', { step: mission.currentStep }) }}</span>
						</div>
						<PmiMissionRewards
							v-if="mission.status === 'COMPLETED' && mission.rewards"
							:mission-name="textFor(mission.nameKey, 'pmi.unknownMission')"
							:rewards="mission.rewards"
						/>
					</li>
				</ul>
			</section>
		</div>
	</section>
</template>

<script setup lang="ts">
import { Language } from '@dinorpg/core/models/config/language.js';
import type { PmiMissionAccountOverview, PmiMissionGroup } from '@dinorpg/core/models/missions/missionResponse.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import PmiDinozThumbnail from '../components/missions/PmiDinozThumbnail.vue';
import PmiMissionRewards from '../components/missions/PmiMissionRewards.vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import { placeList } from '../constants/place.js';
import { MissionService } from '../services/mission.service.js';
import { userStore } from '../store/userStore.js';

const { t, te, n, locale } = useI18n();
const user = userStore();
const route = useRoute();
const places = new Map(placeList.map(place => [place.placeId, `place.name.${place.name}`]));
const heading = ref<HTMLHeadingElement>();
const mayRead = computed(() => Boolean(user.id && user.hasReward(Reward.PMI)));
const isDetail = computed(() => route.name === 'PmiMissionDetail');
const detailId = computed(() => {
	const value = route.params.id;
	if (!isDetail.value || typeof value !== 'string' || !/^\d+$/.test(value)) return null;
	const id = Number(value);
	return Number.isSafeInteger(id) && id > 0 ? id : null;
});
const context = computed(() => {
	if (!mayRead.value || (isDetail.value && detailId.value === null)) return null;
	return `${user.id}:${detailId.value ?? 'overview'}`;
});

const result = shallowRef<{ context: string; overview: PmiMissionAccountOverview; groups: PmiMissionGroup[] }>();
const failed = ref<string>();
const data = computed(() => (result.value?.context === context.value ? result.value : undefined));
const rows = computed(() => {
	const collator = new Intl.Collator(locale.value, { sensitivity: 'base' });
	return (data.value?.overview.dinoz ?? []).map(dinoz => ({
		...dinoz,
		groups: (dinoz.progress ?? [])
			.map(group => ({ ...group, label: textFor(group.npcNameKey, 'pmi.unknownNpc') }))
			.sort((a, b) => collator.compare(a.label, b.label))
	}));
});
const loading = computed(() => context.value !== null && !data.value && failed.value !== context.value);
const selected = computed(() => data.value?.overview.dinoz.find(dinoz => dinoz.id === detailId.value));
const pageTitle = computed(() =>
	selected.value ? t('pmi.detailTitle', { dinoz: selected.value.name }) : t('pmi.navigation')
);

watch(
	context,
	async (key, _previous, onCleanup) => {
		result.value = undefined;
		failed.value = undefined;
		if (!key) return;
		const id = detailId.value;
		const request = new AbortController();
		onCleanup(() => request.abort());
		const current = () => !request.signal.aborted && key === context.value;
		try {
			const overview = await MissionService.getPmiAccountOverview(request.signal);
			if (!current()) return;
			if (id !== null && !overview.dinoz.some(dinoz => dinoz.id === id)) {
				failed.value = key;
				return;
			}
			const groups = id === null ? [] : await MissionService.getPmiOverview(id, request.signal);
			if (current()) result.value = { context: key, overview, groups };
		} catch {
			if (current()) failed.value = key;
		}
	},
	{ immediate: true }
);

watch(
	() => route.fullPath,
	async () => {
		await nextTick();
		heading.value?.focus({ preventScroll: true });
	}
);

function placeKey(id: number) {
	return places.get(id) ?? '';
}

function textFor(key: string, fallback: string) {
	return te(key) || te(key, Language.ES) ? t(key) : t(fallback);
}

function missionCount(completed: number, total: number) {
	return t('pmi.dinozCount', { completed: n(completed), total: n(total) });
}

function groupMissionCount(group: PmiMissionGroup) {
	return missionCount(group.missions.filter(mission => mission.status === 'COMPLETED').length, group.missions.length);
}
</script>

<style scoped>
.pmi-page {
	box-sizing: border-box;
	width: 95%;
	max-width: 39rem;
	align-self: center;
	margin-block: 0.4rem 1rem;
	overflow-wrap: anywhere;
	color: #512d19;
}

.pmi-page h1 {
	margin: 0 0 12px;
	padding: 0 8px 18px;
	background: url('../assets/design/title/title_h1.webp') left bottom no-repeat;
	color: #71b703;
	font:
		bold small-caps 25px/1.15 'Berlin Sans FB Demi',
		'Trebuchet MS',
		sans-serif;
	text-shadow:
		1px 1px #fff4be,
		-1px -1px #fff4be,
		0 0 3px #b25d21;
}
.sr-only {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}
.book-note {
	margin: 0 0 12px;
	padding: 7px 9px 7px 23px;
	background: #b9693c;
	color: #fff2d3;
	font-size: 14px;
	line-height: 1.45;
}
.book-note > span:first-child {
	float: left;
	margin-left: -15px;
	color: #ffd442;
	font-weight: bold;
	text-shadow: 1px 1px #823710;
}
.book {
	width: 100%;
	table-layout: fixed;
	border-spacing: 1px;
	font:
		14px/1.45 'Trebuchet MS',
		Arial,
		sans-serif;
	color: #710;
}
.book thead th {
	background: #76a60b url('../assets/background/table_header.webp') left bottom;
	border: 1px solid #356847;
	color: #fffdba;
	text-shadow: 1px 1px #356847;
	letter-spacing: 1pt;
	text-transform: uppercase;
	height: 41px;
	padding: 0 5px 8px;
	vertical-align: bottom;
	text-align: left;
}
.book thead th:first-child {
	width: clamp(78px, 20%, 110px);
}
.book tbody th,
.book td {
	background: #e4b679 url('../assets/background/table_cell.webp') -10px 0;
	border: 1px solid #c88f44;
	padding: 6px;
	vertical-align: middle;
}
.book tbody th {
	text-align: center;
	font-size: 12px;
}
.book .portrait {
	display: grid;
	justify-items: center;
	color: inherit;
	text-decoration: none;
}
.portrait:hover span {
	text-decoration: underline;
}
.book .progress-link {
	display: block;
	background: #fbdaa5;
	border-radius: 10px;
	padding: 6px 9px;
	color: inherit;
	text-decoration: none;
}
.book .progress-link:hover {
	background: #ffe5ba;
}
.book a:focus-visible {
	outline: 2px solid #743a1c;
}
.book ul {
	list-style: none;
	margin: 0;
	padding: 0 0 0 18px;
}
.book li::before {
	content: '';
	display: inline-block;
	box-sizing: border-box;
	width: 8px;
	height: 8px;
	margin: 0 9px 1px -17px;
	border: 1px solid #8a4117;
	background: #ffca2a;
	box-shadow:
		inset 1px 1px #fff19e,
		inset -1px -1px #cc760e;
}
.book strong {
	color: #b20b00;
}
@media (max-width: 480px) {
	.book {
		font-size: 13px;
	}
	.book td,
	.book tbody th {
		padding: 3px;
	}
	.book .progress-link {
		padding: 5px;
	}
}
.message {
	margin-block: 0.7rem;
	padding: 0.6rem;
	background: #fff0c6;
	border: 1px solid #b78145;
}
.mission-list {
	margin: 0;
	padding: 0;
	list-style: none;
}
.dinoz-entry {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr) auto;
	align-items: center;
	gap: 0.45rem 0.6rem;
	padding: 0.5rem 0.65rem;
	border: 1px solid #b78145;
	background: #fff0c6;
}
.dinoz-entry + .dinoz-entry {
	border-top: 0;
}
.dinoz-info h2 {
	margin: 0 0 0.2rem;
	font-size: 1.05rem;
}
.dinoz-count {
	margin: 0.25rem 0 0;
}
.frozen {
	display: inline-block;
	padding: 0.1rem 0.3rem;
	background: #daedf1;
	color: #254859;
}
.actions,
.mission-summary {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 0.4rem;
}
.action-link,
.return-link {
	box-sizing: border-box;
	display: inline-grid;
	place-items: center;
	min-height: 44px;
	padding: 0.3rem 0.55rem;
	border: 1px solid #784328;
	background: #8d4327;
	color: #fff5d2;
	font-weight: bold;
	text-decoration: none;
}
.action-link:hover,
.return-link:hover {
	background: #69341f;
}
.action-link:focus-visible,
.return-link:focus-visible,
.pmi-page h1:focus-visible {
	outline: 2px solid #512d19;
	outline-offset: 2px;
}
.secondary {
	background: #fff0c6;
	color: #683522;
}
.secondary:hover {
	background: #f5d699;
}
.return-link {
	margin-block: 0.5rem;
}
.mission-group {
	margin-block-start: 0.75rem;
	border: 1px solid #a16a38;
	background: #fff0c6;
}
.mission-group header {
	padding: 0.4rem 0.65rem;
	border-bottom: 1px solid #a16a38;
	background: #dce9a7;
	color: #344316;
}
.mission-group h2 {
	margin: 0;
	font-size: 1.05rem;
}
.place {
	margin: 0.15rem 0 0;
}
.mission {
	padding: 0.45rem 0.65rem;
}
.mission + .mission {
	border-top: 1px solid #c89860;
}
.status {
	font-size: 0.87rem;
	padding: 0.1rem 0.3rem;
	background: #f5d699;
}
.completed {
	background: #dce9a7;
	color: #344316;
}
@media (max-width: 500px) {
	.dinoz-entry {
		grid-template-columns: auto minmax(0, 1fr);
	}
	.dinoz-entry .actions {
		grid-column: 2;
	}
}
</style>
