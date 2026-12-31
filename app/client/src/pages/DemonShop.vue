<template>
	<div class="demon-shop-page">
		<TitleHeader :title="$t('action.name.demon_shop')" :header="$t('action.name.demon_shop')" />
		<section v-if="inventory" class="demon-shop">
			<header>
				<p v-if="!recoveryOnly && !showSacrificed">{{ $t('demonShop.description') }}</p>
				<p class="balance">
					<img :src="ticketIcon" alt="" width="24" height="24" />
					<strong>{{ $t('demonShop.tickets', { count: $n(inventory.tickets) }) }}</strong>
				</p>
			</header>
			<nav v-if="!recoveryOnly" class="shop-tabs" :aria-label="$t('action.name.demon_shop')">
				<DZButton size="small" :aria-pressed="!showSacrificed" @click="showSacrificed = false">
					{{ $t('demonShop.offersTab') }}
				</DZButton>
				<DZButton size="small" :aria-pressed="showSacrificed" @click="showSacrificed = true">
					{{ $t('demonShop.sacrificedTab') }}
				</DZButton>
			</nav>
			<p v-else class="return-offers">
				<RouterLink
					class="button button--small"
					:to="cemeteryDino ? { name: 'DemonShop', params: { id: cemeteryDino.id } } : { name: 'DemonShopPreview' }"
				>
					<span class="content">{{ $t('demonShop.offersTab') }}</span>
				</RouterLink>
			</p>
			<p v-if="error" role="alert">{{ $t(error) }}</p>
			<p v-if="tradeStatus" role="status">{{ $t(tradeStatus) }}</p>
			<p v-if="invokedId !== null" role="status">
				{{ $t('demonShop.success') }}
				<RouterLink v-if="store.getDinoz(invokedId)" :to="{ name: 'DinozPage', params: { id: invokedId } }">
					{{ $t('demonShop.openDino') }}
				</RouterLink>
			</p>
			<div v-if="showSacrificed">
				<h2>{{ $t('demonShop.sacrificedTab') }}</h2>
				<p v-if="!inventory.sacrificed.length">{{ $t('demonShop.noSacrificed') }}</p>
				<ul v-else class="offers">
					<li v-for="dino in inventory.sacrificed" :key="dino.id">
						<DemonShopDinoCard v-model:expanded-key="expandedCard" :dino="dino" :detail-key="'recover-' + dino.id">
							<template v-if="dino.deletedAt" #note>
								{{ $t('demonShop.deletedIn', { time: timeLeft(dino.deletedAt) }) }}
							</template>
							<template #actions>
								<span class="price" :title="$t('demonShop.tickets', { count: $n(dino.price) })">
									{{ $n(dino.price) }}
									<img :src="ticketIcon" :alt="$t('demonShop.tickets', { count: '' }).trim()" width="18" height="18" />
								</span>
								<DZButton
									size="small"
									:disabled="busy || inventory.tickets < dino.price"
									@click="previewTrade(dino, true)"
								>
									{{ $t('demonShop.recover') }}
								</DZButton>
							</template>
						</DemonShopDinoCard>
					</li>
				</ul>
			</div>
			<div v-else>
				<DemonShopDinoCard
					v-if="inventory.sacrifice"
					v-model:expanded-key="expandedCard"
					:dino="inventory.sacrifice"
					detail-key="sell"
				>
					<template v-if="mustWait" #note>
						{{ $t('demonShop.sacrificeIn', { time: timeLeft(inventory.sacrifice.sacrificeAt) }) }}
					</template>
					<template #actions>
						<span class="price" :title="$t('demonShop.tickets', { count: $n(inventory.sacrifice.price) })">
							{{ $n(inventory.sacrifice.price) }}
							<img :src="ticketIcon" :alt="$t('demonShop.tickets', { count: '' }).trim()" width="18" height="18" />
						</span>
						<DZButton size="small" :disabled="busy || mustWait" @click="previewTrade(inventory.sacrifice, false)">
							{{ $t('demonShop.sacrifice') }}
						</DZButton>
					</template>
				</DemonShopDinoCard>
				<p v-else-if="previewOnly" class="return-offers">
					<RouterLink
						v-if="cemeteryDino"
						class="button button--small"
						:to="{ name: 'DemonShop', params: { id: cemeteryDino.id } }"
					>
						<span class="content">{{ $t('demonShop.enterWith', { name: cemeteryDino.name }) }}</span>
					</RouterLink>
					<span v-else>{{ $t('demonShop.preview') }}</span>
				</p>
				<p v-else>{{ $t('demonShop.unknownPrice') }}</p>
				<h2 class="offers-title">{{ $t('demonShop.offersTab') }}</h2>
				<ul class="offers">
					<li v-for="offer in inventory.offers" :key="offer.id">
						<DemonShopDinoCard v-model:expanded-key="expandedCard" :dino="offer" :detail-key="'offer-' + offer.id">
							<template #actions>
								<span class="price" :title="$t('demonShop.tickets', { count: $n(offer.price) })">
									{{ $n(offer.price) }}
									<img :src="ticketIcon" :alt="$t('demonShop.tickets', { count: '' }).trim()" width="18" height="18" />
								</span>
								<span v-if="offer.invoked">{{ $t('demonShop.invoked') }}</span>
								<DZButton
									v-else-if="!previewOnly"
									size="small"
									:disabled="busy || inventory.tickets < offer.price"
									@click="buy(offer)"
								>
									{{ $t('demonShop.invoke') }}
								</DZButton>
							</template>
						</DemonShopDinoCard>
					</li>
				</ul>
			</div>
		</section>
		<p v-else-if="error" role="alert">{{ $t(error) }}</p>
		<dialog ref="tradeDialog" class="trade-dialog" aria-labelledby="demon-trade-title" @close="pendingTrade = null">
			<template v-if="pendingTrade">
				<h2 id="demon-trade-title">
					{{ $t(pendingTrade.recovering ? 'demonShop.recover' : 'demonShop.sacrifice') }}
				</h2>
				<DemonShopDinoCard :dino="pendingTrade.dino" compact />
				<p>
					{{
						$t(pendingTrade.recovering ? 'demonShop.confirmRecover' : 'demonShop.confirmSacrifice', {
							name: pendingTrade.dino.name,
							count: $n(pendingTrade.dino.price),
							days: DEMON_CEMETERY_DAYS,
							hours: DEMON_SACRIFICE_WAIT_HOURS
						})
					}}
				</p>
				<div class="trade-actions">
					<DZButton autofocus @click="tradeDialog?.close()">{{ $t('button.cancel') }}</DZButton>
					<DZButton @click="submitTrade">{{
						$t(pendingTrade.recovering ? 'demonShop.recover' : 'demonShop.sacrifice')
					}}</DZButton>
				</div>
			</template>
		</dialog>
	</div>
