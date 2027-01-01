<template>
	<TitleHeader :title="$t('pageTitle.mine')" :header="$t('mine.title')" />

	<div class="mine-page">
		<section class="mine-card">
			<img class="place" :src="getImgURL('place', 'corail')" alt="" />
			<p class="intro">{{ $t('mine.intro') }}</p>

			<div v-if="loot" class="report">
				<p class="report-title">{{ $t(loot.title, { shifts: loot.shifts }) }}</p>
				<p class="gold">
					{{ $n(loot.gold) }}
					<img :src="getImgURL('icons', 'small_gold')" alt="" />
				</p>
				<ul v-if="loot.ingredients.length > 0">
					<li v-for="ingredient in loot.ingredients" :key="ingredient.ingredientId">
						<img :src="getImgURL('ingredients', ingredientName(ingredient.ingredientId))" alt="" />
						{{ ingredient.quantity }} × {{ $t(`ingredients.name.${ingredientName(ingredient.ingredientId)}`) }}
					</li>
				</ul>
				<p v-else>{{ $t('mine.report.noIngredients') }}</p>
				<p v-if="loot.lost > 0" class="lost">{{ $t('mine.report.lost', { count: loot.lost }) }}</p>
			</div>

			<Loading v-if="!view" />
			<template v-else-if="view.mining && view.mine">
				<DZDisclaimer
					timer
					content="mine.shift.endsIn"
					:params="{ zone: $t(`mine.zone.${view.mine.zone}`), time: countdown }"
				/>
				<p class="line">{{ $t('mine.shift.continues') }}</p>
				<button type="button" class="mine-button" :disabled="busy" @click="leave()">
					{{ $t('mine.shift.leave') }}
				</button>
			</template>
			<template v-else>
				<p class="line">
					{{
						$t('mine.rules', {
							hours: view.rules.shiftHours,
							actions: view.rules.actionsPerShift,
							gold: view.rules.goldPerShift
						})
					}}
				</p>
				<div class="skills">
					<p>{{ $t('mine.skills.title') }}</p>
					<ul>
						<li v-for="skill in skillRows" :key="skill.key" :class="{ owned: skill.owned }">
							<img :src="getImgURL('act', skill.icon)" alt="" />
							<span>{{ $t(`skill.name.${skill.name}`) }}</span>
							<span class="what">{{ $t(`mine.skills.${skill.key}`) }}</span>
						</li>
					</ul>
				</div>
				<DZDisclaimer v-for="block in view.blocks" :key="block" help :content="`mine.blocked.${block}`" />
				<div class="zones">
					<button
						v-for="zone in view.zones"
						:key="zone.key"
						type="button"
						class="zone"
						:disabled="busy || zone.locks.length > 0 || view.blocks.length > 0"
						@click="start(zone.key)"
					>
						<span class="name">{{ $t(`mine.zone.${zone.key}`) }}</span>
						<span class="requirement">{{ $t('mine.level', { level: zone.minLevel }) }}</span>
						<span v-if="zone.quest" class="requirement">{{ $t(`mine.quest.${zone.key}`) }}</span>
						<span v-for="lock in zone.locks" :key="lock" class="lock">{{ $t(`mine.locked.${lock}`) }}</span>
					</button>
				</div>
			</template>

			<button type="button" class="back" @click="$router.push({ name: 'DinozPage', params: { id: dinozId } })">
				{{ $t('mine.back') }}
			</button>
		</section>
	</div>
</template>

<script lang="ts">
import { GatherType } from '@dinorpg/core/models/enums/GatherType.js';
import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import {
	MINE_SKILLS,
	minePendingIngredients,
	type MineShiftReport,
	type MineView,
	type MineZoneKey
} from '@dinorpg/core/models/mine/mine.js';
import { skillList } from '@dinorpg/core/models/skills/skillList.js';
import type { AxiosRequestConfig } from 'axios';
import { defineComponent } from 'vue';

import DZDisclaimer from '../components/utils/DZDisclaimer.vue';
import Loading from '../components/utils/Loading.vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import { MineService } from '../services/mine.service';
import { errorHandler } from '../utils/errorHandler';
import { getImgURL } from '../utils/getImgURL';

/** Icono y texto de cada habilidad de la mina, en el orden de las ramas. */
const SKILL_ROWS: Record<string, { key: string; icon: string }> = {
	[GatherType.HUNT]: { key: 'hunt', icon: 'act_hunt' },
	[GatherType.SEEK]: { key: 'seek', icon: 'act_seek' },
	[GatherType.FISH]: { key: 'fish', icon: 'act_fish' },
	[GatherType.ENERGY1]: { key: 'energy', icon: 'act_energy' },
	[GatherType.CUEILLE1]: { key: 'cueille', icon: 'act_cueille' }
};

