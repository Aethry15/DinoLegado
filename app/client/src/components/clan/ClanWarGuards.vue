<!-- The guards of a castle in the order they come out, with just what it takes to place dozens of them in a moment. -->
<template>
	<div class="roster">
		<div v-if="sortable || guards.length > MANY" class="tools">
			<template v-if="sortable">
				<span>{{ $t('clanWar.order.hint') }}</span>
				<button v-for="by in SORTS" :key="by" type="button" @click="sort(by)">{{ $t(`clanWar.order.${by}`) }}</button>
				<button v-if="before" class="undo" type="button" @click="undo">{{ $t('clanWar.order.undo') }}</button>
			</template>
			<input
				v-if="guards.length > MANY"
				v-model="query"
				type="search"
				:placeholder="$t('clanWar.order.search')"
				:aria-label="$t('clanWar.order.search')"
			/>
		</div>
		<template v-for="{ name, rows } in groups" :key="name">
			<h4 v-if="name === 'out' && rows.length">{{ $t('clanWar.order.out', { count: rows.length }) }}</h4>
			<ol v-if="rows.length" class="guards" :class="name">
				<li
					v-for="guard in rows"
					:key="guard.dinozId"
					:class="{ picked: places.has(guard.dinozId) && chosen.includes(guard.dinozId) }"
					:draggable="sortable && places.has(guard.dinozId)"
					@click="pick(guard)"
					@dragstart="drag($event, guard)"
					@dragover.prevent
					@drop.prevent="drop(guard)"
					@dragend="dragged = []"
				>
					<div class="ground" :style="{ backgroundImage: ground }">
						<DinozMini class="portrait" :display="guard.display" :width="68" :height="111" :scale="1.3" still sharp />
						<button
							v-if="sortable && places.has(guard.dinozId)"
							class="order"
							type="button"
							:aria-pressed="chosen.includes(guard.dinozId)"
							:aria-label="$t('clanWar.move', { name: guard.name })"
							@click.stop="pick(guard)"
						>
							{{ chosen.indexOf(guard.dinozId) + 1 || places.get(guard.dinozId) }}
						</button>
						<b v-else-if="places.has(guard.dinozId)" class="order">{{ places.get(guard.dinozId) }}</b>
						<button
							v-if="guard.mine"
							class="withdraw"
							type="button"
							:aria-label="$t('clanWar.withdraw')"
							v-tippy="{ content: $t('clanWar.withdraw'), theme: 'small' }"
							@click.stop="$emit('withdraw', guard.dinozId)"
						>
							✕
						</button>
					</div>
					<strong>{{ guard.name }}</strong>
					<span>{{ $t('clanWar.level', { level: guard.level }) }}</span>
					<div class="life" role="img" :aria-label="$t('clanWar.life', { life: guard.life, max: guard.maxLife })">
						<i :style="{ width: `${(100 * guard.life) / guard.maxLife}%` }" />
						<span>{{ $t('clanWar.life', { life: guard.life, max: guard.maxLife }) }}</span>
					</div>
					<span :title="guard.userName">{{ guard.userName }}</span>
					<template v-if="places.has(guard.dinozId)">
						<em v-for="clan in guard.fallenAgainst" :key="clan">{{ $t('clanWar.fellAgainst', { clan }) }}</em>
					</template>
				</li>
			</ol>
		</template>
		<form v-if="chosen.length" class="moving" @submit.prevent="move">
			<strong>{{ $t('clanWar.order.chosen', { count: chosen.length }, chosen.length) }}</strong>
			<label>
				{{ $t('clanWar.order.place') }}
				<input v-model.number="place" type="number" min="1" :max="able.length" inputmode="numeric" />
			</label>
			<button type="submit">{{ $t('clanWar.order.move') }}</button>
			<button type="button" @click="picked = []">{{ $t('clanWar.order.cancel') }}</button>
		</form>
	</div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import type { ClanWarMemberView } from '@dinorpg/core/models/clan/clanWarView.js';
import DinozMini from '../dinoz/DinozMini.vue';

type Guard = ClanWarMemberView['guards'][number];

