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
			:class="{ still: frames.length === 1 }"
		>
			<img v-for="(frame, index) in frames" :key="index" :src="frame" alt="" draggable="false" />
		</div>
	</div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { miniSprite } from '../../utils/miniSprites';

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
		sharp: { type: Boolean, default: false },
		// Extra height above the frame, so that the head of a tall Dinoz is not cut off.
		headroom: { type: Number, default: 0 }
	},
	data() {
		return {
			frames: [] as string[],
			request: 0
		};
	},
	computed: {
		styleVars() {
			return {
				width: `${this.width}px`,
				height: `${this.height + this.headroom}px`,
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
	},
	methods: {
		// The previous drawing stays until the new one is ready.
		async draw() {
			const request = ++this.request;
			const density = this.sharp ? Math.min(3, Math.max(1, window.devicePixelRatio || 1)) : 1;
			const options = {
				display: this.display,
				flip: this.flip,
				width: Math.round(this.width * density),
				height: Math.round(this.height * density),
				scale: this.scale * density,
				// Even, so that the Dinoz stays on whole pixels.
				headroom: Math.round((this.headroom * density) / 2) * 2
			};
			const show = async (still: boolean) => {
				const frames = await miniSprite({ ...options, still }).catch(() => undefined);
				if (frames && request === this.request) this.frames = frames;
			};
			// An animation takes a while to draw: meanwhile, its first frame.
			if (!this.still && this.sharp && this.frames.length === 0) await show(true);
			if (request === this.request) await show(this.still);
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
