// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { nextTick } from 'vue';
import { encodeClanContent, readClanContent } from '@dinorpg/core/models/clan/pageDocument.js';
import Editor from '../../src/components/clan/ClanPageEditor.vue';
import { extractBlocks } from '../../src/components/clan/clanEditable';
import { richTextEditorEmoteButtons as groups } from '../../src/components/richTextEditor/RichTextEditorConfig';
import ES from '../../src/i18n/locales/ES.json';
describe('clan guide editing', () => {
	it('provides a local image for every selectable forum icon', () => {
		for (const group of groups)
			for (const key of Object.values(group.emoteEnum)) expect(group.iconEnum[key], key).toBeTruthy();
	});
	it('keeps inline photos and all forum icon families across edits', async () => {
		const runs = [
			{ text: 'Inicio' },
			{ text: '', photo: 'data:image/webp;base64,UklGRg==' },
			...groups.map((g, i) => ({ text: '', icon: i + ':' + Object.values(g.emoteEnum)[0] })),
			{ text: 'Fin' }
		];
		const modelValue = encodeClanContent([{ runs }]);
		const w = mount(Editor, {
			attachTo: document.body,
			props: { modelValue },
			global: { plugins: [createI18n({ legacy: false, locale: 'ES', messages: { ES } })] }
		});
		await nextTick();
		const sheet = w.get('.sheet').element as HTMLElement;
		expect(sheet.querySelectorAll('img')).toHaveLength(8);
		expect(extractBlocks(sheet)).toEqual([{ runs }]);
		await w.get('[aria-expanded]').trigger('click');
		expect(w.findAll('.palette >button')).toHaveLength(7);
		await w.findAll('.palette >button')[3].trigger('click');
		await w.get('.choices button').trigger('click');
		const change = w.emitted('update:modelValue')!.at(-1)![0] as string;
		expect(
			readClanContent(change)
				.flatMap(b => b.runs)
				.filter(r => r.icon)
		).toHaveLength(8);
		w.unmount();
	});
});
