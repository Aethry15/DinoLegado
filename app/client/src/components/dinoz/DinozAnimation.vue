<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/dinoz/DinozWithoutFlash.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors on 2026-02-09.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<img v-if="dinoImg" :src="dinoImg" alt="" />
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { loadBigDinoz } from '../../utils/animations';

type DinoInstance = {
	toRawImage: (callback: (base64: string) => void, width?: number, height?: number) => void;
	destroy: (options: { children: boolean }) => void;
};

type DinoConstructor = new (options: {
	data: string;
	flip?: boolean;
	damages?: number;
	dark?: boolean;
	scale?: number;
	shadow?: boolean;
	congel?: boolean;
	autoUpdate?: boolean;
}) => DinoInstance;

/** Waits before drawing again a Dinoz that failed (a download cut short, on a phone above all). */
const RETRY_MS = [2_000, 5_000, 15_000];

const props = defineProps<{
	display: string;
	life: number;
	flip?: boolean;
	isFrozen?: boolean;
}>();

const dinoImg = ref('');
const damages = computed(() => (props.life > 0.5 ? 0 : props.life > 0.1 ? 1 : 2));

watch(
	[() => props.display, damages, () => props.flip, () => props.isFrozen],
	([display, damage, flip, frozen], previous, onCleanup) => {
		// Keep the previous raster while the same Dinoz's appearance is updated.
		if (display !== previous[0]) dinoImg.value = '';
		if (!display) return;
		let current = true;
		let retryTimer: number | undefined;
		onCleanup(() => {
			current = false;
			window.clearTimeout(retryTimer);
		});

		const draw = async (attempt: number) => {
			const retry = () => {
				if (current && attempt < RETRY_MS.length)
					retryTimer = window.setTimeout(() => void draw(attempt + 1), RETRY_MS[attempt]);
			};
			const animations = await loadBigDinoz().catch(() => undefined);
			if (!current) return;
			if (!animations) return retry();
			const Dino = animations.dino as unknown as DinoConstructor;
			let model: DinoInstance | undefined;
			try {
				model = new Dino({
					data: display,
					flip,
					damages: damage,
					dark: false,
					scale: 1,
					shadow: true,
					congel: frozen,
					autoUpdate: false
				});
				model.toRawImage(
					value => {
						model?.destroy({ children: true });
						if (!current) return;
						if (value.startsWith('data:image/')) dinoImg.value = value;
						else retry();
					},
					190,
					165
				);
			} catch {
				model?.destroy({ children: true });
				retry();
			}
		};
		void draw(0);
	},
	{ immediate: true }
);
</script>
