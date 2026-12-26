<template>
	<div ref="container" id="pixiCanvas"></div>
</template>

<script lang="ts">
import { sceneLanguage } from '../../fight/sceneLanguage.js';
import { talkWhileFighting } from '../../fight/talkWhileFighting.js';
import { defineComponent, markRaw, toRaw, type PropType } from 'vue';
import type { Fight } from '@eternaltwin/dinorpg_animations';
import type { preFightLoader } from '@dinorpg/core/models/fight/transpiler.js';
import { ensureAnimationFonts } from '../../utils/animationFonts.js';
import { loadAnimations } from '../../utils/animations';
import { drawBinaryVolley, type Drawing } from '../../utils/biosha/binaryVolley';

export default defineComponent({
	name: 'Fight',
	props: {
		fight: {
			type: Object as PropType<preFightLoader>,
			required: true
		},
		// The options gear (speed, dialogue size...) drawn in the corner of the fight.
		settings: {
			type: Boolean,
			default: true
		},
		// What is said in the fight goes on its own: the blows do not wait for the player to read it and click.
		talkWhileFighting: {
			type: Boolean,
			default: false
		}
	},
	data() {
		return {
			loadedFight: null as Fight | null
		};
	},
	emits: {
		animationEnded: () => true,
		animationFailed: (_error: unknown) => true
	},
	methods: {
		releaseAnimation(): void {
			const loadedFight = this.loadedFight;
			this.loadedFight = null;
			try {
				loadedFight?.destroy();
			} catch (error) {
				console.error('[fight] Animation cleanup failed', error);
			}
		}
	},
	async mounted() {
		const container = this.$refs.container as HTMLDivElement | undefined;
		try {
			if (!container || !this.fight.history?.length) {
				throw new Error('The animation requires a container and a replay history');
			}
			const [animations] = await Promise.all([loadAnimations(), ensureAnimationFonts()]);
			if (!container.isConnected) return;
			const loadedFight = markRaw(
				new animations.Fight({
					...toRaw(this.fight),
					lang: sceneLanguage(this.$i18n?.locale ?? this.fight.lang),
					settings: this.settings
				})
			);
			this.loadedFight = loadedFight;
			drawBinaryVolley(loadedFight, animations as unknown as Drawing);
			if (this.talkWhileFighting) talkWhileFighting(loadedFight);
			(loadedFight as Fight & { onFightEnd?: () => void }).onFightEnd = () => {
				if (this.loadedFight === loadedFight) this.$emit('animationEnded');
			};
			const display = loadedFight.getDisplay();
			display.style.maxWidth = '100%';
			container.appendChild(display);
		} catch (error) {
			this.releaseAnimation();
			container?.replaceChildren();
			this.$emit('animationFailed', error);
		}
	},
	beforeUnmount() {
		this.releaseAnimation();
	}
});
</script>
