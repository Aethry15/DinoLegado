import { flushPromises, mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { expect, it, vi } from 'vitest';
import ForumTranslatedMessage from '../../src/components/forum/ForumTranslatedMessage.vue';
import { ForumService } from '../../src/services/forum.services';
import ES from '../../src/i18n/locales/ES.json';
import FR from '../../src/i18n/locales/FR.json';
import EN from '../../src/i18n/locales/EN.json';
import DE from '../../src/i18n/locales/DE.json';

vi.mock('../../src/services/forum.services', () => ({ ForumService: { translateMessage: vi.fn() } }));
const mock = vi.mocked(ForumService.translateMessage);
function setup(locale: string) {
	const i18n = createI18n({ legacy: false, locale, messages: { ES, FR, EN, DE } });
	const wrapper = mount(ForumTranslatedMessage, {
		props: { messageId: 7, topicId: 3, content: '**Hola**' },
		global: { plugins: [i18n] }
	});
	return { wrapper, i18n };
}
it.each(['FR', 'ES', 'DE', 'EN'])('switches to %s and back without sending the original text', async lang => {
	const { wrapper } = setup(lang);
	mock.mockResolvedValue({ original: '**Hola**', content: '**Bonjour**' });
	const button = wrapper.get('button');
	expect(
		button.element.compareDocumentPosition(wrapper.get('.forum-post-message').element) &
			Node.DOCUMENT_POSITION_FOLLOWING
	).toBeTruthy();
	expect(button.text()).toBe({ ES, FR, EN, DE }[lang as 'ES'].forum.translation.translate);
	await button.trigger('click');
	await flushPromises();
	expect(mock).toHaveBeenCalledWith(3, 7, lang.toLowerCase());
	expect(wrapper.get('strong').text()).toBe('Bonjour');
	await button.trigger('click');
	expect(wrapper.get('strong').text()).toBe('Hola');
	await button.trigger('click');
	expect(mock).toHaveBeenCalledTimes(1);
	await wrapper.setProps({ content: 'Editado' });
	expect(wrapper.text()).toContain('Editado');
});
it('ignores late replies after language switches and keeps the original on error', async () => {
	const { wrapper, i18n } = setup('FR');
	let finish!: () => void;
	mock.mockImplementationOnce(
		() =>
			new Promise(resolve => {
				finish = () => resolve({ original: '**Hola**', content: 'Ancien' });
			})
	);
	await wrapper.get('button').trigger('click');
	i18n.global.locale.value = 'DE';
	await wrapper.vm.$nextTick();
	finish();
	await flushPromises();
	expect(wrapper.text()).not.toContain('Ancien');
	mock.mockRejectedValueOnce(new Error('offline'));
	await wrapper.get('button').trigger('click');
	await flushPromises();
	expect(wrapper.get('strong').text()).toBe('Hola');
	expect(wrapper.text()).toContain(DE.forum.translation.error);
});

it('polls without blocking the page and reveals the final translation', async () => {
	vi.useFakeTimers();
	try {
		const { wrapper } = setup('FR');
		mock
			.mockResolvedValueOnce({ pending: true, original: '**Hola**', preview: '**Bon...**' })
			.mockResolvedValueOnce({ original: '**Hola**', content: 'Bonjour' });
		await wrapper.get('button').trigger('click');
		await flushPromises();
		expect(wrapper.get('strong').text()).toBe('Bon...');
		expect(wrapper.get('button').attributes('disabled')).toBeDefined();
		await vi.advanceTimersByTimeAsync(2000);
		expect(mock).toHaveBeenLastCalledWith(3, 7, 'fr', true);
		expect(wrapper.text()).toContain('Bonjour');
	} finally {
		vi.useRealTimers();
	}
});
