<template>
	<div class="pocket-guide">
		<Transition name="pg-hint">
			<button v-if="showHint && !open" type="button" class="pg-hint" @click="openGuide">
				{{ t('pocketGuide.hint') }}
				<small>{{ t('pocketGuide.hintSub') }}</small>
			</button>
		</Transition>

		<button
			v-if="minimized"
			type="button"
			class="pg-mini"
			:aria-label="t('pocketGuide.restore')"
			:title="t('pocketGuide.restore')"
			data-testid="pocket-guide-restore"
			@click="openGuide"
		>
			<img :src="wanwanUrl" alt="" draggable="false" />
			<span class="pg-mini-title">{{ page ? page.title : t('pocketGuide.restore') }}</span>
			<span class="pg-mini-arrow" aria-hidden="true">▴</span>
		</button>

		<button
			v-show="!open && !minimized"
			type="button"
			class="pg-pet"
			:aria-label="t('pocketGuide.open')"
			:title="t('pocketGuide.open')"
			data-testid="pocket-guide-open"
			@click="openGuide"
		>
			<img :src="wanwanUrl" alt="" draggable="false" />
			<span class="pg-badge" aria-hidden="true">?</span>
		</button>

		<Transition name="pg-fade">
			<div v-if="open" class="pg-shade" @click="minimizeGuide" />
		</Transition>

		<Transition name="pg-slide">
			<section
				v-if="started"
				v-show="open"
				ref="panel"
				class="pg-panel"
				:class="{ reading: !!page }"
				role="dialog"
				aria-modal="true"
				tabindex="-1"
				:aria-label="t('pocketGuide.title')"
				@keydown.esc.stop="onEscape"
			>
				<header class="pg-head">
					<img :src="wanwanUrl" alt="" class="pg-head-pet" />
					<div class="pg-head-text">
						<h2>{{ page ? page.title : t('pocketGuide.title') }}</h2>
						<p v-if="!page">{{ t('pocketGuide.subtitle') }}</p>
						<p v-else>{{ page.section }}</p>
					</div>
					<div class="pg-head-buttons">
						<button
							type="button"
							class="pg-round"
							:aria-label="t('pocketGuide.minimize')"
							:title="t('pocketGuide.minimize')"
							data-testid="pocket-guide-minimize"
							@click="minimizeGuide"
						>
							–
						</button>
						<button
							type="button"
							class="pg-round"
							:aria-label="t('pocketGuide.close')"
							:title="t('pocketGuide.close')"
							@click="closeGuide"
						>
							×
						</button>
					</div>
				</header>

				<template v-if="page">
					<div class="pg-pagebar">
						<button type="button" class="pg-link" @click="page = null">‹ {{ t('pocketGuide.back') }}</button>
						<a class="pg-link" :href="pageUrl" target="_blank" rel="noopener noreferrer">
							{{ t('pocketGuide.openTab') }} ↗
						</a>
					</div>
					<div class="pg-reader">
						<p v-if="frameState === 'checking'" class="pg-note">{{ t('pocketGuide.loading') }}</p>
						<div v-else-if="frameState === 'blocked'" class="pg-note pg-blocked">
							<p>{{ t('pocketGuide.blocked') }}</p>
							<a class="pg-cta" :href="pageUrl" target="_blank" rel="noopener noreferrer">
								{{ t('pocketGuide.openTab') }} ↗
							</a>
						</div>
						<iframe
							v-else
							:key="pageUrl"
							:src="pageUrl"
							:title="page.title"
							referrerpolicy="no-referrer"
							sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
						/>
					</div>
				</template>

				<div v-else class="pg-body">
					<label class="pg-search">
						<span class="pg-search-icon" aria-hidden="true">🔍</span>
						<input
							ref="searchInput"
							v-model="query"
							type="search"
							:placeholder="t('pocketGuide.search')"
							:aria-label="t('pocketGuide.searchLabel')"
							autocomplete="off"
							enterkeyhint="search"
							@keydown.enter.prevent="openFirstResult"
						/>
					</label>

					<div class="pg-chips" role="group" :aria-label="t('pocketGuide.searchLabel')">
						<button
							v-for="item in chips"
							:key="item.value"
							type="button"
							class="pg-chip"
							:class="{ active: section === item.value }"
							:aria-pressed="section === item.value"
							@click="section = item.value"
						>
							{{ item.label }}
						</button>
						<button
							v-if="hiddenChips > 0"
							type="button"
							class="pg-chip pg-more"
							:aria-expanded="showAllChips"
							@click="showAllChips = !showAllChips"
						>
							{{ showAllChips ? t('pocketGuide.less') : t('pocketGuide.more', { n: hiddenChips }) }}
						</button>
					</div>

					<p v-if="!live && loaded" class="pg-offline">{{ t('pocketGuide.offline') }}</p>

					<template v-if="searching">
						<h3 class="pg-label">{{ t('pocketGuide.results') }} · {{ results.length }}</h3>
						<p v-if="results.length === 0" class="pg-note">{{ t('pocketGuide.noResults') }}</p>
						<ul v-else class="pg-list">
							<li v-for="entry in results" :key="entry.path">
								<button type="button" class="pg-row" :class="{ sub: entry.sub }" @click="openPage(entry)">
									<span>{{ entry.title }}</span>
									<small>{{ entry.section }}</small>
								</button>
							</li>
						</ul>
					</template>

					<template v-else>
						<template v-if="herePages.length">
							<h3 class="pg-label">{{ t('pocketGuide.here') }}</h3>
							<ul class="pg-list">
								<li v-for="entry in herePages" :key="entry.path">
									<button type="button" class="pg-row pg-here" @click="openPage(entry)">
										<span>{{ entry.title }}</span>
										<small>{{ entry.section }}</small>
									</button>
								</li>
							</ul>
						</template>
						<h3 class="pg-label">{{ t('pocketGuide.popular') }}</h3>
						<ul class="pg-list">
							<li v-for="entry in popular" :key="entry.path">
								<button type="button" class="pg-row" @click="openPage(entry)">
									<span>{{ entry.title }}</span>
									<small>{{ entry.section }}</small>
								</button>
							</li>
						</ul>
					</template>
				</div>

				<footer class="pg-foot">{{ t('pocketGuide.credit') }}</footer>
			</section>
		</Transition>
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import wanwanUrl from '../../assets/guide/pocket_wanwan.png';
import { placeList } from '../../constants/place';
import { dinozStore } from '../../store/dinozStore';
import {
	POCKET_GUIDE_MAIN_SECTIONS,
	POCKET_GUIDE_SNAPSHOT,
	type PocketGuideEntry,
	isPocketGuideReachable,
	loadPocketGuideIndex,
	pocketGuidePagesForPlace,
	pocketGuidePopular,
	pocketGuideSections,
	pocketGuideUrl,
	searchPocketGuide
} from './pocketGuideIndex';

