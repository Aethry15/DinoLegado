<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { userStore } from '../../store/userStore';
import { api } from '../../utils/http';

const messages = {
	es: [
		'¡Felicidades, Maestro!',
		'¡Ya somos 100 cuentas registradas!',
		'Para celebrarlo, el equipo de DinoLegado te regala',
		'1 Caja legendaria',
		'¡Gracias!',
		'Recibiendo…',
		'Libera espacio para la caja y las 100 pociones. Tu regalo queda reservado.',
		'Volver al juego',
		'No pudimos confirmar la entrega. Inténtalo de nuevo.',
		'100 pociones de la Bruja Lola'
	],
	en: [
		'Congratulations, Master!',
		'We’ve reached 100 registered accounts!',
		'To celebrate, the DinoLegado team is giving you',
		'1 Legendary Box',
		'Thank you!',
		'Collecting…',
		'Make room for the box and 100 potions. Your gift is reserved.',
		'Back to the game',
		'We couldn’t confirm delivery. Please try again.',
		'100 Madam Irma’s Potions'
	],
	fr: [
		'Félicitations, Maître !',
		'Nous avons atteint 100 comptes inscrits !',
		'Pour fêter ça, l’équipe de DinoLegado vous offre',
		'1 boîte légendaire',
		'Merci !',
		'Réception…',
		'Faites de la place pour la boîte et les 100 potions. Votre cadeau est réservé.',
		'Retour au jeu',
		'Impossible de confirmer la remise. Réessayez.',
		'100 potions de Madame Irma'
	],
	de: [
		'Glückwunsch, Meister!',
		'Wir haben 100 registrierte Konten erreicht!',
		'Zur Feier schenkt dir das DinoLegado-Team',
		'1 legendäre Kiste',
		'Danke!',
		'Wird abgeholt…',
		'Schaffe Platz für die Kiste und 100 Tränke. Dein Geschenk bleibt reserviert.',
		'Zurück zum Spiel',
		'Der Erhalt konnte nicht bestätigt werden. Versuche es erneut.',
		'100 Tränke von Madame Irma'
	]
};
const { locale } = useI18n();
const t = computed(() => messages[locale.value.slice(0, 2).toLowerCase() as keyof typeof messages] ?? messages.es);
const user = userStore();
const popup = ref<HTMLDialogElement>();
const state = ref<'ready' | 'busy' | 'full' | 'error'>('ready');
const url = '/users/me/hundred-accounts';
let version = 0;
watch(
	() => (user.mustAcceptGameRules ? null : user.id),
	async id => {
		const v = ++version;
		popup.value?.close();
		state.value = 'ready';
		if (!id) return;
		try {
			const { available } = await api.get<{ available: boolean }>(url, { silent: true });
			await nextTick();
			if (available && v === version) popup.value?.showModal();
		} catch {
			/* A failed availability check never blocks play. Retry on next visit. */
		}
	},
	{ immediate: true }
);
async function collect() {
	if (state.value === 'busy' || !user.id) return;
	const v = version;
	state.value = 'busy';
	try {
		const { status } = await api.post<{ status: 'claimed' | 'unavailable' | 'full' }>(url, {}, { silent: true });
		if (v !== version) return;
		if (status === 'claimed' || status === 'unavailable') popup.value?.close();
		else state.value = status === 'full' ? 'full' : 'error';
	} catch {
		if (v === version) state.value = 'error';
	}
}
</script>
<template>
	<dialog ref="popup" aria-labelledby="gift-title" @cancel.prevent>
		<header>
			<span aria-hidden="true">✦</span>
			<h2 id="gift-title">{{ t[0] }}</h2>
			<span aria-hidden="true">✦</span>
		</header>
		<section>
			<p class="milestone">{{ t[1] }}</p>
			<p class="message">{{ t[2] }}</p>
			<div class="loot">
				<div>
					<div class="jewel"><img src="../../assets/item/item_box_legendary.webp" alt="" /></div>
					<strong>{{ t[3] }}</strong>
				</div>
				<div>
					<div class="jewel"><img src="../../assets/item/item_potion_irma.webp" alt="" /></div>
					<strong>{{ t[9] }}</strong>
				</div>
			</div>
			<div role="status">
				<p v-if="state === 'full' || state === 'error'">{{ state === 'full' ? t[6] : t[8] }}</p>
			</div>
			<button v-if="state !== 'full'" :disabled="state === 'busy'" @click="collect">
				{{ state === 'busy' ? t[5] : t[4] }}
			</button>
			<button v-if="state === 'full' || state === 'error'" @click="popup?.close()">{{ t[7] }}</button>
		</section>
	</dialog>
