<template>
	<TitleHeader :title="$t('sneak.title')" :header="sneakKey ? $t(`sneak.names.${sneakKey}`) : $t('sneak.title')" />

	<div class="sneak-page">
		<Loading v-if="phase === 'loading'" :text="$t('sneak.loading')" />

		<section v-else-if="phase === 'unavailable'" class="sneak-card">
			<p>{{ $t('sneak.unavailable') }}</p>
			<button class="button" @click="backToDinoz">{{ $t('sneak.back') }}</button>
		</section>

		<section v-else-if="phase === 'intro'" class="sneak-card">
			<p>{{ $t('sneak.intro') }}</p>
			<p class="sneak-help">{{ $t('sneak.help') }}</p>
			<button class="button" :disabled="busy" @click="start">{{ $t('sneak.start') }}</button>
		</section>

		<template v-else>
			<p v-if="notice" class="sneak-notice">{{ notice }}</p>
			<div
				ref="stage"
				class="sneak-stage"
				:style="{ width: `${VIEW_W * SCALE}px`, height: `${VIEW_H * SCALE}px` }"
				tabindex="0"
				@mousedown="onPointer"
				@keydown="onKeyDown"
				@keyup="onKeyUp"
			>
				<div class="sneak-view" :style="{ width: `${VIEW_W}px`, height: `${VIEW_H}px`, transform: `scale(${SCALE})` }">
					<canvas ref="canvas" :width="VIEW_W" :height="VIEW_H" />
					<div v-if="dinozDisplay" class="sneak-dino" :style="dinoStyle">
						<DinozMini :display="dinozDisplay" :width="DINO_SIZE" :height="DINO_SIZE" :flip="facingLeft" />
					</div>
					<canvas ref="roofCanvas" class="sneak-roof" :width="VIEW_W" :height="VIEW_H" />
				</div>
			</div>
			<p class="sneak-help">{{ $t('sneak.help') }}</p>

			<section v-if="phase === 'sending'" class="sneak-card">
				<p>{{ $t('sneak.sending') }}</p>
			</section>
			<section v-else-if="phase === 'success'" class="sneak-card">
				<p>{{ $t(`sneak.messages.${sneakKey}.success`) }}</p>
				<button class="button" @click="backToDinoz">{{ $t('sneak.back') }}</button>
			</section>
			<section v-else-if="phase === 'error'" class="sneak-card">
				<p>{{ $t('sneak.error') }}</p>
				<button class="button" @click="reload">{{ $t('sneak.retry') }}</button>
			</section>
		</template>
	</div>
</template>

<script setup lang="ts">
import {
	buildSneakMap,
	SNEAK_HIDDEN_TILES,
	SNEAK_TILE_SIZE,
	SNEAK_VIEW_DISTANCE,
	SNEAK_VIEW_SLOPE,
	SneakRun,
	type SneakCheckpoint,
	type SneakMap,
	ticksToEnter,
	tileIndex
} from '@dinorpg/core/models/sneak/sneakLevel.js';
import { sneakList } from '@dinorpg/core/models/sneak/sneakList.js';
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';

import DinozMini from '../components/dinoz/DinozMini.vue';
import Loading from '../components/utils/Loading.vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import { DinozService } from '../services/dinoz.service';
import { SneakService } from '../services/sneak.service';
import { sessionStore } from '../store/sessionStore';
import { localStore as useLocalStore } from '../store/localStore';
import { loadAnimations } from '../utils/animations';
import { errorHandler } from '../utils/errorHandler';

type Phase = 'loading' | 'unavailable' | 'intro' | 'playing' | 'sending' | 'success' | 'error';

const T = SNEAK_TILE_SIZE;
const VIEW_W = 15 * T;
const VIEW_H = 10 * T;
const SCALE = 1;
const DINO_SIZE = 56;
/** How far the rounded end of a guard's cone of vision bulges past its straight sides. */
const CONE_BULGE = T * 0.6;
const TICK_MS = 1000 / 30;
/** Columns of the original tilesets. */
const TILESET_COLUMNS = 8;

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const lStore = useLocalStore();
const dinozId = computed(() => Number(route.params.id));
const instance = getCurrentInstance();
const reportError = (error: unknown) => {
	const toast = instance?.proxy?.$toast;
	if (toast) errorHandler.handle(error, toast);
	else console.error(error);
};

const phase = ref<Phase>('loading');
const busy = ref(false);
const notice = ref('');
const sneakKey = ref<string>('');
const dinozDisplay = ref('');
const stage = ref<HTMLDivElement>();
const canvas = ref<HTMLCanvasElement>();
/** The roof layer has its own canvas above the Dino: under a roof the Dino is hidden, as in the original. */
const roofCanvas = ref<HTMLCanvasElement>();

