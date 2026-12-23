// Invocación exclusiva del taller. El reloj de la repetición se puede rebobinar.
window.PicoriInti = (() => {
	const art = new Image();
	art.src = './assets/Inti.png';
	const duration = 11;
	const blessingTime = 5.575;

	// Identificadores del árbol normal de DinoLegado. Invocador lo enseña el PNJ de la raza.
	const requirements = [
		{ id: 11311, name: 'Combustión', source: 'Fuego' },
		{ id: 41309, name: 'Zancadilla', source: 'Rayo' },
		{ id: 61121, name: 'Invocador', source: 'PNJ' }
	];
	const skill = {
		id: 'inti',
		race: 'picori',
		type: 'I',
		tree: 'VANILLA',
		element: ['FIRE', 'LIGHTNING'],
		isBaseSkill: false,
		unlockedFrom: requirements.map(r => r.id)
	};
	const qualified = dino => dino.race === skill.race && skill.unlockedFrom.every(id => dino.skills?.includes(id));
	const knows = dino => qualified(dino) && dino.skills.includes(skill.id);
	function learn(dino) {
		if (dino.tree !== skill.tree || !qualified(dino) || dino.skills.includes(skill.id)) return dino;
		return { ...dino, skills: [...dino.skills, skill.id] };
	}

	// Una marca por bando y combate. El multiplicador se consulta sin modificar la base.
	function newFight() {
		const teams = new Set();
		function cast(caster) {
			if (
				!knows(caster) ||
				caster.escaped ||
				!(caster.hp > 0) ||
				typeof caster.attacker !== 'boolean' ||
				teams.has(caster.attacker)
			)
				return false;
			teams.add(caster.attacker);
			return true;
		}
		function multihit(fighter) {
			return fighter.multihit * (teams.has(fighter.attacker) ? 1.1 : 1);
		}
		// Mismo centrado y límite que getFighterMultihit en el servidor.
		function chance(fighter) {
			return Math.min(0.9, Math.max(0, multihit(fighter) - 1));
		}
		return { cast, multihit, chance };
	}

	// El primer asalto es normal. Cada tirada exitosa encadena otro golpe.
	function combo(fight, caster, rolls) {
		let hits = 1;
		for (const roll of rolls) {
			if (roll >= fight.chance(caster)) break;
			hits++;
		}
		return hits;
	}
	// Tiradas fijas para que cada reproducción muestre el mismo ejemplo.
	const caster = learn({
		race: 'picori',
		tree: 'VANILLA',
		skills: skill.unlockedFrom,
		hp: 150,
		attacker: true,
		multihit: 1.2
	});
	const fight = newFight();
	fight.cast(caster);
	const hitCount = combo(fight, caster, [0.12, 0.27, 0.18, 0.7]);
	const firstHit = 7.55;
	const interval = 0.5;
	const contacts = Array.from({ length: hitCount }, (_, i) => firstHit + i * interval);

	function pose(t, pv, bill) {
		const p = motion(t, pv);
		p.blessed = t >= blessingTime;
		p.hits = contacts.filter(at => at <= t).length;
		p.approach = 0;
		if (t >= 1.78 && t < 3.52) magic(p, t - 1.78, 'cast');
		if (t < 6.55) return p;

		// Una sola carrera. Entre picotazos recoge el cuerpo sin despegarse del suelo.
		const near = contacts.reduce((a, b) => (Math.abs(t - b) < Math.abs(t - a) ? b : a));
		const u = t - near;
		const strikePose = motion(t, pv);
		peck(strikePose, 1.2 + Math.max(-0.14, Math.min(0.24, u)), 'attack', bill);
		const forward = groundRun(p, t - 6.55, 0.32, 0.86, 2.83, 3.45);
		p.approach = forward;
		const thrust = pulse(u, -0.16, 0, 0.035, 0.23);
		p.x += (strikePose.x - p.x - 10 * p.s * (1 - thrust)) * forward;
		p.nod = strikePose.nod;
		p.d = Math.max(p.d, forward * (1 - 0.4 * thrust));
		p.attacking = strikePose.attacking && u >= -0.125 && u < 0.25;
		if (p.attacking) {
			p.wing = strikePose.wing;
			p.angle = strikePose.angle;
			p.blink = false;
		}
		p.power = strikePose.power;
		p.hitY = strikePose.hitY;
		p.dealt = p.power * p.hits;
		if (p.hits) {
			p.impact = t - contacts[p.hits - 1];
			p.enemyPush = 10 * pulse(p.impact, 0, 0.1, 0.11, 0.38);
		}
		return p;
	}

	function title(ctx, text, y) {
		ctx.textAlign = 'center';
		ctx.font = '17px Impact, "Arial Narrow", sans-serif';
		ctx.strokeStyle = '#39170d';
		ctx.fillStyle = '#fff1be';
		ctx.lineWidth = 3;
		ctx.lineJoin = 'round';
		ctx.strokeText(text, 244, y);
		ctx.fillText(text, 244, y);
	}

	function bless(ctx, t, allies) {
		const u = t - blessingTime;
		if (u < 0 || u > 1.47) return;
		ctx.save();
		ctx.globalAlpha = pulse(u, 0, 0.11, 1.17, 1.47);
		title(ctx, 'MULTIGOLPE +10 %', 47);
		for (const [x, y] of allies) {
			ctx.save();
			ctx.translate(x, y - 50 - 12 * E(u, 0, 1.42));
			ctx.fillStyle = '#ffd45b';
			ctx.strokeStyle = '#7d380c';
			ctx.lineWidth = 1.25;
			ctx.beginPath();
			for (let i = 0; i < 24; i++) {
				const r = i % 2 ? 5 : i % 4 ? 8 : 10;
				ctx.lineTo(r * cos((i * pi) / 12), r * sin((i * pi) / 12));
			}
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = '#fff4c0';
			ctx.beginPath();
			ctx.arc(0, 0, 4, 0, tau);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		}
		ctx.restore();
	}
	function draw(ctx, t, p, loc, zoomed) {
		ctx.save();
		ctx.beginPath();
		ctx.rect(34, 0, 420, 300);
		ctx.clip();
		const dim = pulse(t, 0.95, 1.5, 5.25, 5.75);
		ctx.fillStyle = 'rgba(40,10,18,' + dim * 0.57 + ')';
		ctx.fillRect(34, 0, 420, 300);
		if (t >= 2.7 && t < 5.58) {
			ctx.save();
			ctx.globalAlpha = 1 - E(t, 5.12, 5.58);
			const y = 21 - 500 * (1 - E(t, 2.7, 4.275));
			ctx.drawImage(art, 80, y, 328, 246);
			for (let i = 0; i < 48; i++) {
				const k = (t * 0.8 + i * 0.618) % 1;
				const x = 244 + (i % 2 ? 1 : -1) * (60 + 114 * (0.5 + 0.5 * sin(i * 2.29))) + 12 * sin(k * 4 + i);
				ctx.fillStyle = i % 2 ? '#ffe699' : '#ef8e36';
				ctx.beginPath();
				ctx.ellipse(x, 296 - 236 * k, 1.45 * sin(pi * k), 3.3 * sin(pi * k), 0.35, 0, tau);
				ctx.fill();
			}
			ctx.restore();
			ctx.fillStyle = 'rgba(255,233,176,' + 0.58 * pulse(t, 5.12, 5.38, 5.38, 5.58) + ')';
			ctx.fillRect(34, 0, 420, 300);
		}
		if (p.blessed) {
			const allies = zoomed
				? [[244 + (p.x - 223) * 1.35, 150 + (p.shadowY - 149) * 1.35]]
				: [loc[0], [p.x, p.shadowY], loc[1]];
			bless(ctx, t, allies);
		}
		ctx.restore();
	}
	return { art, duration, requirements, skill, learn, knows, newFight, combo, pose, draw, bless };
})();
