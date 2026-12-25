'use strict';
const $ = id => document.getElementById(id);
const resources = window.cargouResources;
const defaults = Cargou.variants.map(v => ({ ...v }));
let battle;
const loadImage = async url => {
	const img = new Image();
	img.src = url;
	await img.decode();
	return img;
};

const model = { shell: 7, body: 2, variant: readVariant(), mode: allMode };
const svgUrl = (config, simple = false, stage = 0, high = false) => {
	let vector = cargou(config, simple, stage);
	if (high) vector = vector.replace('width="190" height="165"', 'width="1140" height="990"');
	return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(vector);
};
const images = {};
let models = [],
	place = 0,
	version = 0;
const imgAssets = ['PAPER', 'TREES', 'FRAME', 'HP', 'EXP', 'LIFE'];
const ctx = (canvas, width) => {
	const g = canvas.getContext('2d'),
		ratio = canvas.width / width;
	g.setTransform(ratio, 0, 0, ratio, 0, 0);
	g.clearRect(0, 0, canvas.width, canvas.height);
	g.imageSmoothingQuality = 'high';
	g.lineCap = 'round';
	g.lineJoin = 'round';
	return g;
};
const poseState = (hp, mx) => (hp < 10 ? 2 : hp * 2 <= mx ? 1 : 0);
function card(canvas, pv, mx) {
	const g = ctx(canvas, 274),
		{ PAPER, TREES, FRAME, LIFE, HP, EXP } = images;
	g.fillStyle = '#ffdfa2';
	g.fillRect(0, 0, 274, 322);
	g.drawImage(PAPER, 350, 0, 210, 237, 0, 0, 274, 322);
	g.drawImage(TREES, 43, 13, TREES.width * 1.25, TREES.height * 1.25);
	g.save();
	g.translate(139, 226);
	g.scale(79, 12);
	const blur = g.createRadialGradient(0, 0, 0, 0, 0, 1);
	blur.addColorStop(0, '#6600005d');
	blur.addColorStop(0.65, '#4809004a');
	blur.addColorStop(1, '#57251200');
	g.fillStyle = blur;
	g.fillRect(-1, -1, 2, 2);
	g.restore();
	g.drawImage(models[poseState(pv, mx)], 54, 82, 190, 165);
	g.drawImage(FRAME, 43, 262, 225, 50);
	if (pv <= Math.round(mx * 0.1)) g.drawImage(HP, 129.25, 270.75, 122.5, 13.75);
	else g.drawImage(LIFE, 129.25, 270.75, Math.round((pv / mx) * 98) * 1.25, 13.75);
	g.drawImage(EXP, 129.25, 289.5, Math.round((87 / 318) * 98) * 1.25, 13.75);
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	function label(text, x, y, size, color, shade, sx, sy) {
		g.font = 'bold ' + size + 'px "Trebuchet MS",Arial,sans-serif';
		g.fillStyle = shade;
		g.fillText(text, x + sx, y + sy);
		g.fillStyle = color;
		g.fillText(text, x, y);
	}
	label('25', 68, 288, 28, '#faf1c5', '#581a10', -1, -2);
	label(pv + ' / ' + mx, 190.5, 279, 15, '#fef4d4', '#8f5203', 1, 1);
	label('87 / 318', 190.5, 297.5, 15, '#fbd7ff', '#812b56', 1, 1);
}
let thumb;
function select(id, i) {
	Array.from($(id).children).forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
}