const HINT_KEY = 'dl.pocketGuide.hintSeen';
const HINT_MS = 7000;

const { t } = useI18n();
const dStore = dinozStore();

const open = ref(false);
/** Guía encogida en la esquina: se sigue jugando y se vuelve a la misma página. */
const minimized = ref(false);
/** El panel se crea al primer uso y luego solo se oculta, para no recargar la página que se lee. */
const started = ref(false);
const query = ref('');
const section = ref('');
const entries = ref<PocketGuideEntry[]>(POCKET_GUIDE_SNAPSHOT);
const live = ref(false);
const loaded = ref(false);
const page = ref<PocketGuideEntry | null>(null);
const frameState = ref<'checking' | 'ok' | 'blocked'>('checking');
const showHint = ref(false);
const searchInput = ref<HTMLInputElement | null>(null);
const panel = ref<HTMLElement | null>(null);
let hintTimer: ReturnType<typeof setTimeout> | undefined;
let lastFocus: HTMLElement | null = null;

const showAllChips = ref(false);
const sections = computed(() => pocketGuideSections(entries.value));
const mainSections = computed(() => {
	const main = POCKET_GUIDE_MAIN_SECTIONS.filter(value => sections.value.includes(value));
	return main.length ? main : sections.value;
});
const visibleSections = computed(() => {
	if (showAllChips.value) return sections.value;
	const list = [...mainSections.value];
	if (section.value && !list.includes(section.value)) list.push(section.value);
	return list;
});
const hiddenChips = computed(() => sections.value.length - mainSections.value.length);
const chips = computed(() => [
	{ value: '', label: t('pocketGuide.all') },
	...visibleSections.value.map(value => ({ value, label: value }))
]);
const searching = computed(() => query.value.trim().length > 0 || section.value !== '');
const results = computed(() => searchPocketGuide(entries.value, query.value, section.value || undefined));
const popular = computed(() => pocketGuidePopular(entries.value));
const herePages = computed(() => {
	const dinozId = dStore.getCurrentDinozId;
	const dinoz = dinozId === undefined ? undefined : dStore.getDinoz(dinozId);
	const place = dinoz ? placeList.find(item => item.placeId === dinoz.placeId) : undefined;
	return pocketGuidePagesForPlace(entries.value, place?.name, place?.map);
});
const pageUrl = computed(() => (page.value ? pocketGuideUrl(page.value.path) : ''));

