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
let activePlumage = plumages[0];

// Interpola los matices intermedios respetando las luces y sombras del dibujo dorado.
// Solo los trazos de las plumas pasan por esta función. El pico y el iris conservan sus tintas.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function brightness(hex) {
	const [r, g, b] = rgb(hex);
	return 299 * r + 587 * g + 114 * b;
}
const stops = plumages[0].tones.map(brightness);
const featherTints = new Map(plumages.map(palette => [palette, new Map()]));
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
