<template>
	<section class="beta-admission" :class="{ 'official-admission': official }">
		<p v-if="remaining" class="retry-wait" role="timer">{{ t('betaAdmission.retryWait', { time: countdown }) }}</p>
		<p v-if="message" role="status">{{ t(message) }}</p>
		<div
			v-if="
				needsChallenge &&
				((!official && step === 'documents') || step === 'requirements' || (step === 'code' && handle))
			"
			ref="challengeBox"
		>
			<p v-if="docs?.proofOfWork" class="beta-admission__check" role="status">
				{{ t(challenge ? 'betaAdmission.verifiedHuman' : 'betaAdmission.verifyingHuman') }}
			</p>
		</div>
		<form v-if="step === 'documents' && docs" @submit.prevent="continueRegistration">
			<label v-if="docs.invitationRequired">
				{{ t('betaAdmission.invitationCode') }}
				<input
					v-model.trim="invitationCode"
					autocomplete="off"
					autocapitalize="off"
					:spellcheck="false"
					maxlength="36"
					required
				/>
			</label>
			<label
				>{{ t('topBar.authMenu.name')
				}}<input v-model="name" autocomplete="username" minlength="3" maxlength="20" required
			/></label>
			<label
				>{{ t('accountIdentity.email') }}<input v-model="email" type="email" autocomplete="email" required
			/></label>
			<label
				>{{ t('topBar.authMenu.password')
				}}<input v-model="password" type="password" autocomplete="new-password" minlength="6" required
			/></label>
			<label v-if="official">
				<input v-model="acceptPrivacy" type="checkbox" required />
				<i18n-t keypath="betaAdmission.acceptPrivacyLinked" tag="span" scope="global">
					<template #policy>
						<RouterLink :to="{ name: 'LegalNoticesPage' }" target="_blank" rel="noopener">
							{{ t('betaAdmission.privacyPolicy') }}
						</RouterLink>
					</template>
				</i18n-t>
			</label>
			<fieldset v-else>
				<legend>{{ t('betaAdmission.documents') }}</legend>
				<label v-if="docs.minimumAge">
					<input v-model="confirmAdult" type="checkbox" required />
					{{ t('betaAdmission.confirmAdult', { age: docs.minimumAge }) }}
				</label>
				<details>
					<summary>{{ t('betaAdmission.terms') }} · {{ docs.termsVersion }}</summary>
					<p>{{ docs.terms }}</p>
				</details>
				<label><input v-model="acceptTerms" type="checkbox" required /> {{ t('betaAdmission.acceptTerms') }}</label>
				<details>
					<summary>{{ t('betaAdmission.privacy') }} · {{ docs.privacyVersion }}</summary>
					<p>{{ docs.privacy }}</p>
				</details>
				<label><input v-model="acceptPrivacy" type="checkbox" required /> {{ t('betaAdmission.acceptPrivacy') }}</label>
				<details>
					<summary>BETA-N1 · {{ docs.betaVersion }}</summary>
					<p>{{ docs.beta }}</p>
				</details>
				<label><input v-model="acceptBeta" type="checkbox" required /> {{ t('betaAdmission.acceptBeta') }}</label>
				<label
					><input v-model="acceptRules" type="checkbox" required /> {{ t('gameRules.registration.link') }}
					<RouterLink :to="{ name: 'RulesPage' }" target="_blank">{{ GAME_RULES_VERSION }}</RouterLink>
				</label>
			</fieldset>
			<button type="submit" :disabled="busy || remaining > 0 || (!official && needsChallenge && !challenge)">
				{{ t('betaAdmission.request') }}
			</button>
		</form>
		<form v-if="step === 'requirements' && docs" @submit.prevent="request">
			<label v-if="docs.minimumAge">
				<input v-model="confirmAdult" type="checkbox" required />
				{{ t('betaAdmission.confirmAdult', { age: docs.minimumAge }) }}
			</label>
			<label><input v-model="acceptTerms" type="checkbox" required /> {{ t('betaAdmission.acceptTerms') }}</label>
			<label><input v-model="acceptBeta" type="checkbox" required /> {{ t('betaAdmission.acceptOfficial') }}</label>
			<RouterLink :to="{ name: 'LegalNoticesPage' }" target="_blank" rel="noopener">
				{{ t('betaAdmission.officialDocuments') }}
			</RouterLink>
			<label>
				<input v-model="acceptRules" type="checkbox" required /> {{ t('gameRules.registration.link') }}
				<RouterLink :to="{ name: 'RulesPage' }" target="_blank" rel="noopener">{{ GAME_RULES_VERSION }}</RouterLink>
			</label>
			<button type="submit" :disabled="busy || remaining > 0 || (needsChallenge && !challenge)">
				{{ t('betaAdmission.request') }}
			</button>
			<button type="button" :disabled="busy" @click="step = 'documents'">{{ t('common.back') }}</button>
		</form>
		<button v-if="!official && step === 'documents'" type="button" :disabled="busy" @click="step = 'code'">
			{{ t(needsChallenge ? 'betaAdmission.haveVerificationCode' : 'betaAdmission.haveCode') }}
		</button>
		<form v-if="step === 'code'" @submit.prevent="confirm">
			<label>
				{{ t('betaAdmission.code') }}
				<input
					v-model.trim="code"
					autocomplete="one-time-code"
					:inputmode="shortCode ? 'numeric' : undefined"
					:pattern="shortCode ? '[0-9]{6}' : undefined"
					:maxlength="shortCode ? 6 : 43"
					:placeholder="shortCode ? '000000' : undefined"
					required
				/>
			</label>
			<button type="submit" :disabled="busy">{{ t('betaAdmission.confirm') }}</button>
			<button
				v-if="handle"
				type="button"
				:disabled="busy || remaining > 0 || (needsChallenge && !challenge)"
				@click="reissue"
			>
				{{ t('betaAdmission.reissue') }}
			</button>
			<button v-if="official" type="button" :disabled="busy" @click="leaveCodeStep">
				{{ t('common.back') }}
			</button>
		</form>
	</section>
