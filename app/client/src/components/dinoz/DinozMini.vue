<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/dinoz/DinozMini.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors from 2026-02-09 through 2026-05-25.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div class="dinoWrap">
		<div
			v-if="frames.length > 0"
			:key="frames.length"
			class="DinoRPG-Animation"
			:class="{ still: frames.length === 1, compactQuetzu: display.startsWith('I') && height < 69 * scale }"
		>
			<img v-for="(frame, index) in frames" :key="index" :src="frame" alt="" draggable="false" />
		</div>
	</div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { miniSprite, miniSpritePreview, type MiniSpriteOptions } from '../../utils/miniSprites';

/** Waits before drawing again a Dinoz that failed (a download cut short, on a phone above all). */
const RETRY_MS = [2_000, 5_000, 15_000];

export default defineComponent({
	name: 'DinozMini',
	props: {
		display: { type: String, required: true },
		width: { type: Number, default: 55 },
		height: { type: Number, default: 55 },
		flip: { type: Boolean, default: false },
		// Drawing scale of the sprite; the frame (width and height) has to grow with it.
		scale: { type: Number, default: 1 },
		// A still picture: much quicker to draw where many Dinoz are shown at once.
		still: { type: Boolean, default: false },
		// Drawn at the screen's own resolution, so it stays clear on a phone.
		sharp: { type: Boolean, default: false }
	},
	data() {
		return {
			frames: [] as string[],
			request: 0,
			retryTimer: 0
		};
	},
	computed: {
		styleVars() {
			return {
				width: `${this.width}px`,
				height: `${this.height}px`,
				animationLength: `${(this.frames.length * 1000) / 24}ms`,
				maxShift: `-${this.width * this.frames.length}px`,
				offsetY: `-6px`
			};
		}
	},
	watch: {
		$props: {
			handler() {
				void this.draw();
			},
			deep: true
		}
	},
	mounted() {
		void this.draw();
	},
	beforeUnmount() {
		this.request++;
		window.clearTimeout(this.retryTimer);
	},
	methods: {
		// The previous drawing stays until the new one is ready.
		async draw(attempt = 0) {
			const request = ++this.request;
			window.clearTimeout(this.retryTimer);
			const { display, flip, still } = this;
			const density = this.sharp ? Math.min(3, Math.max(1, window.devicePixelRatio || 1)) : 1;
			const options: MiniSpriteOptions = {
				display,
				flip,
				still,
				width: Math.round(this.width * density),
				height: Math.round(this.height * density),
				scale: this.scale * density
			};
			// An animated Dinoz stands still until its animation is ready, instead of leaving a gap.
			if (!still && this.frames.length === 0) {
				void miniSpritePreview(options).then(
					preview => {
						if (preview && request === this.request && this.frames.length === 0) this.frames = preview;
					},
					() => undefined
				);
			}
			const frames = await miniSprite(options).catch(() => undefined);
			if (request !== this.request) return;
			if (frames) this.frames = frames;
			else if (attempt < RETRY_MS.length)
				this.retryTimer = window.setTimeout(() => void this.draw(attempt + 1), RETRY_MS[attempt]);
		}
	}
});
</script>

<style lang="scss" scoped>
// Moved with a transform: changing a margin would lay the whole page out again at every frame.
@keyframes play {
	from {
		transform: translateX(0);
	}
	to {
		transform: translateX(v-bind('styleVars.maxShift'));
	}
}
.dinoWrap {
	width: v-bind('styleVars.width');
	height: v-bind('styleVars.height');
	overflow: hidden;
	transform: translateY(v-bind('styleVars.offsetY'));
	.DinoRPG-Animation {
		display: flex;
		width: max-content;
		animation-name: play;
		animation-duration: v-bind('styleVars.animationLength');
		animation-timing-function: steps(v-bind('frames.length'));
		animation-iteration-count: infinite;
		margin-top: 5px;
		&.compactQuetzu {
			margin-top: 0;
			img {
				object-fit: contain;
			}
		}
		img {
			flex: none;
			width: v-bind('styleVars.width');
			height: v-bind('styleVars.height');
		}
		&.still {
			animation: none;
		}
	}
}
</style>