/** With more guards than these, one is looked for by its name or its master's. */
const MANY = 12;
const SORTS = ['level', 'life'] as const;
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default defineComponent({
	name: 'ClanWarGuards',
	components: { DinozMini },
	props: {
		guards: { type: Array as PropType<Guard[]>, required: true },
		/** Those able to fight now. */
		able: { type: Array as PropType<Guard[]>, required: true },
		canManage: { type: Boolean, required: true },
		/** Where the castle stands: the ground they are on. */
		placeId: { type: Number as PropType<number | null>, default: null }
	},
	emits: {
		order: (dinozIds: number[]) => dinozIds.length > 0,
		withdraw: (dinozId: number) => dinozId > 0
	},
	data() {
		return {
			MANY,
			SORTS,
			/** Guards to be moved together, in the order they were touched, and the place where the first goes. */
			picked: [] as number[],
			place: 1,
			dragged: [] as number[],
			query: '',
			/** The order before the last change, in case it was a mistake. */
			before: null as number[] | null
		};
	},
	computed: {
		ground(): string | undefined {
			return this.placeId ? `url("${this.getImgURL('clanWar', `place_${this.placeId}`)}")` : undefined;
		},
		sortable(): boolean {
			return this.canManage && this.able.length > 1;
		},
		/** The place of each guard able to fight: the others have none. */
		places(): Map<number, number> {
			return new Map(this.able.map((guard, index) => [guard.dinozId, index + 1]));
		},
		chosen(): number[] {
			return this.picked.filter(id => this.places.has(id));
		},
		groups(): { name: 'able' | 'out'; rows: Guard[] }[] {
			const text = plain(this.query.trim());
			const found = this.guards.filter(({ name, userName }) => plain(`${name}\n${userName}`).includes(text));
			return [
				{ name: 'able', rows: found.filter(guard => this.places.has(guard.dinozId)) },
				{ name: 'out', rows: found.filter(guard => !this.places.has(guard.dinozId)) }
			];
		}
	},
	methods: {
		pick({ dinozId }: Guard) {
			if (!this.sortable || !this.places.has(dinozId)) return;
			this.picked = this.chosen.includes(dinozId)
				? this.chosen.filter(id => id !== dinozId)
				: [...this.chosen, dinozId];
		},
		drag(event: DragEvent, { dinozId, name }: Guard) {
			event.dataTransfer?.setData('text/plain', name);
			this.dragged = this.chosen.includes(dinozId) ? this.chosen : [dinozId];
		},
		/** Those dragged go down past the guard they are dropped on, or up before it. */
		drop({ dinozId }: Guard) {
			const moved = this.dragged.filter(id => this.places.has(id));
			const to = this.places.get(dinozId);
			this.dragged = [];
			if (!to || !moved.length || moved.includes(dinozId)) return;
			const before = this.able.slice(0, to - 1).filter(guard => !moved.includes(guard.dinozId)).length;
			this.put(moved, before + (this.places.get(moved[0])! < to ? 1 : 0));
		},
		move() {
			this.put(this.chosen, Math.max(1, Math.trunc(Number(this.place)) || 1) - 1);
		},
		/** Puts some guards one after another, with `index` others ahead of them. */
		put(dinozIds: number[], index: number) {
			const rest = this.able.filter(guard => !dinozIds.includes(guard.dinozId));
			const moved = dinozIds.map(id => this.able[this.places.get(id)! - 1]);
			this.arrange([...rest.slice(0, index), ...moved, ...rest.slice(index)]);
		},
		sort(by: (typeof SORTS)[number]) {
			const then = by === 'level' ? 'life' : 'level';
			this.arrange([...this.able].sort((a, b) => b[by] - a[by] || b[then] - a[then]));
		},
		/** A new order for those able to fight. The others keep their places, for when they are again. */
		arrange(able: Guard[]) {
			const left = [...able];
			this.before = this.guards.map(guard => guard.dinozId);
			this.picked = [];
			this.place = 1;
			this.$emit(
				'order',
				this.guards.map(guard => (this.places.has(guard.dinozId) ? left.shift()! : guard).dinozId)
			);
		},
		undo() {
			const now = this.guards.map(guard => guard.dinozId);
			const old = this.before!.filter(id => now.includes(id));
			this.before = null;
			this.picked = [];
			this.$emit('order', [...old, ...now.filter(id => !old.includes(id))]);
		}
	}
});
</script>

