'use strict';
// Los tiempos son locales. El visor y la exportación utilizan las mismas poses.
window.CargouMotion = (() => {
	const fps = 20;
	const clips = [
		{ key: 'embestida', label: 'Ataque', count: 48, contacts: [20] },
		{ key: 'esquiva', label: 'Esquiva', count: 40, contacts: [] },
		{ key: 'golpe', label: 'Golpe de concha', count: 48, contacts: [24] },
		{ key: 'multigolpe', label: 'Multigolpe', count: 64, contacts: [17, 25, 35] },
		{ key: 'dano', label: 'Recibir daño', count: 40, contacts: [15] },
		{ key: 'muerte', label: 'Muerte', count: 56, contacts: [15] }
	];
	let frames = 0;
	for (const clip of clips) {
		clip.first = frames;
		frames += clip.count;
	}
	const clamp = v => Math.min(1, Math.max(0, v));
	function ease(t, from, to) {
		const k = clamp((t - from) / (to - from));
		return k * k * (3 - 2 * k);
	}
	const swell = (t, a, b, c, d) => ease(t, a, b) - ease(t, c, d);
	// Acelera al arrancar y frena al llegar. En el tramo central la velocidad es constante.
	function sprint(t, start, end) {
		const k = clamp((t - start) / (end - start));
		const ramp = 0.16;
		const edge = Math.min(k, 1 - k);
		const distance = (edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
		return k <= 0.5 ? distance : 1 - distance;
	}
	function arc(t, start, end) {
		const k = clamp((t - start) / (end - start));
		return 4 * k * (1 - k);
	}
	function length(key) {
		if (key === 'babaal') return Babaal.duration;
		if (key === 'senuelo' || key === 'madera') return CaparazonSenuelo.duration;
		if (key === 'serie') return frames / fps;
		return (clips.find(c => c.key === key)?.count ?? 128) / fps;
	}
	function locate(mode, t) {
		if (mode === 'serie') {
			const frame = Math.min(frames - 1, Math.floor(Math.max(0, t) * fps + 1e-7));
			const clip = clips.find(c => frame < c.first + c.count);
			return { clip, t: Math.max(0, t - clip.first / fps) };
		}
		const clip = clips.find(c => c.key === mode);
		return clip ? { clip, t: Math.max(0, t) } : null;
	}
	// El anclaje se desplaza por el suelo y la altura se calcula por separado.
	function sample(mode, seconds, s = 1, hp = 150) {
		const current = locate(mode, seconds);
		if (!current) return null;
		const { clip, t } = current;
		const key = clip.key;
		const combo = key === 'multigolpe',
			heavy = key === 'golpe',
			dodge = key === 'esquiva',
			dead = key === 'muerte';
		const incoming = dodge || dead || key === 'dano';
		const pose = { time: t };
		const pulse = (a, b, c, d) => swell(t, a, b, c, d);
		let x = 166,
			height = 0,
			enemy = 318,
			rush = 0,
			enemyRush = 0,
			hop = 0,
			stun = 0,
			dust = -1,
			miss = -1;
		const hits = [];
		const chain = mode === 'serie';
		const total = chain ? Math.round(hp * 0.13) : 0;
		let loss = 0,
			received = 0;
		// Los valores de daño son ilustrativos y se acumulan solo en la demostración.
		const amount = (c, i) =>
			Math.max(
				1,
				Math.round(
					hp *
						({ embestida: 0.12, golpe: 0.19, multigolpe: [0.055, 0.055, 0.09][i], dano: 0.13, muerte: 1 }[c.key] ?? 0)
				)
			);
		if (chain) {
			for (const c of clips) {
				if (c === clip) break;
				for (const i of c.contacts.keys()) {
					if (c.key === 'dano') received += total;
					else loss += amount(c, i);
				}
			}
		}
		if (!incoming) {
			const last = clip.contacts.at(-1) / fps;
			const first = clip.contacts[0] / fps;
			const approach = sprint(t, first - 0.55, first - 0.02) - sprint(t, last + 0.15, last + 0.75);
			rush =
				pulse(first - 0.55, first - 0.45, first - 0.12, first - 0.02) -
				pulse(last + 0.15, last + 0.26, last + 0.64, last + 0.75);
			const brace = pulse(0.16, first - 0.5, first - 0.38, first - 0.1);
			const pull = pulse(first - 0.38, first - 0.17, first - 0.14, first);
			pose.wind = 0.82 * brace + 0.56 * pull;
			pose.run = Math.abs(rush);
			pose.compress = 0.22 * brace;
			x += approach * (152 - 25 * s) - 5 * s * brace;
			// Durante todo el ataque se apoya el pie. Solo giran la concha y las antenas.
			for (const [i, frame] of clip.contacts.entries()) {
				const u = t - frame / fps;
				const slam = heavy || (combo && i === 2);
				const recoil = swell(u, 0, 0.085, 0.12, slam ? 0.46 : 0.3);
				const thrust = swell(u, -0.16, 0, 0.045, 0.21);
				const pre = swell(u, slam ? -0.36 : -0.25, -0.15, -0.13, -0.02);
				const power = slam ? 1 : 0.56;
				const roll = slam ? swell(u, -0.21, -0.01, 0.055, 0.27) : 0;
				pose.roll = (pose.roll || 0) + roll;
				pose.thrust = (pose.thrust || 0) + (slam ? 0.12 : 1) * thrust;
				pose.compress += 0.36 * pre + 0.18 * recoil;
				pose.shelter = (pose.shelter || 0) + 0.75 * roll;
				pose.whip = (pose.whip || 0) + 0.75 * recoil - pre;
				x += s * ((slam ? 5 : 2) * thrust - (combo ? 7 : 3) * pre - 4 * recoil);
				enemy += s * power * (12 * recoil + 1.6 * Math.sin(80 * u) * recoil);
				hop += s * power * arc(u, 0, 0.31) * 8;
				stun = Math.max(stun, recoil);
				if (u >= -1e-7) {
					const points = amount(clip, i);
					loss += points;
					hits.push({ age: Math.max(0, u), points, slam, dir: 1, number: i });
				}
			}
		} else {
			const u = t - 0.75;
			const attack = sprint(t, 0.24, 0.74) - sprint(t, 0.84, 1.46);
			enemy -= (152 - 23 * s) * attack - 4 * pulse(0.06, 0.2, 0.23, 0.33);
			enemyRush = -pulse(0.24, 0.32, 0.66, 0.74) + pulse(0.84, 0.94, 1.36, 1.46);
			if (dodge) {
				const lift = arc(t, 0.5, 1.14);
				const land = pulse(1.06, 1.15, 1.18, 1.36);
				const prep = pulse(0.27, 0.47, 0.5, 0.59);
				pose.compress = 0.95 * prep + land;
				pose.shelter = 0.32 * lift;
				pose.tilt = -0.36 * lift + 0.18 * land;
				pose.whip = -0.8 * lift + land * 0.8;
				height = (28 + 11 * s) * lift + 3 * s * arc(t, 1.22, 1.48);
				x -= (15 + 10 * s) * pulse(0.5, 0.99, 1.17, 1.77);
				pose.run = 0.6 * pulse(1.22, 1.35, 1.64, 1.78);
				dust = t - 1.14;
				miss = u;
			} else if (u >= -1e-7) {
				const kick = swell(u, 0, 0.065, 0.125, 0.36);
				const stop = dead ? 0.51 : 0.32;
				const settle = swell(u, stop - 0.08, stop, stop + 0.035, stop + 0.2);
				const travel = clamp(u / stop);
				const slide = 1 - (1 - travel) ** 2;
				const returnHome = dead ? 0 : ease(u, 0.53, 1.06);
				x -= (dead ? 22 + 7 * s : 13 + 4 * s) * (slide - returnHome);
				x += 1.7 * Math.sin(90 * u) * kick;
				height = (dead ? 12 : 6) * s * arc(u, 0, stop) + s * (dead ? 3.7 : 1.8) * arc(u, stop, stop + 0.23);
				pose.hit = kick;
				pose.shelter = 0.61 * swell(u, 0, 0.1, 0.3, 0.6);
				pose.tilt = -(dead ? 0.52 : 0.32) * arc(u, 0, stop) + 0.13 * settle;
				pose.compress = settle;
				pose.whip = kick - 0.85 * settle;
				pose.run = dead ? 0 : 0.6 * swell(u, 0.52, 0.65, 0.9, 1.06);
				if (dead) {
					pose.fall = ease(u, 0.22, 0.79);
					pose.time = Math.min(0.75 + Math.max(0, u), 1.65);
				}
				dust = u - stop;
				const points = dead ? hp - received : amount(clip, 0);
				received += points;
				hits.push({ age: Math.max(0, u), points, slam: dead, dir: -1, number: 0 });
			}
		}
		return {
			clip,
			outgoing: !incoming,
			pose,
			x,
			height,
			enemy,
			rush,
			enemyRush,
			hop,
			stun,
			hits,
			dust,
			miss,
			loss: clamp(loss / hp),
			received: clamp(received / hp)
		};
	}
	return { clips, fps, frames, length, locate, sample, sprint };
})();