</template>

<script setup lang="ts">
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import {
	DEMON_CEMETERY_DAYS,
	DEMON_SACRIFICE_WAIT_HOURS,
	type DemonShopInventory,
	type DemonShopOffer,
	type DemonShopTrade
} from '@dinorpg/core/models/shop/demonShop.js';
import { isAxiosError } from 'axios';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import ticketIcon from '../assets/item/item_demon_ticket.webp';
import DemonShopDinoCard from '../components/dinoz/DemonShopDinoCard.vue';
import DZButton from '../components/utils/DZButton.vue';
import TitleHeader from '../components/utils/TitleHeader.vue';
import { ShopService } from '../services/shop.service.js';
import { dinozStore } from '../store/dinozStore.js';
import { confirm } from '../utils/confirmPlugin.js';

const route = useRoute();
const router = useRouter();
const store = dinozStore();
const { t } = useI18n();
const inventory = ref<DemonShopInventory>();
const expandedCard = ref<string | null>(null);
const invokedId = ref<number | null>(null);
const busy = ref(false);
const error = ref('');
const tradeStatus = ref('');
const showSacrificed = ref(false);
const previewOnly = computed(() => route.name === 'DemonShopPreview');
const recoveryOnly = computed(() => route.name === 'DemonShopSacrificed');
const cemeteryDino = computed(() =>
	store.getDinozList.find(dino => dino.placeId === PlaceEnum.CIMETIERE && dino.life > 0 && dino.state === null)
);

