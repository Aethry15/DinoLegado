<template>
	<button
		type="button"
		class="music-btn"
		:class="{ off: !music.enabled }"
		:aria-pressed="music.enabled"
		:aria-label="$t(music.enabled ? 'topBar.musicOff' : 'topBar.musicOn')"
		:title="$t(music.enabled ? 'topBar.musicOff' : 'topBar.musicOn')"
		@click="music.toggle()"
	>
		<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
			<path d="M9 17.5a2.5 2.5 0 1 1-2-2.45V5l11-2v11.5a2.5 2.5 0 1 1-2-2.45V7.1L9 8.4z" />
			<path v-if="!music.enabled" class="slash" d="M3 3l18 18" />
		</svg>
	</button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { isFightRoute, musicToPlay, resolveZoneTheme } from '../../music/zoneMusicResolve.js';
import { ZoneMusicEngine } from '../../music/zoneMusicEngine.js';
import type { ThemeId } from '../../music/zoneMusicThemes.js';
import { dinozStore } from '../../store/dinozStore.js';
import { musicStore } from '../../store/musicStore.js';

const music = musicStore();
const dinoz = dinozStore();
const route = useRoute();

/** The last known zone: pages without a Dinoz (clan, forum…) keep it playing. */
const theme = ref<ThemeId>();
const wanted = computed(() => {
	const shown = dinoz.currentDinozId === undefined ? undefined : dinoz.getDinoz(dinoz.currentDinozId);
	return resolveZoneTheme(route.name, shown?.placeId);
});
watch(
	wanted,
	next => {
		if (next) theme.value = next;
	},
	{ immediate: true }
);
/** During a fight the zone's loop keeps going, only faster. */
const playing = computed(() => musicToPlay(theme.value, isFightRoute(route.name)));

let context: AudioContext | undefined;
let engine: ZoneMusicEngine | undefined;

function sync(): void {
	if (!engine || !context) return;
	if (!music.enabled || !playing.value) {
		engine.stop();
		void context.suspend();
		return;
	}
	engine.setVolume(music.volume);
	if (document.visibilityState === 'visible') void context.resume();
	engine.play(playing.value.theme, playing.value.fight);
}

/** Browsers only let sound start after a click or a key: the engine is created then. */
function unlock(): void {
	if (engine || !music.enabled || typeof AudioContext === 'undefined') return;
	context = new AudioContext();
	engine = new ZoneMusicEngine(context);
	sync();
}

function onVisibility(): void {
	if (!context) return;
	// A hidden tab throttles timers: the music pauses instead of stuttering.
	if (document.visibilityState === 'hidden') void context.suspend();
	else if (music.enabled) void context.resume();
}

watch([playing, () => music.enabled, () => music.volume], () => {
	if (music.enabled) unlock();
	sync();
});

onMounted(() => {
	window.addEventListener('pointerdown', unlock);
	window.addEventListener('keydown', unlock);
	document.addEventListener('visibilitychange', onVisibility);
});
onBeforeUnmount(() => {
	window.removeEventListener('pointerdown', unlock);
	window.removeEventListener('keydown', unlock);
	document.removeEventListener('visibilitychange', onVisibility);
	engine?.stop();
	void context?.close();
	engine = undefined;
	context = undefined;
});
</script>

<style lang="scss" scoped>
.music-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	background-color: transparent;
	cursor: pointer;
	padding: 4px 10px;
	border-radius: 4px;
	border: 1px solid rgba(2, 136, 209, 0.5);
	color: rgb(2, 136, 209);
	transition:
		background-color 250ms cubic-bezier(0.4, 0, 0.2, 1),
		border-color 250ms cubic-bezier(0.4, 0, 0.2, 1);
	&:hover {
		background-color: rgba(2, 136, 209, 0.04);
		border-color: rgb(2, 136, 209);
	}
	&:focus-visible {
		outline: 2px solid #ffe7b0;
		outline-offset: -2px;
	}
	&.off {
		color: rgb(108, 113, 136);
		border-color: rgb(59, 65, 81);
	}
	svg {
		width: 16px;
		height: 16px;
		fill: currentcolor;
	}
	.slash {
		fill: none;
		stroke: currentcolor;
		stroke-width: 2.2;
		stroke-linecap: round;
	}
}
</style>
