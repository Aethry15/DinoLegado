<template>
	<div class="biosha-ranking">
		<template v-if="state?.event">
			<div class="biosha-ranking__boss">
				<img :src="portrait" :alt="t('biosha.portrait')" width="96" height="96" />
				<BioshaLife :event="state.event" />
			</div>
			<p>{{ t('biosha.fighters', { count: state.event.fighters }) }}</p>
			<BioshaBoard :ranking="state.ranking" :player="state.player" />
			<BioshaPrizes />
		</template>
		<DZDisclaimer v-else-if="loaded" round content="biosha.notStarted" />
	</div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useToast } from 'vue-toast-notification';

import portrait from '../../assets/biosha/portrait.webp';
import { useBiosha } from '../../utils/biosha/useBiosha';
import { errorHandler } from '../../utils/errorHandler';
import BioshaBoard from '../biosha/BioshaBoard.vue';
import BioshaLife from '../biosha/BioshaLife.vue';
import BioshaPrizes from '../biosha/BioshaPrizes.vue';
import DZDisclaimer from '../utils/DZDisclaimer.vue';

const { t } = useI18n({ useScope: 'global' });
const toast = useToast();
const { state, loaded } = useBiosha(error => errorHandler.handle(error, toast));
</script>

<style lang="scss" scoped>
.biosha-ranking {
	margin: 5px;
}
.biosha-ranking__boss {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 10px;
	border: 3px solid #7a4528;
	border-radius: 10px;
	background: #5b2c18;

	img {
		flex: none;
		border: 2px solid #fce3bc;
		border-radius: 6px;
	}
}
@media (max-width: 420px) {
	.biosha-ranking__boss img {
		width: 64px;
		height: 64px;
	}
}
</style>
