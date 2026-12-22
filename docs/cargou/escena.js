'use strict';
window.Batalla = (async () => {
	const { POSE_DATA: poses, ...refs } = window.cargouResources;
	async function img(url) {
		const i = new Image();
		i.src = url;
		await i.decode();
		return i;
	}
	const images = {},
		frames = await Promise.all(poses.frames.map(img));
	await Promise.all(['LAND', 'VOLCAN', 'COLUMN', 'SHADE'].map(async k => (images[k] = await img(refs[k]))));
	const heads = await img(poses.hud);
	const layer = (w, h) => {
		const c = document.createElement('canvas');
		c.width = w;
		c.height = h;
		return c;
	};
	async function makePortrait(i) {
		const c = layer(108, 108),
			g = c.getContext('2d');
		g.fillStyle = '#914122';
		g.fillRect(0, 0, 108, 108);
		if (!i) {
			const { shell, foot } = Cargou.variants[i];
			const classic = await img(
				'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cargou({ shell, body: foot }))
			);
			g.drawImage(classic, -52, -16, 155, 135);
		} else {
			g.translate(26, 108);
			g.scale(1.78, 1.78);
			Cargou.draw(g, i, { time: 0.38, portrait: true });
		}
		return c;
	}
	const portrait = await Promise.all(Cargou.variants.map((_, i) => makePortrait(i)));
	const model = layer(150, 128),
		pen = model.getContext('2d');
	const shade = (g, x, y, w, s) => {
		const k = w * 0.025 * s;
		g.save();
		g.globalAlpha = 0.45;
		g.drawImage(images.SHADE, x - 23.55 * k, y - 5.9 * k, 47.1 * k, 11.8 * k);
		g.restore();
	};
	// Se iguala el muestreo de los fotogramas de referencia, sin aplicar filtros de enfoque.
	function sprite(g, id, x, y, s, pose = {}) {
		// La escala del combate se aplica al dibujar el fotograma.
		if (pose.native) {
			g.save();
			g.translate(x, y);
			g.scale(s * 0.327, s * 0.327);
			Cargou.draw(g, id, pose);
			g.restore();
			return;
		}
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.clearRect(0, 0, model.width, model.height);
		pen.translate(71, 114);
		pen.scale(0.327 * poses.N, 0.327 * poses.N);
		Cargou.draw(pen, id, pose);
		const k = s / poses.N;
		g.drawImage(model, x - 71 * k, y - 114 * k, model.width * k, model.height * k);
	}
	const ease = t => {
		t = Math.min(1, Math.max(0, t));
		return t * t * (3 - 2 * t);
	};
	const pulse = (t, a, b, c, d) => ease((t - a) / (b - a)) - ease((t - c) / (d - c));
	function hud(g, id, damage, returnHit) {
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
				for (const [x, y, w, h, ink] of [
					[0, 0, 54, 38, '#5f3114'],
					[0.5, 0.5, 53, 37, '#ffe34c'],
					[1.3, 1.3, 51.4, 35.4, '#874327']
				]) {
					g.fillStyle = ink;
					g.fillRect(x, y, w, h);
				}
				if (n === 5) g.drawImage(portrait[id], 1.5, 1.5, 34, 34);
				else g.drawImage(heads, n * 108, 0, 108, 108, 1.5, 1.5, 34, 34);
				for (const [x, h, c, b] of [
					[36, n === 3 ? 1 - damage : n === 5 ? 1 - returnHit : 1, '#ffd526', '#a5641a'],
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
	function spark(g, x, y, at, s) {
		if (at < 0 || at > 0.18) return;
		const t = at / 0.18;
		g.save();
		g.translate(x, y);
		g.scale(s, s);
		g.globalAlpha = 1 - t * t;
		g.rotate(-0.14);
		for (let j = 0; j < 7; j++) {
			g.rotate((2 * Math.PI) / 7);
			g.fillStyle = '#fff4aa';
			g.strokeStyle = '#c6601a';
			g.lineWidth = 0.68;
			const d = t * 8;
			g.beginPath();
			g.moveTo(-1, d);
			g.lineTo(0, d + 6 + (j % 2) * 3);
			g.lineTo(1, d);
			g.closePath();
			g.fill();
			g.stroke();
		}
		g.restore();
	}
	function scene(canvas, { id = 0, t = 0, hp = 150, land = 0, mode = 'duelo' } = {}) {
		const g = canvas.getContext('2d'),
			s = Cargou.scaleFor(hp),
			time = t % 6.4;
		g.setTransform(canvas.width / 488, 0, 0, canvas.height / 300, 0, 0);
		g.imageSmoothingEnabled = true;
		g.imageSmoothingQuality = 'high';
		g.fillStyle = '#ffe5bc';
		g.fillRect(0, 0, 488, 300);
		g.drawImage(land ? images.VOLCAN : images.LAND, 34, -10, 420, 320);
		const points = [
			[105, 148],
			[110, 267],
			[378, 148],
			[318, 211],
			[371, 267],
			[166, 211]
		];
		const duel = mode === 'duelo',
			at = duel ? time : 0;
		const wind = pulse(at, 0.64, 0.92, 0.98, 1.18),
			thrust = pulse(at, 1.19, 1.43, 1.52, 1.78);
		const approach = pulse(at, 0.98, 1.45, 1.54, 2.29);
		const lunge = pulse(at, 3.65, 4.06, 4.19, 4.9);
		const hurt = pulse(at, 4.025, 4.1, 4.19, 4.59),
			back = pulse(at, 1.4, 1.48, 1.58, 1.9);
		const walk = pulse(at, 0.95, 1.09, 1.33, 1.51) + pulse(at, 1.55, 1.73, 2.18, 2.38);
		const shelter = pulse(at, 3.68, 4.01, 4.24, 4.6);
		const ax = 166 + (152 - 22.4 * s) * approach - wind * 3 * s - hurt * 6 * s;
		const bx = 318 - (152 - 22.9 * s) * lunge + back * 6 * s + 3 * pulse(at, 3.31, 3.6, 3.66, 3.85);
		points[5][0] = ax;
		points[3][0] = bx;
		const pose = { time, run: walk, wind, thrust, hit: hurt, shelter };
		const grid = mode === 'grupo';
		for (let i = 0; i < 6; i++)
			shade(g, ...points[i], i === 5 || (grid && (i === 0 || i === 1)) ? Cargou.width : poses.models[i].width, s);
		for (const i of [0, 2, 3, 5, 1, 4]) {
			const [x, y] = points[i];
			if (i === 5)
				sprite(g, id, x, y - s * (Math.sin(approach * Math.PI) * 3.5 + Math.sin(hurt * Math.PI) * 2), s, pose);
			else if (grid && i < 2) sprite(g, (id + (i ? 3 : 1)) % 13, x, y, s, { time: time + i + 0.58 });
			else {
				const m = poses.models[i],
					a = i === 3 && back > 0.22 ? m.hit : m.stand;
				const [n, dx, dy] = a[(Math.floor(time * 40) + i * 7) % a.length],
					f = frames[n],
					k = s / poses.N;
				const hop = i === 3 ? (Math.sin(lunge * Math.PI) * 8 + back * 3) * s : 0;
				g.drawImage(f, x + dx * k, y + dy * k - hop, f.width * k, f.height * k);
			}
		}
		spark(g, bx - 9 * s, 211 - 11 * s, at - 1.41, s);
		spark(g, ax + 10 * s, 211 - 9 * s, at - 4.03, s);
		hud(g, id, 0.13 * pulse(at, 1.42, 1.51, 5.91, 6.32), 0.08 * pulse(at, 4.04, 4.15, 5.91, 6.32));
		if (grid) {
			g.drawImage(portrait[(id + 1) % 13], 4.5, 4.5, 34, 34);
			g.drawImage(portrait[(id + 3) % 13], 4.5, 84.5, 34, 34);
		}
	}
	return { scene, layer, sprite, shade, images, portrait, makePortrait, frames, poses };
})();