</template>

<script setup lang="ts">
import { GAME_RULES_VERSION } from '@dinorpg/core/models/game/gameRules.js';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { type ProofOfWorkChallenge, solveProofOfWork } from '../../utils/proofOfWorkSolver.js';

const { t, locale } = useI18n();
const official = import.meta.env.VITE_OFFICIAL_PRODUCTION === true;
type Documents = {
	id: string;
	termsVersion: string;
	privacyVersion: string;
	betaVersion: string;
	terms: string;
	privacy: string;
	beta: string;
	invitationRequired?: boolean;
	minimumAge?: number;
	/** Cloudflare Turnstile, only while the server launcher still uses it. */
	challengeSiteKey?: string;
	/** The game's own proof of work: nothing is loaded from Cloudflare. */
	proofOfWork?: boolean;
	codeLength?: 6;
};
type Turnstile = {
	render: (element: HTMLElement, options: Record<string, unknown>) => string;
	reset: (widget: string) => void;
	remove: (widget: string) => void;
};
const turnstile = () => (window as Window & { turnstile?: Turnstile }).turnstile;
const language = () => locale.value.toUpperCase();
const step = ref<'documents' | 'requirements' | 'code' | 'done'>('documents');
const busy = ref(false);
const confirmAdult = ref(false);
const message = ref('common.loading');
const docs = ref<Documents>();
const name = ref('');
const email = ref('');
const password = ref('');
const handle = ref('');
const shortCode = ref(false);
const pendingRegistrationKey = 'dinolegado.registration.code6';
const code = ref('');
const invitationCode = ref('');
const challenge = ref('');
const challengeBox = ref<HTMLElement>();
let widget: string | undefined;
const acceptTerms = ref(false);
const acceptPrivacy = ref(false);
const acceptBeta = ref(false);
const acceptRules = ref(false);
const needsChallenge = computed(() => Boolean(docs.value?.proofOfWork || docs.value?.challengeSiteKey));

/** Each solved puzzle is single use: a new one is fetched and solved after every attempt. */
let proofRun = 0;
function startProofOfWork() {
	const run = ++proofRun;
	challenge.value = '';
	void (async () => {
		try {
			const puzzle = await json<ProofOfWorkChallenge>('/challenge');
			const solution = await solveProofOfWork(puzzle, () => run !== proofRun);
			if (run === proofRun && solution) challenge.value = solution;
		} catch {
			if (run === proofRun) message.value = 'betaAdmission.unavailable';
		}
	})();
}
function stopProofOfWork() {
	proofRun++;
	challenge.value = '';
}