async function ensureIndex() {
	if (loaded.value) return;
	const index = await loadPocketGuideIndex();
	entries.value = index.entries;
	live.value = index.live;
	loaded.value = true;
}

function hideHint() {
	showHint.value = false;
	clearTimeout(hintTimer);
	try {
		localStorage.setItem(HINT_KEY, '1');
	} catch {
		// Navegación privada: no pasa nada.
	}
}

async function openGuide() {
	hideHint();
	lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	started.value = true;
	minimized.value = false;
	open.value = true;
	void ensureIndex();
	await nextTick();
	if (!page.value && window.matchMedia('(min-width: 601px)').matches) {
		searchInput.value?.focus();
	} else {
		panel.value?.focus();
	}
}

/** Cierra sin olvidar dónde estaba: al volver a abrir sigue en la misma página. */
function closeGuide() {
	open.value = false;
	minimized.value = false;
	lastFocus?.focus?.();
}

function minimizeGuide() {
	open.value = false;
	minimized.value = true;
	lastFocus?.focus?.();
}

function onEscape() {
	if (page.value) page.value = null;
	else closeGuide();
}

function openPage(entry: PocketGuideEntry) {
	page.value = entry;
}

function openFirstResult() {
	const first = results.value[0];
	if (first) openPage(first);
}

watch(page, async entry => {
	if (!entry) {
		await nextTick();
		if (open.value) searchInput.value?.focus();
		return;
	}
	frameState.value = 'checking';
	const reachable = await isPocketGuideReachable(entry.path);
	if (page.value === entry) {
		frameState.value = reachable ? 'ok' : 'blocked';
	}
});

