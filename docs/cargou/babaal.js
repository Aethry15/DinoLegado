'use strict';
// Invocación independiente de la secuencia de ataques físicos del taller.
window.Babaal = (() => {
	const penalty = 10;
	const fps = 40,
		impact = 223,
		duration = 8;

	// Competencias aprendidas por el mismo Cargou. Sus efectos no forman parte de la invocación.
	const requirements = [
		{ id: 31308, name: 'Pantano', source: 'Agua' },
		{ id: 21307, name: 'Primavera precoz', source: 'Madera' },
		{ id: 61121, name: 'Invocador', source: 'PNJ' }
	];
	const skill = {
		id: 'babaal',
		race: 'cargou',
		type: 'I',
		tree: 'VANILLA',
		element: ['WATER', 'WOOD'],
		isBaseSkill: false,
		unlockedFrom: requirements.map(r => r.id)
	};
	const qualified = dino => dino.race === skill.race && skill.unlockedFrom.every(id => dino.skills?.includes(id));
	const knows = dino => qualified(dino) && dino.skills.includes(skill.id);
	function learn(dino) {
		if (dino.tree !== skill.tree || !qualified(dino) || dino.skills.includes(skill.id)) return dino;
		return { ...dino, skills: [...dino.skills, skill.id] };
	}
	const example = learn({ race: skill.race, tree: skill.tree, skills: skill.unlockedFrom });
	const canCast = caster => caster && caster.hp > 0 && !caster.escaped && knows(caster);

	// Equivalentes locales de TIME_FACTOR, Item.TEMPORAL_REDUCTION y las reglas
	// getOpponents/modifyInitiative de fightMethods.ts. Más espera = menos iniciativa.
	const timeFactor = 10,
		temporalReduction = 48;

	function resolve(fighters, casterId) {
		const caster = fighters.find(f => f.id === casterId);
		const fids = [];
		if (!canCast(caster)) return { fighters, steps: [] };
		const next = fighters.map(f => {
			if (f.hp <= 0 || f.escaped || f.attacker === caster.attacker || f.clanShieldOf !== undefined) return f;
			const factor = f.items.some(item => item.itemId === temporalReduction) ? 0.5 : 1;
			fids.push(f.id);
			return { ...f, time: f.time + penalty * timeFactor * factor };
		});
		return { fighters: next, steps: fids.length ? [{ action: 'notify', notification: 'InitDown', fids }] : [] };
	}

	// La paleta es exclusiva de Babaal. La burbuja de agua compartida no se modifica.
	const pearl = {
		'#5bcdff': '#f4f8fc',
		'#23749a': '#a2b9d2',
		'#9ce1ff': '#e7f1fb',
		'#000041': '#6982a6',
		'#000046': '#91a9c3'
	};
	const svg = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
	const { body, bubble, initDown } = window.babaalAssets;
	const whiteBubble = bubble
		.replace(/#[a-f0-9]{6}/gi, c => pearl[c.toLowerCase()] ?? c)
		.replaceAll('stop-opacity="0.23921569"', 'stop-opacity="0.52"');
	const art = {};
	const ready = Promise.all(
		Object.entries({ body, bubble: svg(whiteBubble), initDown: svg(initDown) }).map(async ([k, src]) => {
			const image = new Image();
			image.src = src;
			await image.decode();
			art[k] = image;
		})
	).then(() => {
		const mask = document.createElement('canvas');
		mask.width = 688;
		mask.height = 516;
		const g = mask.getContext('2d');
		g.drawImage(art.body, 0, 0, mask.width, mask.height);
		g.globalCompositeOperation = 'source-in';
		g.fillStyle = 'white';
		g.fillRect(0, 0, mask.width, mask.height);
		art.flash = mask;
	});

	const clamp = x => Math.min(1, Math.max(0, x));
	function ease(t, a, b) {
		const u = clamp((t - a) / (b - a));
		return u * u * (3 - 2 * u);
	}

	// Reconstruir desde la formación inicial permite retroceder o repetir sin acumular turnos.
	function sample(t, fighters, casterId) {
		if (!canCast(fighters.find(f => f.id === casterId)))
			return { blocked: true, frame: 0, fighters, steps: [], pose: { time: 0 } };
		const frame = t * fps;
		const charge = ease(frame, 80, 101) - ease(frame, 106, 114);
		const release = ease(frame, 104, 114) - ease(frame, 117, 135);
		const result = frame >= impact ? resolve(fighters, casterId) : { fighters, steps: [] };
		return {
			frame,
			...result,
			pose: {
				time: t,
				wind: charge,
				tilt: 0.15 * charge - 0.14 * release,
				compress: 0.5 * charge,
				shelter: 0.48 * charge,
				thrust: release,
				whip: release * 0.65
			}
		};
	}

	function aura(g, f, [x, y], scale) {
		if (f < 83 || f >= 135) return;
		g.save();
		g.translate(x, y - 12 * scale);
		g.scale(scale, scale);
		g.globalAlpha = ease(f, 83, 103) - ease(f, 112, 135);
		const glow = g.createRadialGradient(0, 0, 3, 0, 0, 40);
		glow.addColorStop(0, 'white');
		glow.addColorStop(0.48, '#aefbffdf');
		glow.addColorStop(1, '#39ccff00');
		g.fillStyle = glow;
		g.fillRect(-40, -40, 80, 80);
		g.restore();
	}

	function summon(g, f) {
		const drop = clamp((f - 108) / 63);
		const rise = f - 171;
		const shake = 1 - ease(f, 171, 184);
		const y = 15 - 500 * (1 - drop) + (rise > 0 ? Math.sin(rise * 1.7) * shake * 3 : 0);
		g.save();
		g.globalAlpha = 1 - ease(f, 220, impact);
		const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
		g.save();
		g.translate(243, 265);
		g.scale(157, 34);
		shadow.addColorStop(0, '#642007b8');
		shadow.addColorStop(1, '#64200700');
		g.fillStyle = shadow;
		g.globalAlpha *= drop;
		g.fillRect(-1, -1, 2, 2);
		g.restore();

		// Trayectorias fijas para que una captura en pausa coincida con la reproducción.
		for (let i = 0; i < 40; i++) {
			const age = f - 108 - ((i * 37) % 80);
			if (age < 0) continue;
			const x = 47 + ((i * 173) % 395) + 7 * Math.sin(age / 11 + i);
			const size = (18 + (i % 4)) * ease(age, 0, 7);
			const top = 304 - age * (3.2 + (i % 7) * 0.21);
			g.drawImage(art.bubble, x - size / 2, top, size, size);
		}
		g.drawImage(art.body, 78, y, 344, 258);
		if (f > 207) {
			g.globalAlpha *= ease(f, 207, 220);
			g.drawImage(art.flash, 78, y, 344, 258);
		}
		g.restore();
	}

	function draw(g, state, points, scale) {
		const { frame: f, steps } = state;
		if (f >= 108 && f < impact) summon(g, f);
		const age = f - impact;
		if (!steps.length || age >= 50) return;
		g.save();
		g.globalAlpha = 1 - ease(age, 31, 50);
		for (const id of steps[0].fids) {
			const [x, y] = points[id];
			g.drawImage(art.initDown, x - 9.55, y - 13 * scale - 14 - 32 * ease(age, 12, 50), 19.1, 28.65);
		}
		g.restore();
	}
	return { ready, duration, penalty, requirements, skill, learn, knows, example, resolve, sample, aura, draw };
})();
