<template>
	<TopBar />
	<BioshaBanner v-if="player.isLogged" />
	<WandDuelBanner v-if="player.isLogged" />
	<ClanWarBanner v-if="player.isLogged" />
	<Spinner />
	<HundredAccountsGift />
	<div id="dynamic">
		<LeftUserMenu />
		<AuthMenu />
		<UserMenu />
		<Messaging />
	</div>
	<RouterView />
	<Footer />
	<Toast />
	<PocketGuide />
</template>

<script lang="ts">
import { defineComponent } from 'vue';

import HundredAccountsGift from './components/modal/HundredAccountsGift.vue';
import TopBar from './components/tools/TopBar.vue';
import BioshaBanner from './components/biosha/BioshaBanner.vue';
import WandDuelBanner from './components/wandDuel/WandDuelBanner.vue';
import ClanWarBanner from './components/clan/ClanWarBanner.vue';
import Footer from './components/common/Footer.vue';
import AuthMenu from './components/tools/AuthMenu.vue';
import UserMenu from './components/tools/UserMenu.vue';
import LeftUserMenu from './components/tools/LeftUserMenu.vue';
import Toast from './components/utils/Toast.vue';
import Messaging from './components/modal/Messaging.vue';
import Spinner from './components/utils/Spinner.vue';
import PocketGuide from './components/pocketGuide/PocketGuide.vue';
import { userStore } from './store/userStore';

export default defineComponent({
	name: 'App',
	components: {
		TopBar,
		BioshaBanner,
		WandDuelBanner,
		ClanWarBanner,
		HundredAccountsGift,
		LeftUserMenu,
		AuthMenu,
		UserMenu,
		Messaging,
		Footer,
		Toast,
		Spinner,
		PocketGuide
	},
	setup() {
		return { player: userStore() };
	},
	mounted() {
		const authToast = sessionStorage.getItem('authToast');
		if (authToast) {
			sessionStorage.removeItem('authToast');
			try {
				const { message, type = 'success' } = JSON.parse(authToast);
				if (type === 'success') {
					this.$toast.success(message);
				} else {
					this.$toast.open({ message, type });
				}
			} catch {
				// ignore
			}
		}
	}
});
</script>

<style lang="scss" scoped>
#dynamic {
	display: flex;
	justify-content: center;
	width: 100%;
	align-items: center;
	position: absolute;
	flex-direction: column;
	gap: 74px;
}
</style>
