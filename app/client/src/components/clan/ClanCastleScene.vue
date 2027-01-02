<!-- A clan's castle as the fights show it, with the Dinoz that would come out to defend it right now. -->
<template>
	<div class="scene" :class="{ bare: !castle.placeId }">
		<div class="stage">
			<img v-if="castle.placeId" :src="getImgURL('clanWar', `place_${castle.placeId}`)" alt="" />
			<img v-if="levels.swamp" :src="getImgURL('clanWar', `ponds_${levels.swamp}`)" alt="" />
			<img
				class="wall"
				:class="['', 'red', 'black'][castle.color]"
				:src="getImgURL('clanWar', WALLS[Math.floor((1 - castle.life / castle.maxLife) * 3)])"
				alt=""
			/>
			<img v-if="levels.cage" class="cage" :src="getImgURL('clanWar', 'cage')" alt="" />
			<img v-if="levels.builder" class="worker" :src="getImgURL('clanWar', `worker_${levels.builder}`)" alt="" />
			<img
				v-if="levels.armor"
				:style="ARMORS[levels.armor - 1]"
				:src="getImgURL('clanWar', `armor_${levels.armor}`)"
				alt=""
			/>
			<TransitionGroup v-if="castle.placeId" name="guard">
				<div
					v-for="(guard, index) in defenders"
					:key="guard.dinozId"
					class="guard"
					:style="spot(guard, index)"
					:title="guard.name"
				>
					<DinozMini
						:display="guard.display"
						:width="FRAME.width * size(guard)"
						:height="FRAME.height * size(guard)"
						:scale="size(guard)"
						flip
						sharp
					/>
				</div>
			</TransitionGroup>
		</div>
		<!-- The same red as in the fights. -->
		<svg width="0" height="0" aria-hidden="true">
			<filter id="clan-castle-red" color-interpolation-filters="sRGB">
				<feColorMatrix values="1.2 0 0 0 0 0 0.7 0 0 0 0 0 0.7 0 0 0 0 0 1 0" />
			</filter>
		</svg>
	</div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import type { ClanCastleWork } from '@dinorpg/core/models/clan/clanCastleWorks.js';
import type { ClanCastleView } from '@dinorpg/core/models/clan/clanWarView.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import DinozMini from '../dinoz/DinozMini.vue';

/** The stages of the wall, from whole to fallen. */
const WALLS = ['castle_0', 'castle_1', 'castle_2', 'castle_ruin'];
const px = (left: number, top: number) => ({ left: `${left}px`, top: `${top}px` });
const ARMORS = [px(269, 73), px(277, 51), px(277, 72)];
const FRAME = { width: 60, height: 65 };
/** Where each defender stands: how far from the left, and how far down the ground of the place. */
const SPOTS = [
	[205, 0.45],
	[165, 0.05],
	[170, 0.9],
	[115, 0.3],
	[110, 0.75],
	[60, 0.5]
];

type Defender = { dinozId: number; name: string; display: string; maxLife: number };

export default defineComponent({
	name: 'ClanCastleScene',
	components: { DinozMini },
	props: {
		castle: { type: Object as PropType<ClanCastleView>, required: true },
		levels: { type: Object as PropType<Partial<Record<ClanCastleWork, number>>>, default: () => ({}) },
		defenders: {
			type: Array as PropType<Defender[]>,
			default: () => []
		}
	},
	data: () => ({ WALLS, ARMORS, FRAME }),
	methods: {
		/** The fights draw a Dinoz bigger the more life it has. */
		size: ({ maxLife }: Defender) => Math.min(2, Math.max(1, (maxLife / 100) ** 0.65)),
		spot(guard: Defender, index: number) {
			const horizon = Object.values(placeListv2).find(place => place.placeId === this.castle.placeId)?.top ?? 130;
			const [x, depth] = SPOTS[index];
			const feet = Math.round(horizon + 20 + depth * (265 - horizon));
			const size = this.size(guard);
			return { ...px(x - (FRAME.width * size) / 2, feet - FRAME.height * size), zIndex: feet };
		}
	}
});
</script>

<style lang="scss" scoped>
.scene {
	--scale: 0.9;
	position: relative;
	flex: none;
	width: calc(400px * var(--scale));
	height: calc(300px * var(--scale));
	overflow: hidden;
	&.bare {
		width: calc(170px * var(--scale));
	}
	@media (max-width: 539px) {
		--scale: 0.83;
	}
	@media (min-width: 405px) and (max-width: 539px) {
		--scale: 0.92;
	}
}
.stage {
	position: absolute;
	top: 0;
	right: 0;
	width: 400px;
	height: 300px;
	transform: scale(var(--scale));
	transform-origin: top right;
	> * {
		position: absolute;
		top: 0;
		left: 0;
		max-width: none;
	}
	.wall {
		left: 233px;
		&.red {
			filter: url('#clan-castle-red');
		}
		&.black {
			filter: brightness(0.7);
		}
	}
	.cage {
		top: 74px;
		left: 343px;
	}
	.worker {
		top: 157px;
		left: 346px;
	}
}
.guard {
	transition:
		top 0.3s,
		left 0.3s;
}
.guard-enter-active,
.guard-leave-active {
	transition: opacity 0.3s;
}
.guard-enter-from,
.guard-leave-to {
	opacity: 0;
}
</style>