const map = shallowRef<SneakMap>();
const run = shallowRef<SneakRun>();
/** Drawing position of the Dino, in tiles (it slides from one tile to the next). */
const dino = ref({ x: 0, y: 0 });
const camera = ref({ x: 0, y: 0 });
const facingLeft = ref(false);

let ground: HTMLCanvasElement | undefined;
let roof: HTMLCanvasElement | undefined;
let guardImage: HTMLImageElement | undefined;
/** Side each guard last looked at, by guard index (kept while it walks up or down). */
const guardLooksRight: boolean[] = [];
let frame = 0;
let lastTime = 0;
let pending = 0;
let from = { x: 0, y: 0, tick: 0 };
const held = new Set<string>();
let target: { x: number; y: number } | undefined;

const dinoStyle = computed(() => ({
	left: `${(dino.value.x + 0.5) * T - camera.value.x - DINO_SIZE / 2}px`,
	top: `${(dino.value.y + 1) * T - camera.value.y - DINO_SIZE}px`,
	width: `${DINO_SIZE}px`,
	height: `${DINO_SIZE}px`
}));

const KEYS: Record<string, [number, number]> = {
	ArrowRight: [1, 0],
	ArrowLeft: [-1, 0],
	ArrowDown: [0, 1],
	ArrowUp: [0, -1]
};

onMounted(async () => {
	try {
		const [fiche, current] = await Promise.all([
			DinozService.getDinozFiche(dinozId.value),
			SneakService.get(dinozId.value)
		]);
		dinozDisplay.value = fiche.display;
		if (current.run) {
			if (route.query.afterFight) notice.value = t(`sneak.messages.${current.run.sneak}.fightWon`);
			await play(current.run.sneak, current.run.checkpoint);
			return;
		}
		const key = typeof route.query.sneak === 'string' ? route.query.sneak : '';
		if (!sneakList[key]) {
			phase.value = 'unavailable';
			return;
		}
		sneakKey.value = key;
		phase.value = 'intro';
	} catch (error) {
		reportError(error);
		phase.value = 'unavailable';
	}
});

/** Saves the position in the level and keeps playing from it (the server's copy is now the same). */
async function savePosition(keepalive = false) {
	const r = run.value;
	if (phase.value !== 'playing' || !r || r.moves.length === 0) return;
	const moves = [...r.moves];
	const tick = r.tick;
	if (keepalive) {
		void SneakService.save(dinozId.value, tick, moves, true);
		return;
	}
	try {
		const saved = await SneakService.save(dinozId.value, tick, moves);
		if (saved?.saved && phase.value === 'playing' && run.value === r && r.tick === tick) resume(saved.checkpoint);
	} catch {
		// Not saved: the next visit starts again from the last saved point.
	}
}

let paused = false;
/** Another window or tab: the level stops (guards included) and the position is saved. */
function onVisibility() {
	if (document.visibilityState === 'hidden') {
		if (phase.value !== 'playing' || paused) return;
		paused = true;
		cancelAnimationFrame(frame);
		void savePosition();
	} else if (paused) {
		paused = false;
		held.clear();
		if (phase.value !== 'playing') return;
		lastTime = performance.now();
		frame = requestAnimationFrame(loop);
	}
}
const onPageHide = () => void savePosition(true);
document.addEventListener('visibilitychange', onVisibility);
window.addEventListener('pagehide', onPageHide);

// Another Dinoz or another page: keep the position before leaving.
onBeforeRouteLeave(async () => {
	cancelAnimationFrame(frame);
	await savePosition();
});

onBeforeUnmount(() => {
	cancelAnimationFrame(frame);
	document.removeEventListener('visibilitychange', onVisibility);
	window.removeEventListener('pagehide', onPageHide);
});

async function start() {
	if (busy.value) return;
	busy.value = true;
	try {
		const r = await SneakService.start(dinozId.value, sneakKey.value);
		await play(r.sneak, r.checkpoint);
	} catch (error) {
		reportError(error);
	} finally {
		busy.value = false;
	}
}

function loadImage(src: string) {
	return new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = reject;
		img.src = src;
	});
}

async function loadGuard(type: string) {
	guardLooksRight.length = 0;
	try {
		const { smonster } = await loadAnimations();
		const sprite = new smonster({ type, autoUpdate: false }) as unknown as {
			toRawImage(cb: (src: string) => void): void;
			destroy(o: { children: boolean }): void;
		};
		const src = await new Promise<string>(resolve => sprite.toRawImage(resolve));
		sprite.destroy({ children: true });
		guardImage = await loadImage(src);
	} catch {
		guardImage = undefined;
	}
}