export default defineComponent({
	name: 'MinePage',
	components: { DZDisclaimer, Loading, TitleHeader },
	data() {
		return {
			view: null as MineView | null,
			busy: false,
			secondsLeft: 0,
			timer: 0
		};
	},
	computed: {
		dinozId(): number {
			return Number(this.$route.params.id);
		},
		countdown(): string {
			const total = this.secondsLeft;
			const pad = (value: number) => value.toString().padStart(2, '0');
			return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
		},
		/** Mientras trabaja, lo guardado en la mina; fuera, lo que cobró al salir la última vez. */
		loot(): (Pick<MineShiftReport, 'shifts' | 'gold' | 'ingredients' | 'lost'> & { title: string }) | null {
			const mine = this.view?.mine;
			if (!mine) return null;
			if (this.view?.mining) {
				if (mine.shifts === 0) return null;
				return {
					title: 'mine.pending.title',
					shifts: mine.shifts,
					gold: mine.pendingGold,
					ingredients: minePendingIngredients(mine.pendingIngredients),
					lost: 0
				};
			}
			const report = mine.lastReport as MineShiftReport | null | undefined;
			return report ? { ...report, title: 'mine.report.title' } : null;
		},
		skillRows(): { key: string; icon: string; name: string; owned: boolean }[] {
			const owned = new Set(this.view?.gatherTypes ?? []);
			return MINE_SKILLS.map(entry => {
				const row = SKILL_ROWS[entry.gathers[0]];
				return {
					...row,
					name: skillList[entry.skill].name,
					owned: entry.gathers.some(type => owned.has(type))
				};
			});
		}
	},
	async mounted() {
		await this.load();
		this.timer = window.setInterval(() => this.tick(), 1000);
	},
	beforeUnmount() {
		window.clearInterval(this.timer);
	},
	methods: {
		getImgURL,
		ingredientName(ingredientId: number): string {
			return Object.values(ingredientList).find(entry => entry.ingredientId === ingredientId)?.name ?? '';
		},
		async load(config?: AxiosRequestConfig) {
			try {
				this.view = await MineService.getMine(this.dinozId, config);
				this.tick(false);
			} catch (error) {
				errorHandler.handle(error, this.$toast);
			}
		},
		tick(refresh = true) {
			const end = this.view?.mining ? this.view.mine?.shiftEndsAt : null;
			if (!end) {
				this.secondsLeft = 0;
				return;
			}
			this.secondsLeft = Math.max(0, Math.floor((new Date(end).getTime() - Date.now()) / 1000));
			// Al acabar la jornada, el servidor la cobra en la siguiente lectura. Se pide sin la pantalla de carga.
			if (refresh && this.secondsLeft === 0 && !this.busy) {
				this.busy = true;
				void this.load({ silent: true }).finally(() => {
					this.busy = false;
					void this.$refreshGold?.({ silent: true });
				});
			}
		},
		async start(zone: MineZoneKey) {
			const accepted = await this.$confirm({
				message: this.$t('mine.confirm', {
					zone: this.$t(`mine.zone.${zone}`),
					hours: this.view?.rules.shiftHours ?? 24,
					actions: this.view?.rules.actionsPerShift ?? 3
				}),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-exclamation-triangle'
			});
			if (!accepted) return;
			await this.run(() => MineService.startMine(this.dinozId, zone));
		},
		async leave() {
			const accepted = await this.$confirm({
				message: this.$t('mine.shift.confirmLeave'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-exclamation-triangle'
			});
			if (!accepted) return;
			await this.run(() => MineService.leaveMine(this.dinozId));
			void this.$refreshGold?.();
		},
		async run(call: () => Promise<MineView>) {
			this.busy = true;
			try {
				this.view = await call();
				this.tick(false);
			} catch (error) {
				errorHandler.handle(error, this.$toast);
			} finally {
				this.busy = false;
			}
		}
	}
});
</script>

<style scoped lang="scss">
.mine-page {
	display: flex;
	flex-direction: column;
	align-items: center;
}
.mine-card {
	width: 100%;
	max-width: 560px;
	padding: 1rem;
	font-weight: 700;
	text-align: left;
	.place {
		display: block;
		width: 100%;
		max-width: 422px;
		margin: 0 auto 1rem;
		border: 1px solid #fff;
	}
	.intro,
	.line {
		margin: 0.75rem 0;
		line-height: 1.35;
	}
}
.skills {
	margin: 0.75rem 0;
	ul {
		margin: 0.4rem 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0.2rem 0;
		opacity: 0.45;
		&.owned {
			opacity: 1;
		}
		img {
			width: 24px;
			height: 24px;
		}
		.what {
			font-weight: 400;
			font-size: 0.85rem;
		}
	}
}
.zones {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 0.6rem;
	margin-top: 1rem;
}
.zone,
.mine-button {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 0.2rem;
	padding: 0.6rem;
	background: #efb873;
	border: 2px solid #d36f35;
	color: #9e2100;
	font-weight: 700;
	cursor: pointer;
	&:hover:not(:disabled) {
		background: #f8ca82;
	}
	&:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}
	.name {
		font-size: 1rem;
	}
	.requirement {
		font-size: 0.8rem;
	}
	.lock {
		color: #7d1400;
		font-size: 0.75rem;
	}
}
.mine-button {
	width: 100%;
	margin-top: 0.5rem;
}
.report {
	margin-top: 1rem;
	padding: 0.6rem;
	border: 1px solid #d36f35;
	.report-title {
		margin: 0 0 0.4rem;
	}
	.gold,
	li {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	ul {
		margin: 0.3rem 0;
		padding: 0;
		list-style: none;
	}
	li img {
		width: 24px;
		height: 24px;
	}
	.lost {
		color: #7d1400;
		font-size: 0.85rem;
	}
}
.back {
	display: block;
	margin: 1rem auto 0;
	padding: 0.4rem 1rem;
	background: #bc683c;
	border: none;
	color: #fce3bc;
	font-weight: 700;
	cursor: pointer;
}
@media (max-width: 600px) {
	.zones {
		grid-template-columns: 1fr;
	}
}
</style>
