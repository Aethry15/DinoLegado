<template>
	<div ref="container" id="pixiCanvas"></div>
</template>

<script lang="ts">
import { raceList } from '@dinorpg/core/models/dinoz/raceList.js';
import { fighterHover } from '../../fight/fighterHover.js';
import { loadFightModule } from '../../fight/loadFightModule.js';
import { sceneLanguage } from '../../fight/sceneLanguage.js';
import { talkWhileFighting } from '../../fight/talkWhileFighting.js';
import { defineComponent, markRaw, toRaw, type PropType } from 'vue';
import type { Fight } from '@eternaltwin/dinorpg_animations';
import type { preFightLoader } from '@dinorpg/core/models/fight/transpiler.js';
import { ensureAnimationFonts } from '../../utils/animationFonts.js';
import { loadAnimations } from '../../utils/animations';
import { drawBinaryVolley, type Drawing } from '../../utils/biosha/binaryVolley';
import { drawWandDuel, type DuelTools } from '../../utils/wandDuel/duelFight';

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
			stopHover: null as null | (() => void),
			loadedFight: null as Fight | null
		};
	},
	emits: {
		animationEnded: () => true,
		animationFailed: (_error: unknown, _stage: 'load' | 'mount') => true
	},
	methods: {
		releaseAnimation(): void {
			this.stopHover?.();
			this.stopHover = null;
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
		let stage: 'load' | 'mount' = 'mount';
		try {
			if (!container || !this.fight.history?.length) {
				throw new Error('The animation requires a container and a replay history');
			}
			stage = 'load';
			const isActive = () => this.$refs.container === container && container.isConnected;
			const [animations] = await Promise.all([loadFightModule(loadAnimations, isActive), ensureAnimationFonts()]);
			if (!animations || !isActive()) return;
			stage = 'mount';
			const lang = sceneLanguage(this.$i18n?.locale ?? this.fight.lang);
			const loadedFight = markRaw(
				new animations.Fight({
					...toRaw(this.fight),
					lang,
					settings: this.settings
				})
			);
			this.loadedFight = loadedFight;
			drawBinaryVolley(loadedFight, animations as unknown as Drawing);
			drawWandDuel(loadedFight, animations as unknown as Partial<DuelTools>);
			if (this.talkWhileFighting) talkWhileFighting(loadedFight, lang);
			(loadedFight as Fight & { onFightEnd?: () => void }).onFightEnd = () => {
				if (this.loadedFight === loadedFight) this.$emit('animationEnded');
			};
			const display = loadedFight.getDisplay();
			display.style.maxWidth = '100%';
			container.appendChild(display);
			if (display instanceof HTMLCanvasElement) {
				const breeds = new Map<number, string>();
				for (const step of this.fight.history) {
					if (!step || !('fighter' in step)) continue;
					const fighter = step.fighter;
					if (!fighter || typeof fighter !== 'object' || !('gfx' in fighter) || !fighter.gfx || !fighter.dino) continue;
					const code = fighter.gfx[0] + (fighter.gfx[1] === 'A' ? 'A' : '0');
					const race = Object.values(raceList).find(r => r.swfLetter === code);
					if (race && this.$te('race.name.' + race.name)) breeds.set(fighter.fid, this.$t('race.name.' + race.name));
				}
				this.stopHover = fighterHover(
					display,
					loadedFight as unknown as Parameters<typeof fighterHover>[1],
					{ es: 'PV', en: 'HP', de: 'LP', fr: 'PV' }[lang],
					breeds
				);
			}
		} catch (error) {
			this.releaseAnimation();
			container?.replaceChildren();
			if (this.$refs.container === container) this.$emit('animationFailed', error, stage);
		}
	},
	beforeUnmount() {
		this.releaseAnimation();
	}
});
</script>
