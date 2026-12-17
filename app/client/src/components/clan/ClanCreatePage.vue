<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/clans/ClanCreatePage.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors on 2026-06-13.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div class="page">
		<h3>{{ editMode ? $t('clan.clanPages.creation.edit') : $t('clan.clanPages.creation.new') }}</h3>
		<div class="box">
			<div class="middle-content">
				<div class="grid">
					<p>{{ $t('common.title') }}</p>
					<DZInput v-model="page.name" />
					<p>{{ $t('clan.clanPages.creation.content') }}</p>
					<ClanPageEditor v-model="page.content" @validity="contentValid = $event" />
					<p>{{ $t('clan.clanPages.creation.public') }}</p>
					<DZCheckbox id="clan-page-public" class="public" v-model="page.public" :disabled="page.home" />
					<template v-if="editMode && page.home">
						<p>{{ $t('clan.homeImage.title') }}</p>
						<div class="home-image-editor">
							<img v-if="homeImageUrl" :src="homeImageUrl" :alt="$t('clan.homeImage.title')" class="preview" />
							<span v-else class="empty">{{ $t('clan.homeImage.none') }}</span>
							<div class="actions">
								<input
									ref="homeImageInput"
									type="file"
									class="file-input"
									accept="image/png,image/jpeg,image/webp,image/gif"
									@change="uploadHomeImage()"
								/>
								<a class="button" :class="{ disabled: uploading }" @click="chooseHomeImage()">{{
									homeImageUrl ? $t('clan.homeImage.change') : $t('clan.homeImage.upload')
								}}</a>
								<a v-if="homeImageUrl" class="button" :class="{ disabled: uploading }" @click="removeHomeImage()">{{
									$t('clan.homeImage.remove')
								}}</a>
							</div>
							<small class="info">{{ $t('clan.homeImage.info', { size: maxSizeMb }) }}</small>
						</div>
					</template>
				</div>
			</div>
		</div>
		<div class="df">
			<a
				class="button"
				:class="{ disabled: !contentValid }"
				:aria-disabled="!contentValid"
				@click="createClanPage()"
				v-if="!editMode"
				>{{ $t('button.create') }}</a
			>
			<a
				class="button"
				:class="{ disabled: !contentValid }"
				:aria-disabled="!contentValid"
				@click="updateClanPage()"
				v-if="editMode"
				>{{ $t('clan.clanPages.creation.action.edit') }}</a
			>
			<a class="button" @click="cancel()">{{ $t('button.cancel') }}</a>
		</div>
	</div>
</template>

<script lang="ts">
import ClanPageEditor from './ClanPageEditor.vue';
import { defineComponent } from 'vue';
import { ClanService } from '../../services/clan.service.js';
import { errorHandler } from '../../utils/errorHandler.js';
import type { ClanPage } from '@dinorpg/core/models/clan/clanPage.js';
import DZInput from '../utils/DZInput.vue';
import DZCheckbox from '../utils/DZCheckbox.vue';
import { CLAN_HOME_IMAGE_MAX_BYTES } from '@dinorpg/core/models/clan/constants.js';
import { clanStore } from '../../store/clanStore';

