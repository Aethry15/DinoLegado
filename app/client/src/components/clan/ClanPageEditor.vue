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
			<input ref="fileInput" hidden type="file" accept="image/jpeg,image/png,image/webp,image/gif" @change="upload" />
			<button
				type="button"
				@mousedown.prevent
				:disabled="busy || photos >= clanPhotoLimit"
				@click="
					remember();
					fileInput?.click();
				"
			>
				{{ label('photo') }} ({{ photos }}/{{ clanPhotoLimit }})
			</button>
			<button
				type="button"
				@mousedown.prevent
				:aria-expanded="icons"
				@click="
					remember();
					icons = !icons;
				"
			>
				{{ label('icons') }}
			</button>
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
		<section v-if="icons" class="tools palette" :aria-label="label('icons')">
			<button
				v-for="(group, i) in groups"
				:key="i"
				type="button"
				@mousedown.prevent
				:aria-pressed="i === tab"
				@click="tab = i"
			>
				<img :src="group.icon" :alt="label('icons') + ' ' + (i + 1)" />
			</button>
			<div class="choices">
				<button
					v-for="key in Object.values(groups[tab].emoteEnum)"
					:key="key"
					type="button"
					@mousedown.prevent
					:title="key"
					@click="insertMedia(undefined, tab + ':' + key)"
				>
					<img :src="groups[tab].iconEnum[key]" :alt="key" />
				</button>
			</div>
		</section>
		<small v-if="busy" role="status">{{ label('compress') }}</small>
		<small v-if="photoError" role="alert">{{ label('photoError') }}</small>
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
			:contenteditable="!busy"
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
	clanPhotoLimit,
	clanPhotoSize,
	isClanPhoto,
	clanLink,
	readClanContent,
	encodeClanContent,
	validClanContent,
	clanText
} from '@dinorpg/core/models/clan/pageDocument.js';
import { richTextEditorEmoteButtons as groups } from '../richTextEditor/RichTextEditorConfig';
import ClanPageText, { guideMedia, renderBlocks } from './ClanPageText';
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
const fileInput = ref<HTMLInputElement>(),
	photos = ref(0),
	busy = ref(false),
	photoError = ref(false),
	icons = ref(false),
	tab = ref(0);

function insertMedia(photo?: string, icon?: string) {
	const media = guideMedia(photo, icon);
	if (!media || !surface.value) return;
	const temp = document.createElement('div');
	render(media, temp);
	const node = temp.firstChild!;
	const sel = restore(),
		range = sel.getRangeAt(0);
	range.deleteContents();
	range.insertNode(node);
	range.setStartAfter(node);
	range.collapse(true);
	sel.removeAllRanges();
	sel.addRange(range);
	icons.value = false;
	sync();
}

async function upload() {
	const input = fileInput.value!,
		file = input.files?.[0];
	input.value = '';
	if (!file || busy.value || photos.value >= clanPhotoLimit) return;
	photoError.value = false;
	busy.value = true;
	emit('validity', false);
	const url = URL.createObjectURL(file);
	try {
		if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10485760)
			throw new Error();
		const img = new Image();
		img.src = url;
		await img.decode();
		if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 32000000) throw new Error();
		const canvas = document.createElement('canvas');
		let scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
		for (let i = 0; i < 9; i++) {
			canvas.width = Math.max(1, Math.floor(img.naturalWidth * scale));
			canvas.height = Math.max(1, Math.floor(img.naturalHeight * scale));
			const ctx = canvas.getContext('2d')!;
			ctx.fillStyle = '#fff';
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
			const quality = i === 0 ? 0.9 : 0.8;
			let data = canvas.toDataURL('image/webp', quality);
			if (!data.startsWith('data:image/webp;')) data = canvas.toDataURL('image/jpeg', quality);
			if (data.length <= clanPhotoSize && isClanPhoto(data)) {
				busy.value = false;
				await nextTick();
				insertMedia(data);
				return;
			}
			scale *= 0.82;
		}
		throw new Error();
	} catch {
		photoError.value = true;
	} finally {
		URL.revokeObjectURL(url);
		busy.value = false;
		emit('validity', valid.value);
	}
}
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
		photos.value = el.querySelectorAll('[data-clan-photo]').length;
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
	photos.value = surface.value!.querySelectorAll('[data-clan-photo]').length;
	const blocks = extractBlocks(surface.value!);
	const value = encodeClanContent(blocks);
	count.value = clanText(blocks).length;
	valid.value = validClanContent(value);
	emit('validity', valid.value && !busy.value);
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
.palette button {
	width: 34px;
	height: 34px;
	padding: 3px;
	display: grid;
	place-items: center;
}
.palette img {
	max-width: 23px;
	max-height: 23px;
}
.choices {
	display: flex;
	flex-wrap: wrap;
	gap: 3px;
	width: 100%;
	max-height: 165px;
	overflow: auto;
	border-top: 1px solid #ffedc2;
	padding-top: 5px;
}
.tools button:disabled {
	cursor: default;
	opacity: 0.65;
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