/** Draws every layer of the level once; the roof goes on its own canvas, above the Dino and guards. */
function prerender(m: SneakMap, tiles: HTMLImageElement) {
	const make = () => {
		const c = document.createElement('canvas');
		c.width = m.width * T;
		c.height = m.height * T;
		return c;
	};
	ground = make();
	roof = make();
	const shuffles = new Map(m.data.shuffles.map(s => [s.id, s.values]));
	const hidden = new Set(SNEAK_HIDDEN_TILES[m.data.tileset] ?? []);
	const draw = (ctx: CanvasRenderingContext2D, layer: Int16Array, i: number) => {
		let id = layer[i];
		if (id < 0 || hidden.has(id)) return;
		const variants = shuffles.get(id);
		if (variants) id = variants[((i * 2654435761) % variants.length) >>> 0] ?? id;
		const x = i % m.width,
			y = Math.floor(i / m.width);
		ctx.drawImage(tiles, (id % TILESET_COLUMNS) * T, Math.floor(id / TILESET_COLUMNS) * T, T, T, x * T, y * T, T, T);
	};
	const g = ground.getContext('2d')!;
	const r = roof.getContext('2d')!;
	for (let i = 0; i < m.width * m.height; i++) {
		draw(g, m.layers.background, i);
		draw(g, m.layers.floor, i);
		// Crates (and the pushable lantern posts) move: they are drawn every frame.
		if (!m.crates.includes(i)) {
			draw(g, m.layers.map, i);
			draw(g, m.layers.interaction, i);
		}
		draw(r, m.layers.roof, i);
	}
}

const crateTile = new Map<number, number>();

async function play(key: string, checkpoint: SneakCheckpoint) {
	sneakKey.value = key;
	const sneak = sneakList[key];
	const m = buildSneakMap(sneak.level);
	map.value = m;
	for (const i of m.crates) {
		crateTile.set(i, m.layers.interaction[i] >= 0 ? m.layers.interaction[i] : m.layers.map[i]);
	}
	const [tiles] = await Promise.all([loadImage(`/img/sneak/${sneak.level.tileset}`), loadGuard(sneak.guard)]);
	prerender(m, tiles);
	tileset = tiles;
	resume(checkpoint);
	phase.value = 'playing';
	await nextTick();
	stage.value?.focus();
	lastTime = performance.now();
	frame = requestAnimationFrame(loop);
}

let tileset: HTMLImageElement | undefined;
/** Original crate id of each crate, following it when pushed. */
let crateIds = new Map<number, number>();

function resume(checkpoint: SneakCheckpoint) {
	const m = map.value!;
	run.value = new SneakRun(m, checkpoint);
	// Crates keep their original look: match them in order of the original positions.
	crateIds = new Map(checkpoint.crates.map((pos, n) => [pos, crateTile.get(m.crates[n]) ?? crateTile.get(pos) ?? 0]));
	dino.value = { x: checkpoint.x, y: checkpoint.y };
	from = { x: checkpoint.x, y: checkpoint.y, tick: checkpoint.tick };
	target = undefined;
	held.clear();
	updateCamera();
}

function nextStep(): [number, number] | undefined {
	for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) if (held.has(k)) return KEYS[k];
	const r = run.value!;
	if (!target) return undefined;
	const dx = target.x - r.state.x,
		dy = target.y - r.state.y;
	if (!dx && !dy) {
		target = undefined;
		return undefined;
	}
	const tries: Array<[number, number]> =
		Math.abs(dx) >= Math.abs(dy)
			? [
					[Math.sign(dx), 0],
					[0, Math.sign(dy)]
				]
			: [
					[0, Math.sign(dy)],
					[Math.sign(dx), 0]
				];
	const m = map.value!;
	for (const [sx, sy] of tries) {
		if (!sx && !sy) continue;
		const i = tileIndex(m, r.state.x + sx, r.state.y + sy);
		if (m.cells[i] !== 'wall' && m.cells[i] !== 'water') return [sx, sy];
	}
	target = undefined;
	return undefined;
}