export default defineComponent({
	name: 'ClanCreatePage',
	components: {
		ClanPageEditor,
		DZInput,
		DZCheckbox
	},
	data() {
		return {
			contentValid: true,
			page: {
				name: '',
				content: '',
				public: false
			} as ClanPage,
			editMode: false as boolean,
			uploading: false as boolean,
			clanStore: clanStore(),
			maxSizeMb: CLAN_HOME_IMAGE_MAX_BYTES / 1_000_000
		};
	},
	computed: {
		homeImageUrl(): string | null {
			const clan = this.clanStore.getClan;
			if (!clan?.homeImageUpdatedAt) return null;
			return ClanService.clanHomeImageUrl(clan.id, clan.homeImageUpdatedAt);
		}
	},
	methods: {
		chooseHomeImage() {
			if (this.uploading) return;
			(this.$refs.homeImageInput as HTMLInputElement | undefined)?.click();
		},
		async uploadHomeImage() {
			const input = this.$refs.homeImageInput as HTMLInputElement | undefined;
			const file = input?.files?.[0];
			if (!input || !file) return;
			if (file.size > CLAN_HOME_IMAGE_MAX_BYTES) {
				this.$toast.open({ message: this.$t('toast.clan.homeImage.tooLarge'), type: 'error' });
				input.value = '';
				return;
			}
			const form = new FormData();
			form.append('image', file);
			this.uploading = true;
			try {
				const { homeImageUpdatedAt } = await ClanService.updateClanHomeImage(Number(this.$route.params.id), form);
				this.clanStore.updateHomeImage(homeImageUpdatedAt);
				this.$toast.open({ message: this.$t('clan.homeImage.saved'), type: 'success' });
			} catch (err) {
				errorHandler.handle(err, this.$toast);
			} finally {
				this.uploading = false;
				input.value = '';
			}
		},
		async removeHomeImage() {
			if (this.uploading) return;
			const res: boolean = await this.$confirm({
				message: this.$t('popup.confirm'),
				header: this.$t('popup.attention'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-trash'
			});
			if (!res) return;
			this.uploading = true;
			try {
				await ClanService.deleteClanHomeImage(Number(this.$route.params.id));
				this.clanStore.updateHomeImage(null);
			} catch (err) {
				errorHandler.handle(err, this.$toast);
			} finally {
				this.uploading = false;
			}
		},
		async createClanPage() {
			if (!this.contentValid) return;
			try {
				const page = await ClanService.createClanPage(
					this.page.name,
					this.page.content,
					this.page.public,
					Number(this.$route.params.id)
				);

				this.$router.push({ name: 'ClanPage', params: { pageId: page.id } });
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		},
		async updateClanPage() {
			if (!this.contentValid) return;
			try {
				await ClanService.updateClanPage(
					Number(this.$route.params.pageId),
					this.page.name,
					this.page.content,
					this.page.public,
					Number(this.$route.params.id)
				);

				this.$router.push({ name: 'ClanPage', params: { pageId: Number(this.$route.params.pageId) } });
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		},
		cancel() {
			if (this.editMode) {
				this.$router.push({ name: 'ClanPage', params: { pageId: Number(this.$route.params.pageId) } });
			} else {
				this.$router.push({ name: 'Clan', params: { id: Number(this.$route.params.id) } });
			}
		}
	},
	async mounted() {
		this.editMode = this.$route.name == 'ClanEditPage';
		if (this.editMode) {
			try {
				this.page = await ClanService.getClanPage(Number(this.$route.params.pageId));
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		}
	}
});
</script>

<style lang="scss" scoped>
.page {
	padding: 10px;
	h3 {
		font-variant-caps: small-caps;
		font-weight: 400;
		color: #e4aa69;
		margin-bottom: 8px;
	}
	.grid {
		display: grid;
		grid-template-columns: 150px minmax(0, 1fr);
		gap: 8px;
		align-items: stretch;
		p {
			grid-column: 1;
			margin: 0;
			height: 100%;
			box-sizing: border-box;
			display: flex;
			align-items: center;
			justify-content: center;
			font-variant: normal;
			font-weight: bold;
			font-size: 8pt;
			color: #ffee92;
			text-align: center;
			background-color: #e4aa69;
			border-radius: 10px;
			-webkit-border-radius: 10px;
		}
		@media (max-width: 539px) {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.home-image-editor {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		color: #710;
		font-size: 9pt;
		.preview {
			max-width: 100%;
			max-height: 200px;
			border: 2px solid #c88f44;
			border-radius: 4px;
			box-shadow: 0 0 4px rgba(68, 34, 10, 0.6);
		}
		.empty {
			font-style: italic;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: 4px;
		}
		.file-input {
			display: none;
		}
		.button.disabled {
			opacity: 0.6;
			pointer-events: none;
		}
		.info {
			font-style: italic;
			font-size: 8pt;
		}
	}
	.df {
		margin-top: 8px;
		gap: 4px;
	}
}
</style>
