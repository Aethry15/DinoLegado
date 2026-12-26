<template>
	<dialog ref="panel" class="nickname" aria-labelledby="nickname-title" @cancel.prevent="close" @click.self="close">
		<div class="paper">
			<h3 id="nickname-title">{{ $t('accountPage.nickname.title') }}</h3>
			<p v-if="saved" role="status">{{ $t('accountPage.nickname.saved', { name }) }}</p>
			<p v-else>{{ $t('accountPage.nickname.current', { name }) }}</p>
			<template v-if="locked">
				<p role="status">{{ $t('accountPage.nickname.next', { date: formattedDate }) }}</p>
				<DZButton back @click="close">{{ $t('common.back') }}</DZButton>
			</template>
			<form v-else @submit.prevent="submit">
				<template v-if="!confirming">
					<label for="nick-new">{{ $t('accountPage.nickname.placeholder') }}</label>
					<input
						id="nick-new"
						v-model="candidate"
						maxlength="20"
						autofocus
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						aria-describedby="nick-help"
						@input="error = ''"
					/>
					<p id="nick-help">{{ $t('accountPage.nickname.help') }}</p>
				</template>
				<p v-else class="confirm">{{ $t('accountPage.nickname.confirm', { name: proposed }) }}</p>
				<p v-if="error" class="error" role="alert">{{ $t('accountPage.nickname.' + error) }}</p>
				<div class="actions">
					<DZButton type="submit" :disabled="busy || !proposed || proposed === name">{{
						confirming ? $t('accountPage.nickname.accept') : $t('accountPage.nickname.change')
					}}</DZButton>
					<DZButton :disabled="busy" back @click="confirming ? (confirming = false) : close()">{{
						confirming ? $t('accountPage.nickname.cancel') : $t('common.back')
					}}</DZButton>
				</div>
			</form>
		</div>
	</dialog>
</template>
<script setup lang="ts">
import { isAxiosError } from 'axios';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import DZButton from '../utils/DZButton.vue';
import { type NicknameChange, UserService } from '../../services/user.service';

const props = defineProps<{ name: string; availableAt?: string | null }>();
const emit = defineEmits<{ changed: [value: NicknameChange]; close: [] }>();
const { t, locale } = useI18n();
const panel = ref<HTMLDialogElement>();
onMounted(() => panel.value?.showModal());
function close() {
	if (!busy.value) {
		panel.value?.close();
		emit('close');
	}
}
const candidate = ref('');
const proposed = computed(() => candidate.value.trim().normalize('NFC'));
const confirming = ref(false);
const busy = ref(false);
const saved = ref(false);
const error = ref('');
const next = ref(props.availableAt);
const now = ref(Date.now());
const locked = computed(() => next.value && Date.parse(next.value) > now.value);
const formattedDate = computed(() =>
	next.value ? new Date(next.value).toLocaleString(locale.value, { dateStyle: 'long', timeStyle: 'medium' }) : ''
);
const clock = window.setInterval(() => {
	now.value = Date.now();
}, 1000);
onUnmounted(() => window.clearInterval(clock));

async function submit() {
	if (busy.value || locked.value || !proposed.value || proposed.value === props.name) return;
	error.value = '';
	if (!confirming.value) {
		if (proposed.value.length < 3 || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(proposed.value)) {
			error.value = 'invalid';
			return;
		}
		confirming.value = true;
		return;
	}
	busy.value = true;

	try {
		const result = await UserService.changeNickname(proposed.value);
		next.value = result.availableAt;
		saved.value = true;
		candidate.value = '';
		emit('changed', result);
	} catch (err) {
		const response = isAxiosError(err) ? err.response : undefined;
		if (response?.data?.code === 'cooldown') next.value = response.data.availableAt;
		else if (response?.data?.code === 'taken') error.value = 'taken';
		else error.value = response?.status === 400 ? 'invalid' : 'failed';
	} finally {
		busy.value = false;
		confirming.value = false;
	}
}
</script>

<style scoped>
.nickname {
	padding: 0;
	width: min(430px, calc(100% - 32px));
	background: #edbc82;
	color: #693319;
	border: 2px solid #884523;
	box-shadow:
		0 0 0 2px #f6ce76,
		0 6px 18px #42200a77;
	text-align: center;
	overflow-wrap: anywhere;
	font: inherit;
}
.nickname::backdrop {
	background: rgba(30, 16, 23, 0.58);
}
.paper {
	padding: 5px 5px 16px;
	border: 1px solid #fff1a0;
}
.nickname h3 {
	background: #a45b32;
	color: #fff2aa;
	font-size: 15px;
	font-variant: small-caps;
	line-height: 1.4;
	padding: 5px;
	margin: 0 0 12px;
	text-shadow: 1px 1px #693319;
	border-bottom: 1px solid #f9e592;
}
.nickname p {
	margin: 10px auto;
	max-width: 90%;
	line-height: 1.35;
}
.nickname label,
.nickname strong,
.confirm {
	font-weight: bold;
	color: #813514;
}
.nickname input {
	display: block;
	margin: 6px auto 12px;
	width: 80%;
	box-sizing: border-box;
	background: #a45530;
	border: 1px solid #843b20;
	box-shadow:
		0 0 0 1px #ffed94,
		inset 0 2px 3px #6e321a66;
	color: #fff8c2;
	font: inherit;
	padding: 7px 9px;
}
.nickname input:focus {
	outline: 2px solid #ffee80;
	outline-offset: 1px;
}
.actions {
	display: flex;
	justify-content: center;
	gap: 6px;
	flex-wrap: wrap;
	margin-top: 14px;
}
.error {
	color: #861c10;
	font-weight: bold;
}
</style>