const now = ref(Date.now());
const clock = window.setInterval(() => (now.value = Date.now()), 1000);
onBeforeUnmount(() => window.clearInterval(clock));
const mustWait = computed(() => Date.parse(inventory.value?.sacrifice?.sacrificeAt ?? '') > now.value);

function timeLeft(until = ''): string {
	const seconds = Math.max(0, Math.floor((Date.parse(until) - now.value) / 1000));
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);
	const days = Math.floor(hours / 24);
	if (days > 0) return t('clanBattle.time.days', { days, hours: hours % 24 });
	if (hours > 0) return t('clanBattle.time.hours', { hours, minutes: minutes % 60 });
	return t('clanBattle.time.minutes', { minutes, seconds: seconds % 60 });
}

const tradeDialog = ref<HTMLDialogElement>();
const pendingTrade = ref<{ dino: DemonShopTrade; recovering: boolean; path: string } | null>(null);

async function previewTrade(dino: DemonShopTrade, recovering: boolean) {
	if (busy.value || pendingTrade.value) return;
	pendingTrade.value = { dino, recovering, path: route.path };
	await nextTick();
	if (pendingTrade.value?.path === route.path) tradeDialog.value?.showModal();
}

function submitTrade() {
	const selected = pendingTrade.value;
	tradeDialog.value?.close();
	if (selected?.path === route.path) void trade(selected.dino, selected.recovering);
}

function showError(cause: unknown) {
	const code = isAxiosError<{ code?: string }>(cause) ? cause.response?.data?.code : undefined;
	switch (code) {
		case 'demonShop.unavailable':
		case 'demonShop.offerExpired':
		case 'demonShop.insufficientTickets':
		case 'demonShop.ticketCapacity':
		case 'demonShop.unknownPrice':
		case 'demonShop.cannotSacrifice':
		case 'demonShop.sacrificeWait':
		case 'demonShop.tradeChanged':
			error.value = code;
			break;
		case 'tooManyActiveDinoz':
			error.value = 'demonShop.capacity';
			break;
		default:
			error.value = 'demonShop.loadFailed';
	}
}

async function load(id?: number) {
	const path = route.path;
	try {
		const current =
			id || previewOnly.value
				? await ShopService.getDemonShop(id)
				: {
						...(await ShopService.getSacrificedDinoz()),
						day: '',
						offers: [],
						sacrifice: null
					};
		if (route.path === path) inventory.value = current;
	} catch (cause) {
		if (route.path === path) showError(cause);
	}
}

async function trade(dino: DemonShopTrade, recovering: boolean) {
	if (busy.value) return;
	const path = route.path;
	busy.value = true;
	error.value = '';
	tradeStatus.value = '';
	invokedId.value = null;
	try {
		if (recovering) {
			await ShopService.recoverDinoz(dino);
			await load(Number(route.params.id) || undefined);
		} else {
			await ShopService.sacrificeDinoz(dino);
			store.removeDinoz(dino.id);
			if (route.path === path) await router.replace({ name: 'DemonShopSacrificed' });
		}
		tradeStatus.value = recovering ? 'demonShop.recovered' : 'demonShop.sold';
		await store.refreshDinozMenu(undefined, { force: true });
	} catch (cause) {
		if (cause !== false && route.path === path) {
			showError(cause);
			await load(Number(route.params.id) || undefined);
		}
	} finally {
		busy.value = false;
	}
}

