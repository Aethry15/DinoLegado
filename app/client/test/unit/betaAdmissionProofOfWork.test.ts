import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { createMemoryHistory, createRouter } from 'vue-router';

import BetaAdmissionForm from '../../src/components/tools/BetaAdmissionForm.vue';
import es from '../../src/i18n/locales/ES.json';

enableAutoUnmount(afterEach);

async function sha256Hex(text: string) {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

const salt = 'd'.repeat(24) + '?expires=9999999999999';
const endpoints = vi.fn<typeof fetch>();

beforeEach(async () => {
	document.head.querySelectorAll('script').forEach(script => script.remove());
	const puzzle = {
		algorithm: 'SHA-256',
		challenge: await sha256Hex(salt + 777),
		salt,
		signature: 'e'.repeat(64),
		maxNumber: 1_000
	};
	endpoints.mockReset().mockImplementation(async input => {
		const url = String(input);
		if (url.startsWith('/api/admission/documents'))
			return Response.json({
				id: 'docs',
				termsVersion: 't',
				privacyVersion: 'p',
				betaVersion: 'b',
				terms: 'T',
				privacy: 'P',
				beta: 'B',
				proofOfWork: true,
				minimumAge: 18
			});
		if (url === '/api/admission/challenge') return Response.json(puzzle);
		return Response.json({ handle: 'h'.repeat(43) });
	});
	vi.stubGlobal('fetch', endpoints);
});

async function readyForm() {
	const page = { template: '<div />' };
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{ path: '/rules', name: 'RulesPage', component: page },
			{ path: '/legal', name: 'LegalNoticesPage', component: page },
			{ path: '/:any(.*)*', component: page }
		]
	});
	const form = mount(BetaAdmissionForm, {
		global: { plugins: [router, createI18n({ locale: 'ES', messages: { ES: es } })] }
	});
	await flushPromises();
	await vi.waitFor(() => expect(form.text()).toContain('Comprobación completada'));
	expect(document.querySelector('script[src*="cloudflare"]')).toBeNull();
	expect(endpoints.mock.calls.some(([url]) => String(url).includes('cloudflare'))).toBe(false);

	await form.find('input[autocomplete="username"]').setValue('jugador');
	await form.find('input[type="email"]').setValue('jugador@example.test');
	await form.find('input[type="password"]').setValue('Sintetica-734');
	for (const box of form.findAll('input[type="checkbox"]')) await box.setValue(true);
	return form;
}

it('solves the game own puzzle and never loads Cloudflare in the registration form', async () => {
	const form = await readyForm();
	await form.find('form').trigger('submit');
	await flushPromises();

	const sent = endpoints.mock.calls.find(([url]) => url === '/api/admission/request');
	const body = JSON.parse(String(sent![1]!.body));
	expect(JSON.parse(atob(body.challenge))).toMatchObject({ number: 777, salt, signature: 'e'.repeat(64) });
});

it('counts down the server delay and permits a new request at zero', async () => {
	const form = await readyForm();
	vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
	try {
		endpoints.mockResolvedValueOnce(
			Response.json({ code: 'admissionWait' }, { status: 429, headers: { 'Retry-After': '62' } })
		);
		await form.find('form').trigger('submit');
		await flushPromises();
		expect(form.get('[role="timer"]').text()).toContain('01:02');
		expect(form.get('button[type="submit"]').attributes('disabled')).toBeDefined();
		await vi.advanceTimersByTimeAsync(61000);
		expect(form.get('[role="timer"]').text()).toContain('00:01');
		await vi.advanceTimersByTimeAsync(1000);
		expect(form.find('[role="timer"]').exists()).toBe(false);
		expect(vi.getTimerCount()).toBe(0);
	} finally {
		vi.useRealTimers();
	}
});
