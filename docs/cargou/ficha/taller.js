'use strict';
const $ = id => document.getElementById(id);
const resources = window.cargouResources,
	poses = resources.POSE_DATA;
const loadImage = async url => {
	const img = new Image();
	img.src = url;
	await img.decode();
	return img;
};

const model = { shell: 7, body: 2, mode: allMode };
const svgUrl = (config, simple = false, stage = 0, high = false) => {
	let vector = cargou(config, simple, stage);
	if (high) vector = vector.replace('width="190" height="165"', 'width="1140" height="990"');
	return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(vector);
};
const images = {},
	actors = [];
let models = [],
	place = 0,
	version = 0;
const imgAssets = ['PAPER', 'TREES', 'FRAME', 'HP', 'EXP', 'LAND', 'COLUMN', 'VOLCAN', 'SHADE', 'LIFE'];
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
function portrait(g, x, y, size) {
	g.save();
	g.beginPath();
	g.rect(x, y, size, size);
	g.clip();
	g.translate(x, y);
	g.scale(size / 132, size / 132);
	g.fillStyle = '#9f4d23';
	g.fillRect(0, 0, 132, 132);
	g.drawImage(models[0], -62, -22, 190, 165);
	g.restore();
}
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
function battle(canvas, mx) {
	const g = ctx(canvas, 488),
		s = (mx / 100) ** 0.65;
	g.fillStyle = '#ffe5bc';
	g.fillRect(0, 0, 488, 300);
	g.drawImage(place ? images.VOLCAN : images.LAND, 34, -10, 420, 320);
	const spots = [
		[105, 148],
		[110, 267],
		[378, 148],
		[318, 211],
		[371, 267],
		[166, 211]
	];
	function shadow(x, y, w) {
		const k = w * 0.025 * s;
		g.save();
		g.globalAlpha = 0.45;
		g.drawImage(images.SHADE, x - 23.55 * k, y - 5.9 * k, 47.1 * k, 11.8 * k);
		g.restore();
	}
	spots.forEach(([x, y], i) => shadow(x, y, i === 5 ? 31 : poses.models[i].width));
	for (const i of [0, 2, 3, 5, 1, 4]) {
		const [x, y] = spots[i];
		if (i === 5) {
			const k = 0.17 * s;
			g.drawImage(models[3], x - 95 * k, y - 148 * k, 190 * k, 165 * k);
		} else {
			const [k, dx, dy] = poses.models[i].stand[0],
				f = actors[i],
				q = s / poses.N;
			g.drawImage(f, x + dx * q, y + dy * q, f.width * q, f.height * q);
		}
	}
	for (const right of [false, true]) {
		g.save();
		if (right) {
			g.translate(488, 0);
			g.scale(-1, 1);
		}
		g.drawImage(images.COLUMN, 0, 0, 34, 300);
		g.restore();
		(right ? [2, 3, 4] : [0, 5, 1]).forEach((n, i) => {
			g.save();
			g.translate(right ? 433 : 3, 3 + 40 * i);
			for (const [a, b, c, d, ink] of [
				[0, 0, 54, 38, '#5f3114'],
				[0.5, 0.5, 53, 37, '#ffe34c'],
				[1.3, 1.3, 51.4, 35.4, '#874327']
			]) {
				g.fillStyle = ink;
				g.fillRect(a, b, c, d);
			}
			if (n === 5) portrait(g, 1.5, 1.5, 34);
			else g.drawImage(images.hud, n * 108, 0, 108, 108, 1.5, 1.5, 34, 34);
			for (const [x, h, c, b] of [
				[36, 1, '#ffd526', '#a5641a'],
				[44, 0.62, '#00bdfc', '#05567a']
			]) {
				g.fillStyle = '#eeb226';
				g.fillRect(x, 1, 8, 35);
				g.fillStyle = b;
				g.fillRect(x + 0.7, 1.2, 6.6, 34.6);
				g.fillStyle = c;
				g.fillRect(x + 1.6, 34.5 - 32 * h, 5, 32 * h);
				g.fillStyle = '#ffffff99';
				g.fillRect(x + 1.6, 34.5 - 32 * h, 1.2, 32 * h);
			}
			g.restore();
		});
	}
	for (const [x, y, w, h, c] of [
		[55, 3, 294, 11, '#994923'],
		[55, 4, 293, 9, '#ffc32a'],
		[55, 5, 292, 7, '#fdec58'],
		[55, 6, 290, 3, '#fffab8']
	]) {
		g.fillStyle = c;
		g.fillRect(x, y, w, h);
	}
}
const thumb = document.createElement('canvas');
thumb.width = thumb.height = 170;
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
	battle($('arena'), mx);
	portrait(ctx(thumb, 34), 0, 0, 34);
	$('bodySave').href = svgUrl(model, false, stage);
	$('spriteSave').href = svgUrl(model, true);
	$('animate').href = '../index.html?concha=' + model.shell + '&cuerpo=' + model.body;
	const title = 'Cargou-' + palette.shell[model.shell].name + '-' + palette.body[model.body].name;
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
window.ready = (async () => {
	await Promise.all([
		...imgAssets.map(async key => (images[key] = await loadImage(resources[key]))),
		...poses.models.map(async (m, i) => (actors[i] = await loadImage(poses.frames[m.stand[0][0]]))),
		loadImage(poses.hud).then(img => (images.hud = img))
	]);
	for (const [name, m, s, b] of presets) {
		const btn = document.createElement('button');
		const img = document.createElement('img');
		img.src = svgUrl({ shell: s, body: b });
		img.alt = '';
		btn.append(img, name);
		btn.onclick = () => pick(m, s, b);
		$('forms').append(btn);
	}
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
	const initial = readColors() ?? model;
	await pick(allMode, initial.shell, initial.body);
})();