function isTyping(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function onKeydown(event: KeyboardEvent) {
	if (event.key === 'Escape' && open.value) {
		onEscape();
		return;
	}
	if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
	if (event.key === 'g' || event.key === 'G') {
		event.preventDefault();
		if (open.value) minimizeGuide();
		else void openGuide();
	}
}

onMounted(() => {
	window.addEventListener('keydown', onKeydown);
	let seen = false;
	try {
		seen = localStorage.getItem(HINT_KEY) === '1';
	} catch {
		seen = true;
	}
	if (!seen) {
		showHint.value = true;
		hintTimer = setTimeout(hideHint, HINT_MS);
	}
});

onBeforeUnmount(() => {
	window.removeEventListener('keydown', onKeydown);
	clearTimeout(hintTimer);
});
</script>

<style lang="scss" scoped>
$brown: #a05a1c;
$brown-dark: #6b3a10;
$paper: #fff6df;
$sand: #fbebc6;
$gold: #f2c46d;
$green: #7fae3a;
$title-font: 'Berlin Sans FB Demi', 'Trebuchet MS', Arial, sans-serif;

.pg-pet {
	position: fixed;
	right: 6px;
	bottom: 4px;
	z-index: 1100;
	width: 92px;
	padding: 0;
	border: 0;
	background: transparent;
	cursor: pointer;
	transition: transform 0.15s ease;
	img {
		display: block;
		width: 100%;
		transform: scaleX(-1);
		filter: drop-shadow(0 3px 0 rgba(90, 50, 16, 0.35));
		user-select: none;
	}
	&:hover,
	&:focus-visible {
		transform: translateY(-4px) rotate(-3deg);
	}
	&:focus-visible {
		outline: 3px solid $gold;
		outline-offset: 2px;
		border-radius: 12px;
	}
}
.pg-badge {
	position: absolute;
	top: 0;
	right: 4px;
	width: 24px;
	height: 24px;
	border-radius: 50%;
	background: #e8862a;
	border: 2px solid #fff3d6;
	color: #fff;
	font: bold 14px/20px $title-font;
	text-align: center;
}
.pg-hint {
	position: fixed;
	right: 96px;
	bottom: 52px;
	z-index: 1100;
	padding: 7px 12px;
	border: 2px solid $brown;
	border-radius: 14px;
	background: #fffaf0;
	color: $brown-dark;
	font: bold 13px $title-font;
	text-align: left;
	cursor: pointer;
	small {
		display: block;
		font:
			11px Arial,
			sans-serif;
		color: #8a5a2b;
	}
	&::after {
		content: '';
		position: absolute;
		right: -10px;
		bottom: 10px;
		border: 8px solid transparent;
		border-left-color: $brown;
		border-right-width: 0;
	}
}
.pg-shade {
	position: fixed;
	inset: 0;
	z-index: 1140;
	background: rgba(59, 36, 18, 0.35);
}
.pg-panel {
	position: fixed;
	top: 12px;
	right: 12px;
	bottom: 12px;
	z-index: 1150;
	width: 380px;
	max-width: calc(100vw - 24px);
	display: flex;
	flex-direction: column;
	overflow: hidden;
	background: $paper;
	border: 3px solid $brown;
	border-radius: 16px;
	box-shadow: 0 10px 30px rgba(40, 20, 5, 0.35);
	color: $brown-dark;
	font-family: Arial, sans-serif;
	outline: none;
	transition: width 0.2s ease;
	&.reading {
		width: 900px;
	}
}
.pg-head {
	position: relative;
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 8px 10px 6px;
	background: $gold;
	border-bottom: 2px solid #d9a35b;
	h2 {
		margin: 0;
		font: 20px/1.15 $title-font;
		color: #7a3e0c;
	}
	p {
		margin: 2px 0 0;
		font-size: 12px;
	}
}
.pg-head-pet {
	width: 54px;
	margin: -12px 0 -8px -4px;
	transform: scaleX(-1);
	flex-shrink: 0;
}
.pg-head-text {
	flex: 1;
	min-width: 0;
	h2 {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
}
.pg-head-buttons {
	display: flex;
	gap: 6px;
	flex-shrink: 0;
	align-self: flex-start;
}
.pg-mini {
	position: fixed;
	right: 10px;
	bottom: 10px;
	z-index: 1100;
	display: flex;
	align-items: center;
	gap: 8px;
	max-width: min(320px, calc(100vw - 20px));
	padding: 4px 14px 4px 4px;
	border: 2px solid $brown;
	border-radius: 24px;
	background: $gold;
	color: #7a3e0c;
	font: 14px $title-font;
	box-shadow: 0 4px 12px rgba(40, 20, 5, 0.3);
	cursor: pointer;
	img {
		width: 40px;
		height: 40px;
		object-fit: cover;
		object-position: 30% 0;
		border-radius: 50%;
		background: $paper;
		border: 2px solid $brown;
		transform: scaleX(-1);
	}
	&:hover,
	&:focus-visible {
		background: #f7d488;
	}
	&:focus-visible {
		outline: 3px solid $brown-dark;
		outline-offset: 2px;
	}
}
.pg-mini-title {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.pg-mini-arrow {
	flex-shrink: 0;
	font-size: 12px;
}
.pg-round {
	width: 30px;
	height: 30px;
	border-radius: 50%;
	border: 2px solid $brown;
	background: $paper;
	color: $brown-dark;
	font:
		bold 18px/24px Arial,
		sans-serif;
	cursor: pointer;
	&:hover {
		background: #fff;
	}
}
.pg-body {
	flex: 1;
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding: 12px;
	overflow-y: auto;
	overscroll-behavior: contain;
}
.pg-search {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 4px 12px;
	background: #fff;
	border: 2px solid #e8862a;
	border-radius: 22px;
	input {
		flex: 1;
		min-width: 0;
		padding: 6px 0;
		border: 0;
		outline: none;
		background: transparent;
		color: $brown-dark;
		font-size: 16px;
	}
	&:focus-within {
		box-shadow: 0 0 0 3px rgba(232, 134, 42, 0.3);
	}
}
.pg-chips {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}
.pg-chip {
	padding: 4px 10px;
	border: 2px solid #e3b56f;
	border-radius: 14px;
	background: $sand;
	color: $brown-dark;
	font:
		bold 12px Arial,
		sans-serif;
	cursor: pointer;
	&.pg-more {
		background: transparent;
		border-style: dashed;
	}
	&.active {
		background: $brown;
		border-color: $brown;
		color: #fff3d6;
	}
}
.pg-label {
	margin: 4px 0 -4px;
	font: 14px $title-font;
	color: $brown;
	letter-spacing: 0.3px;
}
.pg-list {
	list-style: none;
	margin: 0;
	padding: 0;
	display: flex;
	flex-direction: column;
	gap: 5px;
}
.pg-row {
	width: 100%;
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 10px;
	padding: 8px 10px;
	border: 2px solid transparent;
	border-radius: 10px;
	background: $sand;
	color: $brown-dark;
	font:
		bold 13px Arial,
		sans-serif;
	text-align: left;
	cursor: pointer;
	small {
		flex-shrink: 0;
		font-weight: normal;
		font-size: 11px;
		color: #8a5a2b;
	}
	&.sub span::before {
		content: '↳ ';
		color: #c08a4a;
	}
	&:hover,
	&:focus-visible {
		border-color: #e3b56f;
		background: #fff;
	}
	&.pg-here {
		background: #e6f3cf;
		border-color: $green;
		small {
			color: #4f6e1f;
		}
	}
}
.pg-note {
	margin: 0;
	font-size: 13px;
}
.pg-offline {
	margin: 0;
	font-size: 11px;
	color: #8a5a2b;
}
.pg-pagebar {
	display: flex;
	justify-content: space-between;
	gap: 10px;
	padding: 6px 12px;
	background: $sand;
	border-bottom: 1px solid #e3b56f;
}
.pg-link {
	padding: 0;
	border: 0;
	background: none;
	color: $brown;
	font:
		bold 13px Arial,
		sans-serif;
	text-decoration: none;
	cursor: pointer;
	&:hover {
		text-decoration: underline;
	}
}
.pg-reader {
	flex: 1;
	display: flex;
	background: #fff;
	iframe {
		flex: 1;
		width: 100%;
		border: 0;
	}
	.pg-note {
		margin: auto;
		padding: 20px;
		text-align: center;
	}
}
.pg-blocked p {
	margin: 0 0 12px;
}
.pg-cta {
	display: inline-block;
	padding: 8px 14px;
	border-radius: 14px;
	background: $green;
	color: #fff;
	font-weight: bold;
	text-decoration: none;
}
.pg-foot {
	padding: 6px 10px;
	border-top: 1px dashed #d9a35b;
	font-size: 10.5px;
	color: #8a5a2b;
	text-align: center;
}

.pg-fade-enter-active,
.pg-fade-leave-active,
.pg-hint-enter-active,
.pg-hint-leave-active {
	transition: opacity 0.2s ease;
}
.pg-fade-enter-from,
.pg-fade-leave-to,
.pg-hint-enter-from,
.pg-hint-leave-to {
	opacity: 0;
}
.pg-slide-enter-active,
.pg-slide-leave-active {
	transition:
		transform 0.22s ease,
		opacity 0.22s ease;
}
.pg-slide-enter-from,
.pg-slide-leave-to {
	transform: translateX(30px);
	opacity: 0;
}

@media (max-width: 600px) {
	.pg-pet {
		width: 64px;
		right: 2px;
		bottom: 2px;
	}
	.pg-badge {
		width: 20px;
		height: 20px;
		font-size: 12px;
		line-height: 16px;
	}
	.pg-hint {
		right: 66px;
		bottom: 34px;
	}
	.pg-panel,
	.pg-panel.reading {
		inset: 0;
		width: auto;
		max-width: none;
		border-radius: 0;
		border-width: 0;
	}
	.pg-panel.reading .pg-foot {
		display: none;
	}
	.pg-slide-enter-from,
	.pg-slide-leave-to {
		transform: translateY(30px);
	}
}

@media (prefers-reduced-motion: reduce) {
	.pg-pet,
	.pg-panel,
	.pg-slide-enter-active,
	.pg-slide-leave-active {
		transition: none;
	}
}
</style>
