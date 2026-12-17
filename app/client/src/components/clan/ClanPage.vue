<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/clans/ClanPage.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors on 2026-06-13.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div class="page">
		<figure v-if="homeImageUrl" class="home-image">
			<img :src="homeImageUrl" :alt="$t('clan.homeImage.alt', { name: clanStore.getClan?.name ?? '' })" />
		</figure>
		<ClanPageText :content="page.content" />
	</div>
</template>

<script lang="ts">
import ClanPageText from './ClanPageText';
import { defineComponent } from 'vue';
import type { ClanPage } from '@dinorpg/core/models/clan/clanPage.js';
import { ClanService } from '../../services/clan.service.js';
import { errorHandler } from '../../utils/errorHandler.js';
import { clanStore } from '../../store/clanStore';

export default defineComponent({
	name: 'ClanPage',
	components: { ClanPageText },
	data() {
		return {
			page: {} as ClanPage,
			clanStore: clanStore()
		};
	},
	computed: {
		/** The picture of the clan's home page, shown above its text. */
		homeImageUrl(): string | null {
			const clan = this.clanStore.getClan;
			if (!this.page.home || !clan?.homeImageUpdatedAt) return null;
			return ClanService.clanHomeImageUrl(clan.id, clan.homeImageUpdatedAt);
		}
	},
	methods: {
		async getClanPage() {
			// Without a page number (/clan/:id/page) ClanPages redirects to the home page,
			// which remounts this component: asking the API for /clan/page/NaN would only fail.
			const pageId = Number(this.$route.params.pageId);
			if (!Number.isInteger(pageId) || pageId <= 0) {
				return;
			}
			try {
				this.page = await ClanService.getClanPage(pageId);
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		},
		async deleteClanPage() {
			try {
				await ClanService.deleteClanPage(Number(this.$route.params.pageId), Number(this.$route.params.id));

				this.$router.push({ name: 'Clan', params: { id: Number(this.$route.params.id) } });
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		}
	},
	async created() {
		this.getClanPage();
	}
});
</script>

<style lang="scss" scoped>
.page {
	margin: 10px;
}
.home-image {
	margin: 0 0 10px;
	display: flex;
	justify-content: center;
	img {
		display: block;
		max-width: 100%;
		height: auto;
		border: 2px solid #c88f44;
		border-radius: 4px;
		box-shadow: 0 0 4px rgba(68, 34, 10, 0.6);
		background-color: #f3ca92;
	}
}
</style>