</template>
<style scoped>
dialog {
	padding: 0;
	margin: auto;
	box-sizing: border-box;
	width: min(444px, 92vw);
	max-height: 92dvh;
	background: #fff0c3;
	color: #603015;
	border: 2px solid #6a310e;
	border-radius: 9px;
	box-shadow:
		0 0 0 2px #ffcc51,
		0 0 0 4px #713407,
		0 14px 48px #1e0d06b0;
	text-align: center;
	font:
		16px/1.4 'Trebuchet MS',
		Arial,
		sans-serif;
}
dialog::backdrop {
	background: #2412039c;
}
header {
	display: flex;
	align-items: center;
	justify-content: space-evenly;
	padding: 12px 4px;
	color: #ffce50;
	background: linear-gradient(#bd6430, #863712);
	border: 2px solid #ffbe4c;
	border-radius: 6px 6px 0 0;
	box-shadow: 0 2px #703310;
	position: relative;
	text-shadow: 1px 2px #622704;
}
h2 {
	font:
		bold clamp(18px, 5vw, 24px) 'Trebuchet MS',
		sans-serif;
	color: #fff3a1;
	margin: 0;
}
section {
	background: radial-gradient(ellipse, #fff8d9 10%, #ffe5ad 72%, #efb65a);
	padding: 21px 18px 18px;
	box-shadow:
		inset 0 0 0 3px #ffdc74,
		inset 0 0 0 4px #c78431;
}
p {
	margin: 0;
}
.milestone {
	color: #963814;
	font-weight: bold;
	font-size: 18px;
}
.message {
	margin: 7px auto 0;
	max-width: 300px;
}
.jewel {
	height: 95px;
	display: grid;
	place-items: center;
	background:
		radial-gradient(ellipse 75px 52px, #fffef6 25%, #ffce4a77 67%, transparent),
		repeating-conic-gradient(from 10deg, transparent 0 11deg, #fff9bd 12deg 20deg);
	mask-image: radial-gradient(ellipse 93px 48px, black 62%, transparent);
}
img {
	width: 64px;
	height: 64px;
	object-fit: contain;
	image-rendering: pixelated;
	filter: drop-shadow(0 4px 1px #8a3d1550);
}
.loot {
	display: grid;
	grid-template-columns: 1fr 1fr;
	margin: 12px 0 4px;
	align-items: start;
}
.loot > div + div {
	border-left: 1px solid #d8a451;
}
strong {
	display: block;
	margin: auto;
	max-width: 150px;
	line-height: 1.25;
	text-wrap: balance;
	font-size: 17px;
	color: #87360e;
	text-shadow: 0 1px #fff8cb;
}
[role='status'] p {
	font-size: 14px;
	margin: 8px 0;
}
button {
	display: block;
	cursor: pointer;
	width: 186px;
	max-width: 100%;
	min-height: 36px;
	margin: 15px auto 0;
	border: none;
	background: transparent url('../../assets/button/button.webp') center / 100% 100% no-repeat;
	color: #fff8ac;
	text-shadow: 1px 1px #80320f;
	font:
		bold 17px 'Trebuchet MS',
		sans-serif;
}
button:hover {
	background-image: url('../../assets/button/button_hover.webp');
}
button:focus-visible {
	outline: 2px solid #673004;
	outline-offset: 3px;
}
button:disabled {
	cursor: wait;
}
</style>
