<!--
	Every fight of a battle, the latest first and by the hour it was fought (the game's time, UTC): only the last
	hour is open. The board brings its latest fights at every refresh; they join the list, which is asked for once.
-->
<template>
	<p v-if="fights.length === 0" class="none">{{ $t('clanBattle.noFights') }}</p>
	<div v-else class="history">
		<input
			v-if="fights.length > SEARCH_FROM"
			v-model.trim="search"
			class="search"
			type="search"
			:placeholder="$t('clanBattle.searchDinoz')"
			:aria-label="$t('clanBattle.searchDinoz')"
		/>
		<p v-if="hours.length === 0" class="none">{{ $t('clanBattle.noFightFound') }}</p>
		<section v-for="(hour, index) in hours" :key="hour.key">
			<button type="button" class="hour" :aria-expanded="isOpen(hour.key, index)" @click="toggle(hour.key, index)">
				<i :class="{ open: isOpen(hour.key, index) }" />
				<time :datetime="hour.key">{{ hour.title }}</time>
				<b>{{ hour.fights.length }}</b>
			</button>
			<ul v-if="isOpen(hour.key, index)">
				<li v-for="fight in hour.fights" :key="fight.id">
					<time :datetime="fight.at">{{ timeFormat.format(new Date(fight.at)) }}</time>
					<span class="duel">
						<b :class="[fight.attackerSide, { lost: !fight.attackerWon }]">{{ fight.attacker }}</b>
						{{ $t('clanBattle.attacked') }}
						<b :class="[fight.attackerSide === 'left' ? 'right' : 'left', { lost: fight.attackerWon }]">
							{{ fight.defender }}
						</b>
					</span>
					<small>
						{{ $t(fight.attackerWon ? 'clanBattle.attackerWon' : 'clanBattle.defenderHeld') }} ·
						{{ $t('clanBattle.fighters', { count: fight.fighters }) }}
					</small>
					<button type="button" class="watch" @click="emit('watch', fight.archiveId)">
						{{ $t('clanBattle.watch') }}
					</button>
				</li>
			</ul>
		</section>
	</div>
</template>

<script setup lang="ts">
import type { ClanBattleFightSummary } from '@dinorpg/core/models/clan/clanBattle.js';
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { ClanBattleService } from '../../services/clanBattle.service.js';

/** With fewer fights than this, they are found at a glance. */
const SEARCH_FROM = 20;

const props = defineProps<{ battleId: number; latest: ClanBattleFightSummary[] }>();
const emit = defineEmits<{ watch: [archiveId: string] }>();

const { locale } = useI18n();
const older = shallowRef<ClanBattleFightSummary[]>([]);
const search = ref('');
/** The hours opened or closed by hand; the others follow the rule of the list. */
const toggled = ref<Record<string, boolean>>({});
let complete = false;

const fights = computed(() => {
	const byId = new Map([...older.value, ...props.latest].map(fight => [fight.id, fight]));
	return [...byId.values()].sort((a, b) => b.id - a.id);
});

const timeFormat = computed(
	() => new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' })
);
const dayFormat = computed(
	() => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', timeZone: 'UTC' })
);
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const hours = computed(() => {
	const wanted = plain(search.value);
	const groups = new Map<string, ClanBattleFightSummary[]>();
	for (const fight of fights.value) {
		if (wanted && !plain(fight.attacker).includes(wanted) && !plain(fight.defender).includes(wanted)) continue;
		const key = `${fight.at.slice(0, 13)}:00:00.000Z`;
		const group = groups.get(key);
		if (group) group.push(fight);
		else groups.set(key, [fight]);
	}
	return [...groups].map(([key, list]) => {
		const date = new Date(key);
		return { key, title: `${dayFormat.value.format(date)} · ${timeFormat.value.format(date)}`, fights: list };
	});
});

const isOpen = (key: string, index: number) => toggled.value[key] ?? (index === 0 || search.value !== '');
const toggle = (key: string, index: number) => (toggled.value[key] = !isOpen(key, index));

async function load() {
	try {
		older.value = (await ClanBattleService.getFights(props.battleId)).fights;
		complete = true;
	} catch {
		// The latest fights stay on screen; the rest is asked for again with the next fight.
		complete = false;
	}
}

onMounted(load);
// What was found by a search opens again on the next one.
watch(search, () => (toggled.value = {}));
watch(
	() => props.latest,
	(latest, before) => {
		if (latest[0]?.id === before[0]?.id) return;
		// Kept, as the board drops them later. All of them new: some in between may be missing.
		const known = new Set([...older.value, ...before].map(fight => fight.id));
		older.value = fights.value;
		if (!complete || !latest.some(fight => known.has(fight.id))) void load();
	}
);
</script>

<style lang="scss" scoped>
.none {
	margin: 4px 0;
	font-size: 0.85em;
	font-style: italic;
	text-align: center;
}
.history {
	display: flex;
	flex-direction: column;
	gap: 4px;
	margin-top: 6px;
}
.search {
	width: min(100%, 220px);
	padding: 3px 8px;
	border: 1px solid #c97d49;
	border-radius: 4px;
	background: #fff1d6;
	color: #5a2d10;
	font: inherit;
	// Smaller, a phone zooms the whole page in when it is pressed.
	font-size: 16px;
	box-sizing: border-box;
}
.hour {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	padding: 3px 8px;
	border: 0;
	border-radius: 4px;
	background: #eec48c;
	color: #7b3a1c;
	font: inherit;
	font-size: 0.9em;
	font-weight: bold;
	cursor: pointer;
	i {
		border: 4px solid transparent;
		border-left: 6px solid #a5512d;
		transform-origin: 2px 50%;
		&.open {
			transform: rotate(90deg);
		}
	}
	b {
		margin-left: auto;
	}
}
ul {
	margin: 0;
	padding: 0;
	list-style: none;
}
li {
	display: grid;
	grid-template-columns: 40px 1fr auto auto;
	align-items: baseline;
	gap: 0 8px;
	padding: 4px 8px;
	font-size: 0.9em;
	&:nth-child(even) {
		background: rgb(255 241 214 / 70%);
	}
	time {
		color: #8a5a38;
		font-variant-numeric: tabular-nums;
	}
}
.duel {
	overflow-wrap: anywhere;
}
// The colours of the clans, as in the rest of the page; the one that lost goes pale.
.left {
	color: #0f7f7a;
}
.right {
	color: #b3560a;
}
.lost {
	font-weight: normal;
	opacity: 0.75;
}
.watch {
	padding: 0;
	border: 0;
	background: none;
	color: #7b3a1c;
	font: inherit;
	font-weight: bold;
	text-decoration: underline;
	cursor: pointer;
}
@media (max-width: 559.98px) {
	li {
		grid-template-columns: 40px 1fr auto;
		small {
			grid-area: 2 / 2;
		}
		.watch {
			grid-area: 1 / 3;
		}
	}
}
</style>