function repaint() {
	const n = +$('life').value,
		mx = +$('max').value,
		stage = poseState(n, mx);
	$('pv').value = n + ' / ' + mx;
	$('scale').value = mx + ' PV';
	select('states', stage);
	select('maps', place);
	select('modes', model.mode);
	select(
		'forms',
		presets.findIndex(([, m, s, b]) => m === model.mode && s === model.shell && b === model.body)
	);
	for (const [i, part] of ['shell', 'body'].entries()) {
		select(part, choices[model.mode][i].indexOf(model[part]));
		const { name, color } = palette[part][model[part]];
		$(part + 'Name').textContent = name + ' · ' + color;
	}
	card($('sheet'), n, mx);
	battle.scene($('arena'), { id: model.variant, mode: 'reposo', land: place, t: 0.35, hp: mx });
	const original = defaults[model.variant];
	$('original').disabled = model.shell === original.shell && model.body === original.foot;
	$('bodySave').href = svgUrl(model, false, stage);
	$('spriteSave').href = svgUrl(model, true);
	$('animate').href = '../index.html?concha=' + model.shell + '&cuerpo=' + model.body + '&variante=' + model.variant;
	const title = 'Cargou-' + original.name + '-' + palette.shell[model.shell].name + '-' + palette.body[model.body].name;
	$('bodySave').download = title + '-' + n + 'PV.svg';
	$('spriteSave').download = title + '-combate.svg';
	for (const [btn, canvas, file] of [
		['cardSave', $('sheet'), 'ficha'],
		['sceneSave', $('arena'), 'combate'],
		['portraitSave', thumb, 'retrato']
	]) {
		$(btn).href = '#';
		$(btn).download = title + '-' + file + '.png';
		$(btn).onclick = () => {
			$(btn).href = canvas.toDataURL();
		};
	}
}
function update() {
	const active = ++version;
	window.updated = Promise.all([0, 1, 2, 3].map(k => loadImage(svgUrl(model, k === 3, k % 3, true)))).then(art => {
		if (active !== version) return;
		models = art;
		Object.assign(Cargou.variants[model.variant], { shell: model.shell, foot: model.body });
		thumb = battle.cropPortrait(art[0], 170);
		battle.portrait[model.variant] = battle.cropPortrait(art[0]);
		repaint();
	});
	return window.updated;
}
function pick(mode, shell, body) {
	Object.assign(model, { mode, shell, body });
	['shell', 'body'].forEach((part, i) => {
		const node = $(part);
		node.replaceChildren();
		for (const k of choices[mode][i]) {
			const button = document.createElement('button');
			const t = palette[part][k];
			const info = t.name + ' · ' + t.color;
			button.title = info;
			button.setAttribute('aria-label', info);

			button.style.background =
				'linear-gradient(132deg,' + t.color + ' 53%,' + t.shade + ' 54% 76%,' + t.deep + ' 77% 90%,' + t.ink + ' 91%)';
			button.onclick = () => {
				model[part] = k;
				update();
			};
			node.append(button);
		}
	});
	return update();
}
function loadVariant(id, colors) {
	const v = defaults[id];
	Object.assign(Cargou.variants[model.variant], defaults[model.variant]);
	model.variant = id;
	$('variant').value = String(id);
	$('forms').replaceChildren();
	for (const [name, m, s, b] of presets) {
		const btn = document.createElement('button');
		const img = document.createElement('img');
		img.src = svgUrl({ shell: s, body: b, variant: id });
		img.alt = '';
		btn.append(img, name);
		btn.onclick = () => pick(m, s, b);
		$('forms').append(btn);
	}
	return pick(allMode, colors?.shell ?? v.shell, colors?.body ?? v.foot);
}
window.ready = (async () => {
	battle = await window.Batalla;
	await Promise.all(imgAssets.map(async key => (images[key] = await loadImage(resources[key]))));
	defaults.forEach((v, i) => $('variant').add(new Option(v.name, i)));
	$('variant').onchange = () => loadVariant(+$('variant').value);
	$('original').onclick = () => loadVariant(model.variant);
	Array.from($('modes').children).forEach(
		(btn, m) =>
			(btn.onclick = () => {
				const c = choices[m];
				return pick(
					m,
					c[0].includes(model.shell) ? model.shell : m === 2 ? 21 : 7,
					c[1].includes(model.body) ? model.body : m === 2 ? 23 : 2
				);
			})
	);
	Array.from($('states').children).forEach(
		(b, i) =>
			(b.onclick = () => {
				let mx = +$('max').value;
				$('life').value = [mx, Math.floor(mx / 2), 9][i];
				repaint();
			})
	);
	Array.from($('maps').children).forEach(
		(b, i) =>
			(b.onclick = () => {
				place = i;
				repaint();
			})
	);
	$('max').oninput = () => {
		const full = $('life').value === $('life').max;
		$('life').max = $('max').value;
		if (full) $('life').value = $('max').value;
		repaint();
	};
	$('life').oninput = repaint;
	await loadVariant(model.variant, readColors());
})();