watch(
	challengeBox,
	(element, _oldValue, cleanup) => {
		if (element && docs.value?.proofOfWork) {
			startProofOfWork();
			cleanup(stopProofOfWork);
			return;
		}
		if (official) return;
		const sitekey = docs.value?.challengeSiteKey;
		if (!element || !sitekey) return;
		const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
		let script = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`);
		const render = () => {
			widget = turnstile()?.render(element, {
				sitekey,
				action: 'beta_admission',
				callback: (token: string) => {
					challenge.value = token;
				},
				'expired-callback': () => {
					challenge.value = '';
				},
				'error-callback': () => {
					challenge.value = '';
				}
			});
		};
		if (turnstile()) render();
		else {
			if (!script) {
				script = document.createElement('script');
				script.src = scriptUrl;
				script.async = true;
				document.head.append(script);
			}
			script.addEventListener('load', render, { once: true });
		}
		cleanup(() => {
			script?.removeEventListener('load', render);
			if (widget) turnstile()?.remove(widget);
			widget = undefined;
			challenge.value = '';
		});
	},
	{ flush: 'post' }
);

function resetChallenge() {
	challenge.value = '';
	if (docs.value?.proofOfWork) {
		if (challengeBox.value) startProofOfWork();
		return;
	}
	if (!official && widget) turnstile()?.reset(widget);
}

class AdmissionError extends Error {}
const remaining = ref(0);
const countdown = computed(() =>
	[Math.floor(remaining.value / 60), remaining.value % 60].map(n => String(n).padStart(2, '0')).join(':')
);
let timer: number | undefined;
function stopTimer() {
	window.clearInterval(timer);
	remaining.value = 0;
}
onUnmounted(stopTimer);

function startTimer(seconds: number) {
	stopTimer();
	const deadline = Date.now() + seconds * 1000;
	remaining.value = seconds;
	timer = window.setInterval(() => {
		remaining.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
		if (!remaining.value) stopTimer();
	}, 1000);
}

async function json<T>(route: string, body?: object): Promise<T> {
	const response = await fetch('/api/admission' + route, {
		method: body ? 'POST' : 'GET',
		credentials: 'same-origin',
		cache: 'no-store',
		headers: body ? { 'Content-Type': 'application/json' } : undefined,
		body: body ? JSON.stringify(body) : undefined
	});
	if (!response.ok) {
		if (route === '/request' || route === '/reissue') {
			if (response.status === 429) {
				const seconds = Number(response.headers.get('Retry-After') || (await response.json()).retryAfter);
				if (Number.isSafeInteger(seconds) && seconds > 0) {
					startTimer(seconds);
					throw new AdmissionError('');
				}
			}
			if (response.status === 400) throw new AdmissionError('betaAdmission.invalidForm');
		}
		if (route === '/confirm' && response.status === 403) throw new AdmissionError('betaAdmission.invalidCode');
		throw new Error('admission unavailable');
	}
	return response.json();
}

function savePendingHandle(value: string) {
	try {
		if (value) window.sessionStorage.setItem(pendingRegistrationKey, value);
		else window.sessionStorage.removeItem(pendingRegistrationKey);
	} catch {
		// Registration still works when browser storage is disabled.
	}
}

function restorePendingHandle() {
	try {
		const saved = window.sessionStorage.getItem(pendingRegistrationKey);
		return saved && /^[A-Za-z0-9_-]{43}$/.test(saved) ? saved : '';
	} catch {
		return '';
	}
}

function leaveCodeStep() {
	handle.value = '';
	shortCode.value = false;
	code.value = '';
	savePendingHandle('');
	step.value = 'documents';
	message.value = '';
}

let version = 0;
async function readDocuments() {
	const request = ++version;
	const lang = language();
	step.value = 'documents';
	docs.value = undefined;
	confirmAdult.value = false;
	acceptTerms.value = acceptPrivacy.value = acceptBeta.value = acceptRules.value = false;
	message.value = 'common.loading';
	try {
		const current = await json<Documents>('/documents?language=' + encodeURIComponent(lang));
		if (request !== version) return;
		if (official && !current.proofOfWork) throw new Error('Missing registration challenge');
		docs.value = current;
		const pending = official && current.codeLength === 6 ? restorePendingHandle() : '';
		if (pending) {
			handle.value = pending;
			shortCode.value = true;
			step.value = 'code';
		}
		message.value = pending ? 'betaAdmission.sent' : '';
	} catch {
		if (request === version) message.value = 'betaAdmission.unavailable';
	}
}

async function run(action: () => Promise<void>) {
	if (busy.value) return;
	busy.value = true;
	try {
		message.value = '';
		await action();
	} catch (error) {
		message.value = error instanceof AdmissionError ? error.message : 'betaAdmission.unavailable';
	} finally {
		password.value = '';
		code.value = '';
		busy.value = false;
	}
}

function continueRegistration() {
	if (remaining.value) return;
	message.value = '';
	if (official) {
		if (acceptPrivacy.value) step.value = 'requirements';
		return;
	}
	return request();
}

function request() {
	if (remaining.value) return;
	const current = docs.value;
	if (
		!current ||
		(official && step.value !== 'requirements') ||
		(current.minimumAge && !confirmAdult.value) ||
		!acceptTerms.value ||
		!acceptPrivacy.value ||
		!acceptBeta.value ||
		!acceptRules.value ||
		(needsChallenge.value && !challenge.value)
	)
		return;
	return run(async () => {
		const useShortCode = official && current.codeLength === 6;
		const result = await json<{ handle: string }>('/request', {
			...(useShortCode ? { codeLength: 6 } : {}),
			name: name.value,
			email: email.value,
			password: password.value,
			gameRulesVersion: GAME_RULES_VERSION,
			documentSetId: current.id,
			language: language(),
			...(current.invitationRequired ? { invitationCode: invitationCode.value } : {}),
			...(current.minimumAge ? { confirmAdult: true } : {}),
			...(needsChallenge.value ? { challenge: challenge.value } : {}),
			acceptTerms: true,
			acceptPrivacy: true,
			acceptBeta: true,
			acceptRules: true
		})
			.catch(error => {
				if (official) step.value = 'documents';
				throw error;
			})
			.finally(resetChallenge);
		handle.value = result.handle;
		shortCode.value = useShortCode;
		if (useShortCode) savePendingHandle(result.handle);
		name.value = '';
		email.value = '';
		invitationCode.value = '';
		message.value = 'betaAdmission.sent';
		step.value = 'code';
	});
}

function reissue() {
	if (remaining.value) return;
	if (needsChallenge.value && !challenge.value) return;
	return run(async () => {
		await json('/reissue', {
			handle: handle.value,
			...(needsChallenge.value ? { challenge: challenge.value } : {})
		}).finally(resetChallenge);
		message.value = 'betaAdmission.sent';
	});
}

function confirm() {
	return run(async () => {
		await json('/confirm', shortCode.value ? { handle: handle.value, code: code.value } : { token: code.value });
		if (shortCode.value) savePendingHandle('');
		handle.value = '';
		stopTimer();
		step.value = 'done';
		message.value = 'betaAdmission.confirmed';
	});
}

onMounted(readDocuments);
watch(locale, () => {
	if (step.value === 'documents' || step.value === 'requirements') void readDocuments();
});
</script>

<style scoped>
.retry-wait {
	padding: 0.65rem;
	border: 1px solid currentColor;
	border-radius: 0.4rem;
	font-variant-numeric: tabular-nums;
	line-height: 1.4;
}
.beta-admission form,
.beta-admission fieldset {
	display: grid;
	gap: 0.6rem;
}
.beta-admission label {
	display: block;
}
.beta-admission > button {
	margin-top: 0.6rem;
}
.beta-admission details p {
	white-space: pre-line;
}
.beta-admission__check {
	margin: 0;
	font-size: 0.9em;
	font-style: italic;
}
.official-admission a {
	color: inherit;
	text-decoration: underline;
}
</style>