async function buy(offer: DemonShopOffer) {
	if (busy.value || previewOnly.value || !route.params.id) return;
	const id = Number(route.params.id);
	busy.value = true;
	error.value = '';
	invokedId.value = null;
	try {
		const accepted = await confirm({
			message: t('demonShop.confirm', { count: offer.price }),
			header: t('action.name.demon_shop'),
			acceptLabel: t('popup.accept'),
			rejectLabel: t('popup.reject')
		});
		if (!accepted || Number(route.params.id) !== id) return;
		const result = await ShopService.invokeDemon(id, offer.id);
		if (Number(route.params.id) !== id) return;
		invokedId.value = result.dinozId;
		if (inventory.value) {
			offer.invoked = true;
			inventory.value.tickets -= offer.price;
		}
		await Promise.allSettled([load(id), store.refreshDinozMenu(undefined, { force: true })]);
	} catch (cause) {
		if (cause === false || Number(route.params.id) !== id) return;
		showError(cause);
		await load(id);
	} finally {
		busy.value = false;
	}
}

watch(
	() => route.path,
	() => {
		tradeDialog.value?.close();
		pendingTrade.value = null;
		inventory.value = undefined;
		expandedCard.value = null;
		invokedId.value = null;
		error.value = '';
		tradeStatus.value = '';
		showSacrificed.value = recoveryOnly.value;
		void load(Number(route.params.id) || undefined);
	},
	{ immediate: true }
);
</script>

<style scoped>
.demon-shop {
	margin-top: 16px;
}
.return-offers {
	margin: 8px 0;
}
.return-offers .button {
	color: #ffeb7a;
	text-decoration: none;
}
.demon-shop-page :deep(.section) {
	background-size: 100% 20px;
}
.demon-shop :deep(.actions .button) {
	width: 104px;
	padding-inline: 4px;
	background-size: 100% 100%;
}
.demon-shop header p {
	margin: 0;
}
.demon-shop header p:first-child:not(.balance) {
	background: #b86a3e;
	color: #fff1c7;
	padding: 9px 12px;
	margin-bottom: 8px;
}
.demon-shop header {
	display: flex;
	flex-direction: column;
	align-items: stretch;
}
.balance,
.price {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 5px;
	color: #ffefaa;
	font-weight: bold;
}
.price {
	white-space: nowrap;
	background: #943e28;
	min-width: 94px;
	border-radius: 12px;
	padding: 2px 4px;
}
.balance {
	background: #934129;
	padding: 5px 9px;
	justify-content: flex-end;
}
.balance img,
.price img {
	object-fit: contain;
}
.offers {
	padding: 0;
	list-style: none;
	margin: 0;
}
.shop-tabs {
	display: flex;
	flex-wrap: wrap;
	gap: 5px;
	padding: 4px 6px;
	background: #b86a3e;
}
.shop-tabs :deep(button) {
	background: none;
	width: auto;
	min-width: 90px;
	padding: 3px 10px;
}
.shop-tabs [aria-pressed='true'] {
	background: #923d28;
	border: 1px solid #ffdf9d;
	color: white;
}
.demon-shop h2 {
	font-variant: small-caps;
	font-size: 17px;
	color: #ffebad;
	background: #b86a3e;
	padding: 3px 9px;
	margin: 20px 0 0;
}
.trade-dialog {
	width: min(27rem, calc(100% - 2rem));
	max-height: calc(100% - 2rem);
	padding: 0.95rem;
	border: 2px solid #925322;
	border-radius: 0;
	box-shadow:
		inset 0 0 0 2px #f4d293,
		0 8px 30px #3d1d1680;
	color: #612e17;
	background: #f7d79f;
}
.trade-dialog::backdrop {
	background: #352016a6;
}
.trade-dialog h2 {
	margin: 0 0 0.7rem;
	font-size: 1.18rem;
}
.trade-actions {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: 0.55rem;
}
</style>