function step() {
	const r = run.value!;
	if (r.canMove()) {
		const dir = nextStep();
		if (dir) {
			const before = { x: r.state.x, y: r.state.y, crates: new Set(r.state.crates) };
			if (r.move(dir[0], dir[1])) {
				from = { x: before.x, y: before.y, tick: r.tick };
				if (dir[0]) facingLeft.value = dir[0] < 0;
				// Follow the pushed crate's look.
				for (const pos of before.crates) {
					if (!r.state.crates.has(pos)) {
						const id = crateIds.get(pos) ?? 0;
						crateIds.delete(pos);
						for (const p of r.state.crates) if (!before.crates.has(p)) crateIds.set(p, id);
					}
				}
			} else if (target) target = undefined;
		}
	}
	return r.advance();
}

function loop(now: number) {
	if (phase.value !== 'playing' || paused) return;
	pending += now - lastTime;
	lastTime = now;
	// Never catch up more than a second (the tab was hidden).
	pending = Math.min(pending, 1000);
	while (pending >= TICK_MS) {
		pending -= TICK_MS;
		const event = step();
		if (event) {
			if (event.kind === 'exit') void finish();
			else void caught();
			render();
			return;
		}
	}
	const r = run.value!;
	const total = ticksToEnter(map.value!, r.state.x, r.state.y);
	const f = Math.min(1, (r.tick - from.tick) / total);
	dino.value = { x: from.x + (r.state.x - from.x) * f, y: from.y + (r.state.y - from.y) * f };
	updateCamera();
	render();
	frame = requestAnimationFrame(loop);
}

/**
 * The camera follows the Dino at every step, keeping it in the middle of the view; at the edges of
 * the level it stops, so nothing outside the map is ever shown.
 */
function updateCamera() {
	const m = map.value!;
	const cx = (dino.value.x + 0.5) * T - VIEW_W / 2;
	const cy = (dino.value.y + 0.5) * T - VIEW_H / 2;
	camera.value = {
		x: Math.round(Math.max(0, Math.min(m.width * T - VIEW_W, cx))),
		y: Math.round(Math.max(0, Math.min(m.height * T - VIEW_H, cy)))
	};
}

