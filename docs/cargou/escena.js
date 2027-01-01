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
	await Promise.all(
		['LAND', 'VOLCAN', 'COLUMN', 'SHADE', 'ANNOUNCE', 'ANNOUNCE_TITLES'].map(
			async k => (images[k] = await img(refs[k]))
		)
	);
	const heads = await img(poses.hud);
	const layer = (w, h) => {
		const c = document.createElement('canvas');
		c.width = w;
		c.height = h;
		return c;
	};
	// El retrato lateral se recorta de la misma ficha con detalle. La figura sobre el terreno
	// conserva su propio dibujo simplificado y sus puntos de articulación.
	function cropPortrait(source, size = 108) {
		const c = layer(size, size),
			g = c.getContext('2d');
		g.scale(size / 108, size / 108);
		g.fillStyle = '#914122';
		g.fillRect(0, 0, 108, 108);
		g.imageSmoothingQuality = 'high';
		g.drawImage(source, -52, -16, 155, 135);
		c.full = source;
		return c;
	}
	async function makePortrait(i) {
		const { shell, foot } = Cargou.variants[i];
		const art = await img(
			'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cargou({ shell, body: foot, variant: i }))
		);
		return cropPortrait(art);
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
	function hud(g, id, damage, returnHit, allyHit = 0, wanwanHit = 0) {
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
					[
						36,
						1 - (n === 3 ? damage : n === 5 ? returnHit : n === 1 ? allyHit : n === 4 ? wanwanHit : 0),
						'#ffd526',
						'#a5641a'
					],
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
	// Estela breve a ras del suelo detrás del pie de quien corre.
	function trail(g, x, y, s, speed, t) {
		if (!speed) return;
		g.save();
		g.translate(x, y);
		g.scale(Math.sign(speed) * s, s);
		for (let j = 0; j < 4; j++) {
			const age = (t * 5 + j / 4) % 1;
			g.globalAlpha = 0.62 * Math.abs(speed) * (1 - age);
			g.fillStyle = j % 2 ? '#fff2c5' : '#d49953';
			g.beginPath();
			g.ellipse(-10 - 28 * age, -1 - (3 + j) * age, 1.6 + 2 * age, 1 + age, 0, 0, Math.PI * 2);
			g.fill();
		}
		g.restore();
	}
	function effects(g, m, s) {
		const { x, enemy, miss, dust } = m;
		// Las marcas en el suelo se quedan bajo el punto de aterrizaje.
		if (dust >= 0 && dust < 0.28) {
			const t = dust / 0.28;
			g.save();
			g.globalAlpha = 0.6 * (1 - t);
			for (let i = 0; i < 6; i++) {
				const side = i % 2 ? 1 : -1;
				g.fillStyle = i % 3 ? '#fff2c5' : '#d49858';
				g.beginPath();
				g.ellipse(
					x + side * (9 + 14 * t + i * 0.8) * s,
					211 - (i + 2) * t * s,
					(3 - t) * s,
					(2 - t) * s,
					0,
					0,
					Math.PI * 2
				);
				g.fill();
			}
			g.restore();
		}
		function text(str, x, y, color, stroke, t) {
			g.save();
			g.textAlign = 'center';
			g.lineJoin = 'round';
			g.globalAlpha = 1 - ease(t, 0.41, 0.64);
			g.font = 'bold 14px Trebuchet MS, Arial, sans-serif';
			g.strokeStyle = stroke;
			g.lineWidth = 2.6;
			g.fillStyle = color;
			g.strokeText(str, x, y);
			g.fillText(str, x, y);
			g.restore();
		}
		if (miss >= 0 && miss < 0.64) {
			g.save();
			g.globalAlpha = 1 - ease(miss, 0, 0.22);
			g.fillStyle = '#fffbe4';
			for (let i = 0; i < 3; i++) {
				const dx = 165 + 8 * i - miss * 60,
					dy = 211 - s * 10 + 5 * i;
				g.beginPath();
				g.moveTo(dx - 12, dy + 2);
				g.lineTo(dx + 16, dy - 3);
				g.lineTo(dx + 4, dy + 1);
				g.fill();
			}
			g.restore();
			text('¡Esquiva!', 166, 119 - 8 * ease(miss, 0, 0.36), '#fffde4', '#335a56', miss);
		}
		for (const { age, points, slam, dir, number } of m.hits) {
			if (age > 0.64) continue;
			const target = dir > 0 ? enemy : x;
			const cx = dir > 0 ? 318 - 11 * s : 166 + 9 * s,
				cy = 211 - 9 * s;
			if (age < 0.19) {
				g.save();
				g.translate(cx, cy);
				g.scale(dir * s, s);
				g.rotate(number === 1 ? -0.55 : 0.28);
				const k = age / 0.19;
				g.globalAlpha = 1 - k * k;
				if (slam) {
					g.lineWidth = 1.3;
					g.strokeStyle = '#fff8c5';
					g.beginPath();
					g.arc(0, 0, 5 + 14 * k, 0, 2 * Math.PI);
					g.stroke();
				}
				g.fillStyle = '#fff8d3';
				g.strokeStyle = '#dc631f';
				g.lineWidth = 0.85;
				g.beginPath();
				for (let i = 0; i < 16; i++) {
					const a = (i * Math.PI) / 8,
						r = (i % 2 ? 3 : 9 + 3 * (i % 3)) * (slam ? 1.34 : 1) * (1.1 - 0.57 * k);
					g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
				}
				g.closePath();
				g.stroke();
				g.fill();
				g.restore();
			}
			spark(g, cx, cy, age, s * (slam ? 1.15 : 0.84));
			text(
				String(points),
				target + (number === 1 ? 9 : 0),
				202 - 25 * s - 20 * ease(age, 0, 0.42) - Math.sin(Math.PI * clampAge(age)) * 4,
				'#fff9eb',
				'#971f19',
				age
			);
		}
	}
	function clampAge(t) {
		return Math.min(1, t / 0.28);
	}
	// Announce del motor a 40 fps. Se calcula desde el tiempo local para que
	// la imagen, la cenefa y el título coincidan también al retroceder.
	function announce(g, id, label, elapsed) {
		const duration = 46 / 40 + 0.2;
		if (elapsed < 0 || elapsed >= duration) return;
		const exit = Math.max(0, 1 - (duration - elapsed) / 0.2);
		const slide = (speed, delay = 0) => Math.pow(1 - speed * 0.8, Math.max(0, elapsed * 40 - delay)) + exit;
		const left = (488 - 400) / 2;
		const [row, pixels] = refs.ANNOUNCE_FRAMES[label];
		const width = pixels / 3;
		const end = left + 60 + width + 16;
		const bar = images.ANNOUNCE;
		g.save();
		g.beginPath();
		g.rect(left, 0, 400, 300);
		g.clip();
		g.drawImage(bar, end - bar.width - 160 * slide(0.5), 300 - bar.height);
		// La textura de ficha de Babaal mide 570 × 495 a resolución 3,36.
		const scale = 0.7 / 3.36;
		const w = 570 * scale,
			h = 495 * scale;
		// El Cargou tiene la boca a ras del suelo. Dejarla por encima de las letras.
		g.drawImage(portrait[id].full, left - w * slide(0.3), 300 - h - 6, w, h);
		const x = left + 60 - (width + 68) * slide(0.4, 10);
		g.drawImage(images.ANNOUNCE_TITLES, 0, row * 96, pixels + 18, 96, x - 3, 268, width + 6, 32);
		g.restore();
	}
	function heading(g, clip) {
		const { clips } = CargouMotion;
		g.save();
		g.translate(244, 29);
		g.fillStyle = '#522519e8';
		g.strokeStyle = '#f0bb61';
		g.lineWidth = 1;
		g.beginPath();
		g.roundRect(-78, -13, 156, 26, 5);
		g.fill();
		g.stroke();
		g.font = 'bold 13px Trebuchet MS, Arial, sans-serif';
		g.textAlign = 'center';
		g.fillStyle = '#fff1be';
		g.fillText(clip.label, 0, 4);
		for (const x of [-68, 68]) {
			g.save();
			g.translate(x, 0);
			g.rotate(Math.PI / 4);
			g.fillStyle = '#ffcf67';
			g.fillRect(-2.4, -2.4, 4.8, 4.8);
			g.restore();
		}
		clips.forEach((c, i) => {
			g.fillStyle = c === clip ? '#ffe458' : '#6e391f';
			g.strokeStyle = '#f5c973';
			g.beginPath();
			g.arc((i - 2.5) * 10, 19, 2.6, 0, 2 * Math.PI);
			g.fill();
			g.stroke();
		});
		g.restore();
	}
	// El objetivo lo resuelve la pasiva. Tanto la carrera como los PV siguen ese mismo resultado.
	function decoyMotion(turn, points, s, hp) {
		const { actor, target, age, focused } = turn;
		const { sprint } = CargouMotion;
		const run = sprint(age, -0.62, -0.01) - sprint(age, 0.09, 0.77);
		const [x, y] = points[actor],
			[tx, ty] = points[target];
		const distance = (focused ? 23 : 26) * s;
		points[actor] = [x + (tx + distance - x) * run, y + (ty - y) * run];
		const rush = -pulse(age, -0.62, -0.54, -0.08, -0.01) + pulse(age, 0.09, 0.18, 0.66, 0.77);
		const response = focused ? CargouMotion.sample('dano', Math.max(0, age + 0.75), s, hp) : null;
		const recoil = pulse(age, 0, 0.09, 0.16, 0.48);
		points[target][0] = response?.x ?? tx - 8 * s * recoil;
		return { rush, response, recoil };
	}
	function decoyLabel(g, turn, points, s) {
		const { actor, target, focused, age, index, damage } = turn;
		const [ax, ay] = points[actor],
			[x, y] = points[target];
		const title = poses.models[actor].name + ' → ' + (focused ? 'Cargou' : 'Rokky');
		g.save();
		g.textAlign = 'center';
		g.lineJoin = 'round';
		g.fillStyle = '#482015ed';
		g.strokeStyle = '#efb863';
		g.beginPath();
		g.roundRect(142, 21, 204, 47, 6);
		g.fill();
		g.stroke();
		g.font = 'bold 12px Trebuchet MS, sans-serif';
		g.fillStyle = '#ffd27e';
		const label = turn.cleansed ? 'Tras Estado Primario' : focused ? CaparazonSenuelo.skill.name : 'Objetivo libre';
		g.fillText(label, 244, 38);
		g.font = 'bold 15px Trebuchet MS, sans-serif';
		g.fillStyle = '#fff5d5';
		g.fillText(title, 244, 56);
		for (let i = 0; i < 3; i++) {
			g.fillStyle = i === index ? '#ffdd59' : '#773c25';
			g.beginPath();
			g.arc(232 + i * 12, 75, 3, 0, 2 * Math.PI);
			g.fill();
			g.stroke();
		}
		// La flecha identifica a quien inicia el asalto incluso durante la carrera.
		g.fillStyle = focused ? '#ffde63' : '#fff1d3';
		g.strokeStyle = '#702f17';
		g.lineWidth = 1.5;
		const top = ay - 32 * s - 7 + 2 * Math.sin(7 * age);
		g.beginPath();
		g.moveTo(ax - 6, top - 7);
		g.lineTo(ax + 6, top - 7);
		g.lineTo(ax, top);
		g.closePath();
		g.fill();
		g.stroke();
		spark(g, x + 10 * s, y - 10 * s, age, s);
		if (age >= 0 && age < 0.64) {
			g.globalAlpha = 1 - ease((age - 0.42) / 0.22);
			g.font = 'bold 14px Trebuchet MS, sans-serif';
			g.strokeStyle = '#971f19';
			g.fillStyle = '#fff9eb';
			g.lineWidth = 2.6;
			const yText = y - 30 * s - 18 * ease(age / 0.42);
			g.strokeText(String(damage), x, yText);
			g.fillText(String(damage), x, yText);
			if (turn.returned) {
				g.strokeStyle = '#2a471a';
				g.fillStyle = '#d9ff9e';
				const text = 'Espinas −' + turn.returned;
				const rx = Math.min(393, ax + 34),
					ry = ay - 22 * s - 14 * ease(age / 0.42);
				g.strokeText(text, rx, ry);
				g.fillText(text, rx, ry);
			}
		}
		g.restore();
	}
	function scene(
		canvas,
		{ id = 0, t = 0, hp = 150, land = 0, mode = 'duelo', first = 3, level = 3, wood = 20, training } = {}
	) {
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
		const action = CargouMotion.sample(mode, t, s, hp);
		// La ficha también dibuja la escena, pero no carga el módulo de invocación.
		const caster = mode === 'babaal' ? (training ?? Babaal.example) : null;
		const invocation = caster
			? Babaal.sample(
					t,
					points.map((_, id) => ({
						id,
						race: id === 5 ? caster.race : undefined,
						skills: id === 5 ? caster.skills : [],
						attacker: id === 5 || id < 2,
						hp,
						items: [],
						time: 0
					})),
					5
				)
			: null;
		const duel = mode === 'duelo',
			at = duel ? time : 0;
		const wind = pulse(at, 0.64, 0.92, 0.98, 1.18),
			thrust = pulse(at, 1.19, 1.43, 1.52, 1.78);
		const { sprint } = CargouMotion;
		const approach = sprint(at, 0.98, 1.45) - sprint(at, 1.54, 2.29);
		const lunge = sprint(at, 3.65, 4.06) - sprint(at, 4.19, 4.9);
		const hurt = pulse(at, 4.025, 4.1, 4.19, 4.59),
			back = pulse(at, 1.4, 1.48, 1.58, 1.9);
		const walk = pulse(at, 0.95, 1.09, 1.33, 1.51) + pulse(at, 1.55, 1.73, 2.18, 2.38);
		const shelter = pulse(at, 3.68, 4.01, 4.24, 4.6);
		const ax = 166 + (152 - 22.4 * s) * approach - wind * 3 * s - hurt * 6 * s;
		const bx = 318 - (152 - 22.9 * s) * lunge + back * 6 * s + 3 * pulse(at, 3.31, 3.6, 3.66, 3.85);
		points[5][0] = action?.x ?? ax;
		points[3][0] = action?.enemy ?? bx;
		const woodHit = mode === 'madera' ? CargouMadera.example(level, wood, hp) : null;
		const turn = mode === 'senuelo' || woodHit ? CaparazonSenuelo.sample(t, first, hp, woodHit) : null;
		const motion = turn && decoyMotion(turn, points, s, hp);
		const pose = invocation?.pose ??
			action?.pose ??
			motion?.response?.pose ?? { time, run: walk, wind, thrust, hit: hurt, shelter };
		const rush = action?.rush ?? (at < 1.54 ? walk : -walk);
		const enemyRush = action?.enemyRush ?? -pulse(at, 3.65, 3.72, 3.98, 4.06) + pulse(at, 4.19, 4.3, 4.8, 4.9);
		const grid = mode === 'grupo';
		for (let i = 0; i < 6; i++) {
			const width = i === 5 || (grid && i < 2) ? Cargou.width : poses.models[i].width;
			const distance = action ? (i === 5 ? action.height : i === 3 ? action.hop : 0) : 0;
			shade(g, ...points[i], width * (1 - Math.min(0.5, distance / 100)), s);
		}
		trail(g, ...points[5], s, rush, time);
		trail(g, ...points[3], s, enemyRush, time);
		if (turn) {
			trail(g, ...points[turn.actor], s, motion.rush, time);
			g.save();
			g.strokeStyle = turn.focused ? '#ffe45e' : '#fff4d4';
			g.lineWidth = 1.8;
			g.globalAlpha = 0.78 + 0.2 * Math.cos(8 * t);
			g.beginPath();
			g.ellipse(...points[turn.target], 19 * s, 6 * s, 0, 0, 2 * Math.PI);
			g.stroke();
			g.restore();
		}
		if (invocation) Babaal.aura(g, invocation.frame, points[5], s);
		const order = [0, 2, 3, 5, 1, 4];
		if (turn) order.sort((a, b) => points[a][1] - points[b][1]);
		for (const i of order) {
			const [x, y] = points[i];
			if (i === 5)
				sprite(g, id, x, y - (action?.height ?? motion?.response?.height ?? s * Math.sin(hurt * Math.PI) * 2), s, pose);
			else if (grid && i < 2) sprite(g, (id + (i ? 3 : 1)) % 13, x, y, s, { time: time + i + 0.58 });
			else {
				const m = poses.models[i],
					running = turn ? turn.actor === i && motion.rush : i === 3 && enemyRush,
					stunned = turn ? turn.target === i && motion.recoil > 0.22 : i === 3 && (action?.stun ?? back) > 0.22,
					a = running ? m.run : stunned ? m.hit : m.stand;
				const [n, dx, dy] = a[(Math.floor(time * 40) + i * 7) % a.length],
					f = frames[n],
					k = s / poses.N;
				const hop = i === 3 ? (action?.hop ?? back * 3 * s) : 0;
				g.drawImage(f, x + dx * k, y + dy * k - hop, f.width * k, f.height * k);
			}
		}
		if (turn) {
			decoyLabel(g, turn, points, s);
			const lost = i => (turn.losses[i] ?? 0) / hp;
			hud(g, id, lost(3), lost(5), lost(1), lost(4));
			return turn;
		}
		if (invocation) {
			Babaal.draw(g, invocation, points, s);
			announce(g, id, 'Babaal', (invocation.frame - 37) / 40);
			hud(g, id, 0, 0);
			return invocation;
		}
		if (action) {
			effects(g, action, s);
			if (action.outgoing) {
				// Un solo anuncio al inicio de la cadena, incluso con tres contactos.
				const first = action.clip.contacts[0] / CargouMotion.fps;
				announce(g, id, action.clip.label, action.pose.time - Math.max(0, first - 1));
			} else heading(g, action.clip);
			hud(g, id, action.loss, action.received);
			return;
		}
		spark(g, bx - 9 * s, 211 - 11 * s, at - 1.41, s);
		spark(g, ax + 10 * s, 211 - 9 * s, at - 4.03, s);
		if (duel) announce(g, id, 'Ataque', at - 0.41);
		hud(g, id, 0.13 * pulse(at, 1.42, 1.51, 5.91, 6.32), 0.08 * pulse(at, 4.04, 4.15, 5.91, 6.32));
		if (grid) {
			g.drawImage(portrait[(id + 1) % 13], 4.5, 4.5, 34, 34);
			g.drawImage(portrait[(id + 3) % 13], 4.5, 84.5, 34, 34);
		}
	}
	return { scene, layer, sprite, shade, images, portrait, cropPortrait, makePortrait, frames, poses, announce };
})();
