<template>
	<div v-if="content" class="forum-translation">
		<button type="button" :disabled="loading" @click="toggle">
			{{ $t('forum.translation.' + (loading ? 'loading' : show ? 'original' : 'translate')) }}
		</button>
		<span role="status">{{ status ? $t('forum.translation.' + status) : '' }}</span>
	</div>
	<div
		class="forum-post-message"
		:lang="show ? target : undefined"
		v-html="richFormatText(show ? translated : preview || content)"
	></div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ForumService } from '../../services/forum.services';
import { richFormatText } from '../../utils/richFormatText';

const props = defineProps<{ topicId: number; messageId: number; content: string }>();
const { locale } = useI18n();
const target = computed(() => locale.value.toLowerCase().split('-')[0] ?? 'es');
const loading = ref(false),
	show = ref(false),
	translated = ref(''),
	preview = ref(''),
	status = ref('');
let version = 0;
onBeforeUnmount(() => {
	version++;
});
watch([target, () => props.content, () => props.topicId, () => props.messageId], () => {
	version++;
	loading.value = show.value = false;
	preview.value = translated.value = status.value = '';
});
async function toggle() {
	if (loading.value) return;
	if (translated.value) {
		show.value = !show.value;
		status.value = show.value ? 'automatic' : '';
		return;
	}
	const current = version;
	loading.value = true;
	status.value = '';
	try {
		const deadline = Date.now() + 310000;
		let response = await ForumService.translateMessage(props.topicId, props.messageId, target.value);
		while ('pending' in response) {
			if (current !== version) return;
			if (response.original === props.content && response.preview) preview.value = response.preview;
			if (Date.now() > deadline) throw new Error('Translation timeout');
			await new Promise(resolve => setTimeout(resolve, 2000));
			if (current !== version) return;
			response = await ForumService.translateMessage(props.topicId, props.messageId, target.value, true);
		}
		if (current !== version) return;
		if (response.original !== props.content || !response.content) throw new Error('Stale message');
		if (response.content === props.content) {
			status.value = 'unchanged';
			return;
		}
		translated.value = response.content;
		show.value = true;
		status.value = 'automatic';
	} catch {
		if (current === version) status.value = 'error';
	} finally {
		if (current === version) {
			preview.value = '';
			loading.value = false;
		}
	}
}
</script>

<style scoped>
.forum-translation {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 4px 9px;
	margin-bottom: 8px;
	font-size: 12px;
	color: #703519;
}
button {
	background: #fff0cb;
	border: 1px solid #aa622d;
	border-radius: 4px;
	box-shadow: inset 0 1px #fff9e6;
	color: #812f12;
	font: inherit;
	font-weight: bold;
	padding: 5px 9px;
	cursor: pointer;
}
button:hover,
button:focus-visible {
	background: #ffda8b;
}
button:disabled {
	cursor: wait;
}
</style>
