<template>
	<div class="clan-editor">
		<div class="tools" role="group" :aria-label="$t('clan.clanPages.creation.content')">
			<button
				v-for="(command, key) in commands"
				:key="key"
				type="button"
				:title="label(key)"
				:aria-label="label(key)"
				@mousedown.prevent
				@click="apply(command)"
			>
				<strong v-if="key === 'b'">B</strong><em v-else-if="key === 'i'">I</em><u v-else-if="key === 'u'">U</u
				><span v-else>{{ label(key) }}</span>
			</button>
			<input
				type="color"
				:aria-label="label('color')"
				:title="label('color')"
				value="#873412"
				@change="apply('foreColor', ($event.target as HTMLInputElement).value)"
			/>
			<button type="button" @mousedown.prevent @click="showLink">{{ label('link') }}</button>
			<button type="button" @mousedown.prevent @click="apply('unlink')">{{ label('unlink') }}</button>
			<button
				type="button"
				@click="
					preview = !preview;
					linkOpen = false;
				"
				:aria-pressed="preview"
			>
				{{ label('preview') }}
			</button>
		</div>
		<div v-if="linkOpen" class="tools" @keydown.esc.prevent="closeLink">
			<input
				ref="addressInput"
				v-model="address"
				type="url"
				aria-label="URL"
				maxlength="2048"
				placeholder="https://…"
				@keydown.enter.prevent="insertLink"
			/>
			<button type="button" @click="insertLink">{{ label('insert') }}</button
			><button type="button" @click="closeLink">{{ $t('button.cancel') }}</button>
			<span v-if="invalid" role="alert">{{ label('invalid') }}</span>
		</div>
		<div
			ref="surface"
			class="sheet"
			contenteditable="true"
			role="textbox"
			aria-multiline="true"
			:aria-label="$t('clan.clanPages.creation.content')"
			@input="sync"
			@keyup="remember"
			@mouseup="remember"
			@blur="remember"
			@paste.prevent="paste"
			@drop.prevent
			@dragover.prevent
			@dragstart.prevent
			@click.prevent
			@auxclick.prevent
			@beforeinput="beforeInput"
		></div>
		<small>{{ count }} / 5000</small> <span v-if="!valid" role="alert">{{ label('limit') }}</span>
		<div v-if="preview && valid" class="sheet preview"><ClanPageText :content="modelValue" /></div>
	</div>
</template>
<script setup lang="ts">
import { ref, nextTick, watch, h, render } from 'vue';
import { useI18n } from 'vue-i18n';
import {
	clanLink,
	readClanContent,
	encodeClanContent,
	validClanContent,
	clanText
} from '@dinorpg/core/models/clan/pageDocument.js';
import ClanPageText, { renderBlocks } from './ClanPageText';
import { extractBlocks } from './clanEditable';
const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: string]; validity: [ok: boolean] }>();
const { t } = useI18n();
const label = (key: string) => t('clan.clanPages.format.' + key);
const commands = {
	b: 'bold',
	i: 'italic',
	u: 'underline',
	center: 'justifyCenter',
	left: 'justifyLeft',
	clear: 'removeFormat'
};
const surface = ref<HTMLElement>(),
	addressInput = ref<HTMLInputElement>();
const address = ref(''),
	invalid = ref(false),
	preview = ref(false),
	linkOpen = ref(false),
	valid = ref(true),
	count = ref(0);
let saved: Range | undefined, last: string | undefined;
watch(
	[surface, () => props.modelValue],
	([el, value]) => {
		if (!el || value === last) return;
		const blocks = readClanContent(value || '');
		const temp = document.createElement('div');
		render(h('div', renderBlocks(blocks)), temp);
		el.replaceChildren(...Array.from(temp.firstElementChild!.childNodes));
		count.value = clanText(blocks).length;
		last = value;
		saved = undefined;
		valid.value = true;
		emit('validity', true);
	},
	{ flush: 'post' }
);
function remember() {
	const sel = window.getSelection();
	if (sel?.rangeCount && surface.value?.contains(sel.getRangeAt(0).commonAncestorContainer))
		saved = sel.getRangeAt(0).cloneRange();
}
function restore() {
	const el = surface.value!;
	const sel = window.getSelection()!;
	el.focus();
	if (saved && el.contains(saved.commonAncestorContainer)) {
		sel.removeAllRanges();
		sel.addRange(saved);
	} else if (!sel.rangeCount || !el.contains(sel.anchorNode)) sel.collapse(el, el.childNodes.length);
	return sel;
}
function sync() {
	const blocks = extractBlocks(surface.value!);
	const value = encodeClanContent(blocks);
	count.value = clanText(blocks).length;
	valid.value = validClanContent(value);
	emit('validity', valid.value);
	if (valid.value) {
		last = value;
		emit('update:modelValue', value);
	}
	remember();
}
function apply(command: string, value = '') {
	restore();
	document.execCommand(command, false, value);
	sync();
}
function beforeInput(e: InputEvent) {
	if (e.dataTransfer || ['insertFromDrop', 'insertFromPaste', 'insertHTML', 'insertLink'].includes(e.inputType))
		e.preventDefault();
}
function paste(e: ClipboardEvent) {
	const text = e.clipboardData?.getData('text/plain');
	if (text) document.execCommand('insertText', false, text);
}
function showLink() {
	remember();
	address.value = '';
	invalid.value = false;
	linkOpen.value = true;
	nextTick(() => addressInput.value?.focus());
}
function closeLink() {
	linkOpen.value = false;
	restore();
}
function insertLink() {
	const url = clanLink(address.value.trim());
	if (!url) {
		invalid.value = true;
		return;
	}
	const sel = restore();
	if (sel.isCollapsed) {
		const a = document.createElement('a');
		a.href = url;
		a.textContent = url;
		const range = sel.getRangeAt(0);
		range.insertNode(a);
		range.setStartAfter(a);
		range.collapse(true);
		sel.removeAllRanges();
		sel.addRange(range);
	} else document.execCommand('createLink', false, url);
	linkOpen.value = false;
	sync();
}
</script>
<style scoped>
.clan-editor {
	min-width: 0;
	width: 100%;
	color: #583019;
}
.tools {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	align-items: center;
	padding: 6px;
	background: #b96a3c;
	border: 1px solid #894524;
	border-radius: 5px;
	margin-bottom: 4px;
}
.tools button,
.tools input {
	box-sizing: border-box;
	min-height: 30px;
	min-width: 30px;
	border: 1px solid #854020;
	border-radius: 4px;
	background: #ffedc2;
	color: #692b0e;
	padding: 3px 7px;
	cursor: pointer;
	font: inherit;
}
.tools input[type='url'] {
	flex: 1;
	cursor: text;
	background: white;
}
.tools input[type='color'] {
	width: 36px;
	padding: 2px;
}
.tools button:hover,
.tools button[aria-pressed='true'] {
	background: #ffe07b;
}
.sheet {
	padding: 10px;
	border: 1px solid #a55a2e;
	background: #fff8e5;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
	text-align: left;
	min-height: 130px;
	max-height: 460px;
	overflow: auto;
}
.sheet:focus {
	outline: 2px solid #75431d;
}
.preview {
	background: #f9daa2;
	min-height: 50px;
	margin-top: 5px;
}
[role='alert'] {
	color: #891414;
	background: #fff2cd;
	padding: 3px;
}
</style>