function render() {
	const ctx = canvas.value?.getContext('2d');
	const m = map.value;
	const r = run.value;
	if (!ctx || !m || !r || !ground || !roof) return;
	const { x: cx, y: cy } = camera.value;
	ctx.clearRect(0, 0, VIEW_W, VIEW_H);
	ctx.drawImage(ground, cx, cy, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
	// Crates.
	if (tileset) {
		for (const pos of r.state.crates) {
			const id = crateIds.get(pos) ?? 0;
			const x = (pos % m.width) * T - cx,
				y = Math.floor(pos / m.width) * T - cy;
			if (x < -T || y < -T || x > VIEW_W || y > VIEW_H) continue;
			ctx.drawImage(tileset, (id % TILESET_COLUMNS) * T, Math.floor(id / TILESET_COLUMNS) * T, T, T, x, y, T, T);
		}
	}
	// Guards and the shadow of what they see.
	const poses = r.guardPoses();
	for (const pose of poses) {
		if (!pose) continue;
		// The shade opens ahead of the guard like a cone: straight sides and a rounded far end, not a
		// flat-based triangle. It is only cut at the walls, which stay unshaded.
		ctx.save();
		ctx.beginPath();
		for (let dy = -SNEAK_VIEW_DISTANCE - 1; dy <= SNEAK_VIEW_DISTANCE + 1; dy++)
			for (let dx = -SNEAK_VIEW_DISTANCE - 1; dx <= SNEAK_VIEW_DISTANCE + 1; dx++) {
				const x = pose.x + dx,
					y = pose.y + dy;
				if (x < 0 || y < 0 || x >= m.width || y >= m.height) continue;
				if (m.cells[tileIndex(m, x, y)] !== 'wall') ctx.rect(x * T - cx, y * T - cy, T, T);
			}
		ctx.clip();
		const [ux, uy] = pose.dir;
		const ox = (pose.fx + 0.5) * T - cx,
			oy = (pose.fy + 0.5) * T - cy;
		const reach = (SNEAK_VIEW_DISTANCE + 0.5) * T;
		const half = reach * SNEAK_VIEW_SLOPE + T / 2;
		const fx = ox + ux * reach,
			fy = oy + uy * reach;
		// A plain dark shadow, as in the original.
		ctx.fillStyle = 'rgba(15, 10, 30, 0.42)';
		ctx.beginPath();
		ctx.moveTo(ox, oy);
		ctx.lineTo(fx + uy * half, fy - ux * half);
		// The rounded end bulges past the detection range, so the shade never hides a watched tile.
		ctx.ellipse(fx, fy, CONE_BULGE, half, Math.atan2(uy, ux), -Math.PI / 2, Math.PI / 2);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}
	for (const [g, pose] of poses.entries()) {
		if (!pose) continue;
		const x = pose.fx * T - cx,
			y = pose.fy * T - cy;
		if (x < -2 * T || y < -2 * T || x > VIEW_W + T || y > VIEW_H + T) continue;
		if (guardImage) {
			const w = guardImage.width,
				h = guardImage.height;
			const scale = Math.min(1, (1.6 * T) / Math.max(w, h));
			ctx.save();
			ctx.translate(x + T / 2, y + T);
			// The monster sprites are drawn facing left (they stand on the right side of a fight), so the
			// image is mirrored when the guard looks right. Walking up or down keeps the last side.
			if (pose.dir[0] !== 0) guardLooksRight[g] = pose.dir[0] > 0;
			if (guardLooksRight[g]) ctx.scale(-1, 1);
			ctx.drawImage(guardImage, (-w * scale) / 2, -h * scale, w * scale, h * scale);
			ctx.restore();
		} else {
			ctx.fillStyle = '#7a2a2a';
			ctx.fillRect(x + 8, y + 8, T - 16, T - 16);
		}
		if (r.alert[g] > 0) {
			ctx.fillStyle = '#ffdd33';
			ctx.font = 'bold 22px sans-serif';
			ctx.textAlign = 'center';
			ctx.fillText('!', x + T / 2, y - T * 0.7);
		}
	}
	const top = roofCanvas.value?.getContext('2d') ?? ctx;
	if (top !== ctx) top.clearRect(0, 0, VIEW_W, VIEW_H);
	top.drawImage(roof, cx, cy, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
}

function onKeyDown(e: KeyboardEvent) {
	if (!KEYS[e.key]) return;
	e.preventDefault();
	held.add(e.key);
	target = undefined;
}

function onKeyUp(e: KeyboardEvent) {
	held.delete(e.key);
}

function onPointer(e: MouseEvent) {
	stage.value?.focus();
	const rect = stage.value!.getBoundingClientRect();
	target = {
		x: Math.floor(((e.clientX - rect.left) / SCALE + camera.value.x) / T),
		y: Math.floor(((e.clientY - rect.top) / SCALE + camera.value.y) / T)
	};
}

async function caught() {
	const r = run.value!;
	phase.value = 'sending';
	try {
		notice.value = t(`sneak.messages.${sneakKey.value}.fightStart`);
		const fight = await SneakService.caught(dinozId.value, r.tick, r.moves, lStore.getAutoReequipItems);
		sessionStore().setFightResult(fight);
		await router.replace({ name: 'FightPage', params: { dinozId: String(dinozId.value) } });
	} catch (error) {
		reportError(error);
		phase.value = 'error';
	}
}

async function finish() {
	const r = run.value!;
	phase.value = 'sending';
	try {
		await SneakService.finish(dinozId.value, r.tick, r.moves);
		phase.value = 'success';
	} catch (error) {
		reportError(error);
		phase.value = 'error';
	}
}

/** After a refused route, start again from the last checkpoint the server kept. */
async function reload() {
	cancelAnimationFrame(frame);
	phase.value = 'loading';
	const current = await SneakService.get(dinozId.value).catch(() => ({ run: null }));
	if (!current.run) {
		await backToDinoz();
		return;
	}
	await play(current.run.sneak, current.run.checkpoint);
}

async function backToDinoz() {
	await router.replace({ name: 'DinozPage', params: { id: String(dinozId.value) } });
}
</script>

<style lang="scss" scoped>
.sneak-page {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 10px;
	padding: 10px 0;
}
.sneak-stage {
	position: relative;
	overflow: hidden;
	border: 2px solid #6b4a1f;
	border-radius: 4px;
	background: #3f8fe0;
	outline: none;
	cursor: pointer;
	user-select: none;
	canvas {
		display: block;
	}
}
.sneak-view {
	position: relative;
	transform-origin: 0 0;
}
.sneak-dino {
	position: absolute;
	pointer-events: none;
}
.sneak-roof {
	position: absolute;
	top: 0;
	left: 0;
	pointer-events: none;
}
.sneak-card {
	max-width: 600px;
	padding: 10px 14px;
	text-align: center;
	background: rgba(255, 240, 200, 0.9);
	border: 1px solid #c9a45c;
	border-radius: 6px;
	p {
		margin: 0 0 8px;
	}
}
.sneak-notice {
	max-width: 600px;
	margin: 0;
	font-weight: bold;
	text-align: center;
}
.sneak-help {
	max-width: 600px;
	margin: 0;
	font-size: 0.9em;
	opacity: 0.85;
	text-align: center;
}
</style>