<style lang="scss" scoped>
.roster {
	margin-bottom: 8px;
}
button {
	padding: 3px 8px;
	border: 1px solid #6b2a10;
	border-radius: 4px;
	background: linear-gradient(#c97d49, #a5512d);
	color: #fff;
	font-size: 12px;
	font-weight: bold;
	cursor: pointer;
}
input {
	box-sizing: border-box;
	padding: 3px 6px;
	border: 1px solid #c98a52;
	border-radius: 4px;
	background: #fff6e2;
	color: #5b3320;
	font: inherit;
	font-size: 12px;
}
h4 {
	margin: 6px 0 4px;
	color: #a5512d;
	font-family: 'Berlin Sans FB Demi', 'Trebuchet MS', 'Segoe UI', Arial, sans-serif;
	font-size: 14px;
	font-variant: small-caps;
}
.tools {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px 6px;
	margin-bottom: 6px;
	font-size: 12px;
	input {
		flex: 1 1 120px;
		min-width: 0;
		max-width: 190px;
		margin-left: auto;
	}
	.undo {
		padding: 3px 2px;
		border: 0;
		background: none;
		color: #a5512d;
		text-decoration: underline;
	}
}
.guards {
	display: grid;
	gap: 5px;
	grid-template-columns: repeat(auto-fill, minmax(106px, 1fr));
	margin: 0;
	padding: 0;
	list-style: none;
	li {
		min-width: 0;
		padding-bottom: 4px;
		overflow: hidden;
		border: 1px solid #c98a52;
		border-radius: 6px;
		background: #f9ddb0;
		text-align: center;
		line-height: 1.2;
		&[draggable='true'] {
			cursor: grab;
		}
	}
	strong,
	span {
		display: block;
		padding: 0 5px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	span {
		font-size: 12px;
	}
	em {
		display: block;
		padding: 0 5px;
		color: #a5170a;
		font-size: 12px;
		line-height: 1.1;
	}
	.picked {
		border-color: #6b2a10;
		background: #eeb476;
		outline: 2px solid #6b2a10;
		outline-offset: -2px;
		.order {
			border-radius: 50%;
			background: #a5170a;
		}
	}
}
.ground {
	position: relative;
	display: flex;
	justify-content: center;
	height: 72px;
	margin-bottom: 3px;
	overflow: hidden;
	border-bottom: 1px solid #c98a52;
	background: #ecc58a 50% 96% / 250px;
}
// Not all on the very same spot.
li:nth-child(3n) .ground {
	background-position-x: 15%;
}
li:nth-child(3n + 1) .ground {
	background-position-x: 85%;
}
// The tall Dinoz need a high frame, whose lower part is empty.
.portrait {
	flex: none;
	pointer-events: none;
}
.order {
	position: absolute;
	top: 3px;
	left: 3px;
	min-width: 22px;
	height: 22px;
	padding: 0 4px;
	border: 1px solid #f9ddb0;
	border-radius: 5px;
	background: #7b3a1c;
	color: #fff;
	font-size: 13px;
	font-weight: bold;
	line-height: 20px;
	text-align: center;
}
.withdraw {
	position: absolute;
	top: 3px;
	right: 3px;
	width: 22px;
	height: 22px;
	padding: 0;
	border-color: #f9ddb0;
	font-size: 10px;
	line-height: 1;
}
.life {
	position: relative;
	height: 14px;
	margin: 2px 5px;
	overflow: hidden;
	border: 1px solid #6b2a10;
	border-radius: 7px;
	background: #5b3320;
	i {
		position: absolute;
		inset: 0 auto 0 0;
		background: linear-gradient(#b9e45f, #79b52a 60%, #5e9a1c);
	}
	span {
		position: relative;
		padding: 0;
		color: #fff;
		font-size: 10px;
		font-weight: bold;
		line-height: 13px;
		text-shadow: 0 1px 1px #2b1508;
	}
}
.out li {
	opacity: 0.6;
}
.moving {
	position: sticky;
	z-index: 2;
	bottom: 0;
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: center;
	gap: 6px 10px;
	margin-top: 6px;
	padding: 6px 8px;
	border: 1px solid #6b2a10;
	border-radius: 6px;
	background: #f2c27e;
	label {
		display: flex;
		align-items: center;
		gap: 5px;
	}
	input {
		width: 54px;
		text-align: center;
	}
}
</style>
