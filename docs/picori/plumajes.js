// De los contornos más oscuros a los brillos. El sexto tono es el color base de la cabeza.
const plumages = [
	{ name: 'Dorado', tones: ['#682016', '#782415', '#a84a1a', '#ca511c', '#ed8b24', '#ffc249', '#ffe27d', '#fff4c5'] },
	{ name: 'Cobre', tones: ['#431b1b', '#532322', '#783523', '#9c4729', '#c86736', '#e99455', '#fbc183', '#ffe1af'] },
	{ name: 'Carmesí', tones: ['#4e1025', '#681428', '#922036', '#b61e36', '#df2937', '#f54943', '#ff8360', '#ffd199'] },
	{ name: 'Rosa', tones: ['#621537', '#7a2045', '#a02961', '#c53875', '#e9598d', '#ff8eb0', '#ffbcd8', '#ffe3eb'] },
	{ name: 'Amatista', tones: ['#27134e', '#371c5a', '#5a2880', '#76379c', '#9654cf', '#ba89f7', '#e1bbff', '#fbe4ff'] },
	{ name: 'Zafiro', tones: ['#101c4a', '#172955', '#223d80', '#294fa5', '#326bdf', '#559aff', '#97d2ff', '#e0f7ff'] },
	{ name: 'Glaciar', tones: ['#1b3956', '#204664', '#2d6988', '#358aaf', '#58bde1', '#94e4fa', '#cbf6ff', '#f4ffff'] },
	{ name: 'Turquesa', tones: ['#0c3243', '#133e53', '#135d72', '#147b89', '#12acac', '#35daca', '#88f2df', '#d8ffe9'] },
	{
		name: 'Esmeralda',
		tones: ['#113527', '#174531', '#176541', '#218043', '#2ba95b', '#54d977', '#9bef91', '#e2ffc2']
	},
	{ name: 'Lima', tones: ['#2f3810', '#3c4711', '#55651b', '#768b1f', '#9cbc2b', '#cbe64c', '#e6f989', '#ffffca'] },
	{ name: 'Perla', tones: ['#383548', '#49475e', '#656682', '#8285a2', '#b6bcd0', '#e9eaf3', '#fff8ef', '#ffffff'] },
	{ name: 'Ónix', tones: ['#0c0818', '#140f1e', '#211b32', '#29253c', '#35324a', '#514f68', '#77758f', '#b1b1c5'] }
];
// Paleta base de ADino (1.0.10). El sexto tono es literal, los demás son matices del Picori.
const gamePlumages = [
	{ name: 'Marfil', tones: ['#482824', '#64372b', '#915649', '#af7960', '#d7ad8f', '#fff2df', '#fff9ec', '#ffffff'] },
	{ name: 'Miel', tones: ['#5c221c', '#772d16', '#a64c1c', '#c9732a', '#f29d44', '#ffcc79', '#ffeaaf', '#fffbd6'] },
	{ name: 'Ámbar', tones: ['#5e1a0c', '#78240e', '#a6390e', '#cc510e', '#f7800f', '#ffaa1e', '#ffd564', '#fff4b2'] },
	{ name: 'Menta', tones: ['#28432f', '#345943', '#55805a', '#77a46b', '#addb94', '#ecffd9', '#f5ffec', '#ffffff'] },
	{ name: 'Pistacho', tones: ['#31451a', '#435922', '#5a7c2f', '#72a442', '#9ed967', '#cbff97', '#e6ffc1', '#f9ffe2'] },
	{ name: 'Hielo', tones: ['#232e53', '#2d4570', '#4b6095', '#728cc4', '#a6c2e6', '#d5eaff', '#eef8ff', '#ffffff'] },
	{ name: 'Celeste', tones: ['#182b58', '#254076', '#3656a0', '#4c7ac2', '#67a7f1', '#97cbff', '#c2e7ff', '#e6fcff'] },
	{ name: 'Acero', tones: ['#212248', '#2d3056', '#434776', '#505e92', '#687eb8', '#8ba3d7', '#b5caed', '#d9eeff'] },
	{ name: 'Arcilla', tones: ['#481c18', '#5b271b', '#7e331b', '#9f441c', '#c66023', '#df7e37', '#f9aa5f', '#ffdea3'] },
	{ name: 'Avellana', tones: ['#32160f', '#4f2010', '#612811', '#833914', '#9c4917', '#b85f1d', '#de8d48', '#ffbc71'] },
	{ name: 'Rubí', tones: ['#42071a', '#580722', '#760823', '#951020', '#b40e17', '#d31818', '#ff5653', '#ffa876'] },
	{ name: 'Limón', tones: ['#504022', '#765122', '#9f782d', '#c59936', '#e7ce5c', '#fff9ae', '#fffcd6', '#fffff8'] },
	{ name: 'Trigo', tones: ['#4b2c20', '#673f20', '#8d622e', '#b58c44', '#ceae67', '#f0dc99', '#fff1c1', '#fffbe4'] }
];
let activePlumage = plumages[0];

// Interpola los matices intermedios respetando las luces y sombras del dibujo dorado.
// Solo los trazos de las plumas pasan por esta función. El pico y el iris conservan sus tintas.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function brightness(hex) {
	const [r, g, b] = rgb(hex);
	return 299 * r + 587 * g + 114 * b;
}
const stops = plumages[0].tones.map(brightness);
const featherTints = new Map([...plumages, ...gamePlumages].map(palette => [palette, new Map()]));
function plume(gold) {
	if (activePlumage === plumages[0]) return gold;
	const cache = featherTints.get(activePlumage);
	if (!cache.has(gold)) {
		const value = Math.min(stops.at(-1), Math.max(stops[0], brightness(gold)));
		const end = Math.max(
			1,
			stops.findIndex(stop => stop >= value)
		);
		const start = end - 1;
		const mix = (value - stops[start]) / (stops[end] - stops[start]);
		const a = rgb(activePlumage.tones[start]),
			b = rgb(activePlumage.tones[end]);
		const result = a.map((channel, i) => Math.round(channel + mix * (b[i] - channel)));
		cache.set(gold, 'rgb(' + result.join(',') + ')');
	}
	return cache.get(gold);
}
