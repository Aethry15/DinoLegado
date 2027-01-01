// Acciones de combate del Picori. Duraciones en segundos. El tiempo local se puede
// recorrer hacia delante o atrás sin depender de fotogramas anteriores.
const actions = [
	['stand', 'En espera', 1.8],
	['attack', 'Ataque', 2.4],
	['hit', 'Recibir daño', 1.8],
	['fly', 'Vuelo libre', 3],
	['air', 'Picotazo', 2.4],
	['guard', 'Defensa', 1.8],
	['dodge', 'Esquiva', 1.8],
	['big', 'Golpe fuerte', 2.4],
	['walk', 'Avance', 2.4],
	['run', 'Carrera', 1.8],
	['jump', 'Salto', 1.8],
	['jumpDown', 'Descenso', 1.8],
	['fall', 'Caída', 1.8],
	['land', 'Aterrizaje', 1.8],
	['cast', 'Concentración', 1.8],
	['release', 'Lanzamiento', 2.4],
	['special', 'Esquiva especial', 1.8],
	['sleep', 'Sueño', 3],
	['ill', 'Enfermedad', 2.4],
	['dead', 'Muerte', 3]
].map(([key, label, duration]) => ({ key, label, ms: Math.round(duration * 1000) }));
const sequenceLength = actions.reduce((sum, action) => sum + action.ms, 0);
// El anuncio pertenece al movimiento, no a cada impacto de la cadena.
function attackAnnouncement(key, t) {
	// Announce en el motor a 40 fps. 46 fotogramas y una salida de 0,2 s.
	const duration = 46 / 40 + 0.2;
	let label,
		start = 0;
	if (key === 'inti') {
		const combo = t >= 266 / 40;
		start = (combo ? 266 : 37) / 40;
		label = combo ? 'Multigolpe' : 'Inti';
	} else if (key === 'envol') {
		label = PicoriVuelo.skill.name;
	} else if (['attack', 'air', 'big', 'release'].includes(key)) {
		label = actions.find(a => a.key === key).label;
	} else return null;
	const elapsed = t - start;
	return elapsed >= 0 && elapsed < duration ? { label, elapsed, duration } : null;
}

function clipAt(selection, elapsed) {
	for (const action of actions) {
		if (selection === action.key || (selection === 'demo' && elapsed < action.ms))
			return { action, time: elapsed / 1000 };
		if (selection === 'demo') elapsed -= action.ms;
	}
	throw new RangeError('Fuera de la secuencia de combate');
}

// Las mismas curvas de aleteo se usan en la ficha de comparación y en la escena.
function flapAt(cycles) {
	const phase = (((cycles % 1) + 1) % 1) * fly.length;
	const i = Math.floor(phase);
	return fly[i] + (fly[(i + 1) % fly.length] - fly[i]) * (phase - i);
}
function pulse(t, a, b, c, d) {
	return E(t, a, b) - E(t, c, d);
}
function motion(t, mx) {
	const s = scaleFor(mx),
		phase = (t * tau * 5) / 3;
	return {
		s,
		x: 166,
		y: 211 - 18 * s - 3 + 2.7 * sin(phase) * s,
		shadowY: 211,
		shadow: 1,
		angle: 0.036 * sin(phase),
		wing: flapAt((t * 5) / 3 + 0.4),
		d: 0,
		blink: (t * 40 + 30) % 120 < 3,
		attacking: false,
		tilt: 0,
		nod: 0,
		fold: 0,
		tailDrop: 0,
		brace: 0,
		rest: 0,
		squash: 0,
		clock: t,
		dealt: 0,
		taken: 0,
		enemyPush: 0,
		enemyStep: 0,
		hitX: 318 - 10.5 * s,
		hitY: 211 - 11 * s
	};
}

// Aceleración y frenado breves, con velocidad constante en el tramo central.
function sprint(t, start, end) {
	const k = clamp((t - start) / (end - start));
	const ramp = 0.16;
	const edge = Math.min(k, 1 - k);
	const distance = (edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
	return { distance: k <= 0.5 ? distance : 1 - distance, speed: clamp(edge / ramp) };
}

// El Picori se impulsa con las alas. La posición del cuerpo respecto al suelo
// se mantiene al avanzar, golpear y retroceder, incluso con picos de distinto largo.
function groundRun(p, t, start, stop, back, end) {
	const out = sprint(t, start, stop);
	const home = sprint(t, back, end);
	const pace = out.speed - home.speed;
	const moving = Math.abs(pace);
	const low = pulse(t, 0, 0.11, end, end + 0.2);
	p.y += (p.shadowY - 17 * p.s - p.y) * low;
	p.angle = p.angle * (1 - low) + 0.12 * pace;
	p.wing += (flapAt(t * 4 + 0.4) - p.wing) * moving;
	p.fold = 0.22 * moving;
	p.d = 0.88 * out.speed;
	p.tailDrop = 0.23 * pace;
	p.rush = pace;
	return out.distance - home.distance;
}

// Se ancla el contacto a la punta del pico, incluso con el pico corto o el largo.
function peck(p, t, key, bill) {
	const heavy = key === 'big',
		peckDown = key === 'air',
		u = t - 1.2;
	const forward = groundRun(p, t, 0.52, 1.05, 1.48, 2.08);
	const windup = pulse(t, 0.11, 0.45, 0.52, 0.73);
	const thrust = pulse(u, -0.125, 0, 0.035, 0.255);
	const reach = [0, 21.9, 21.9, 18.3, 22.5, 15.3, 20.5][bill];
	const tipY = [0, 5.4, 5.4, 6.2, 9.6, 3.2, -1][bill];
	const fi = Math.floor(u * 40 + 0.00001) + 5;
	p.attacking = fi >= 0 && fi < strike.length;
	p.x += (p.hitX - reach * p.s - p.x) * forward - (heavy ? 22 : 10) * windup;
	p.hitY = p.y + tipY * p.s;
	p.angle -= 0.2 * windup;
	p.d = Math.max(p.d, forward * (1 - 0.4 * thrust));
	p.tilt = -0.25 * windup + 0.07 * thrust;
	if (peckDown) p.tilt -= 0.48 * pulse(t, 0.89, 1.08, 1.12, 1.2);
	p.nod = (heavy ? 14 : 7) * thrust;
	p.fold += 0.46 * windup;
	p.blink = false;
	if (p.attacking) {
		p.wing = strike[fi];
		p.angle = (strikeY[fi] + 9) * 0.024;
		p.x += (2.55 - strikeX[fi]) * 0.5 * p.s;
	}
	p.impact = u;
	p.power = heavy ? 32 : peckDown ? 24 : 18;
	if (u >= 0) {
		p.dealt = p.power;
		p.enemyPush = (heavy ? 19 : 10) * pulse(u, 0, 0.1, 0.11, 0.44);
	}
}

function travel(p, t, key) {
	if (key === 'run') {
		p.x += 84 * groundRun(p, t, 0.2, 0.84, 0.96, 1.6);
		return;
	}
	const glide = key === 'fly';
	const duration = glide ? 3 : 2.4;
	const phase = t / duration;
	const step = sin(pi * phase) ** 2;
	const velocity = sin(tau * phase);
	p.x += (glide ? 53 : 39) * step;
	p.angle += velocity * 0.11;
	p.d = 0.42 * Math.max(0, velocity);
	p.tilt = -0.08 * velocity;
	p.wing = flapAt((t * 5) / 3 + 0.4 + (glide ? 3 : 1) * phase);
	p.tailDrop = velocity * 0.25;
	if (glide) {
		const high = pulse(t, 0.12, 0.98, 2.02, 2.89);
		p.y -= high * (64 + 5 * sin(tau * t));
		p.shadow -= 0.52 * high;
		p.x += 13 * sin(phase * 2 * tau) * high;
		p.tilt += 0.23 * high;
	} else {
		p.y += step * 4 + 1.8 * sin(4 * tau * phase) * step;
		p.fold = 0.14 * step;
	}
}
function drop(p, t, key) {
	const jump = key === 'jump',
		falling = key === 'fall',
		descend = key === 'jumpDown';
	const up = jump ? 0.35 : 0.08;
	const apex = jump ? 0.73 : 0.54;
	const end = jump ? 1.12 : falling ? 0.96 : descend ? 1.18 : 1.04;
	const takeoff = pulse(t, 0.04, 0.24, 0.24, 0.44);
	const height = jump ? 54 : falling ? 70 : descend ? 62 : 31;
	const descent = clamp((t - apex) / (end - apex));
	const rise = jump ? 1 - (1 - clamp((t - up) / (apex - up))) ** 2 : E(t, up, apex);
	const lift = height * (rise - descent * descent);
	const impact = pulse(t, end - 0.09, end, end + 0.025, end + 0.25);
	const cushion = pulse(t, end - 0.17, end, end + 0.09, 1.72);
	const airborne = pulse(t, up, apex, apex, end);
	const bounce = falling ? 9 * Math.max(0, sin(pi * clamp((t - end) / 0.26))) : 0;
	p.y += p.s * (5 * cushion + 3 * impact + (jump ? 5 * takeoff : 0)) - lift - bounce;
	p.x += (descend ? 45 : jump ? 26 : falling ? -15 : 6) * pulse(t, up, end, end + 0.05, 1.77);
	p.angle += (falling ? -0.66 : 0.15) * airborne + 0.12 * impact;
	p.nod = 9 * impact;
	p.tilt = 0.32 * impact - (jump ? 0.29 : 0.12) * airborne;
	p.squash = 0.21 * impact + (jump ? 0.15 * takeoff : 0);
	p.shadow -= lift / 140;
	p.fold = (falling ? 0.8 : descend ? 0.46 : 0.19) * airborne;
	p.wing += ((jump ? 1.06 : -0.72) - p.wing) * airborne;
	p.tailDrop = 0.53 * airborne;
	p.blink = impact > 0.2 || (falling && airborne > 0.4);
	p.dust = t - end;
}

// El rival solo hace de referencia visual. La esquiva y el bloqueo no quitan PV.
function incoming(p, t, key, mx) {
	const u = t - 0.72;
	const brace = pulse(u, -0.43, -0.08, 0.13, 0.51);
	const recoil = pulse(u, -0.01, 0.09, 0.13, 0.49);
	p.enemyStep = pulse(t, 0.14, 0.29, 0.32, 0.6);
	p.impact = u;
	p.incoming = true;
	if (key === 'dodge' || key === 'special') {
		const q = clamp((u + 0.29) / 0.72),
			arc = 4 * q * (1 - q);
		const spin = key === 'special';
		p.y -= (spin ? 61 : 40) * arc;
		p.x -= (spin ? 9 : 32) * arc;
		p.angle -= spin ? tau * ease(q) : 0.35 * arc;
		p.shadow -= 0.49 * arc;
		p.fold = (spin ? 0.82 : 0.33) * arc;
		p.tilt = 0.22 * arc;
		p.evade = true;
		return;
	}
	if (key === 'guard') {
		p.brace = brace;
		p.angle -= 0.23 * brace;
		p.x -= 7 * recoil;
		p.nod = -7 * brace;
		p.blink = recoil > 0.1;
		p.block = true;
		return;
	}
	if (u < 0) return;
	const fatal = key === 'dead';
	p.power = fatal ? mx : 16;
	p.taken = p.power;
	const kick = pulse(u, 0, 0.09, 0.1, 0.34);
	p.blink = u < 0.38 || fatal;
	p.nod = -13 * kick;
	p.tilt = -0.44 * kick + 0.27 * pulse(u, 0.16, 0.38, 0.41, 0.7);
	p.wing += (1.1 - p.wing) * recoil;
	p.squash = 0.16 * kick;
	if (!fatal) {
		p.x -= 22 * pulse(u, 0, 0.14, 0.24, 0.95) + 3 * sin(92 * u) * Math.exp(-10 * u);
		p.y -= 10 * recoil - 6 * pulse(u, 0.17, 0.4, 0.46, 0.82);
		p.angle -= 0.48 * recoil;
		p.fold = 0.63 * pulse(u, 0.15, 0.36, 0.49, 0.86);
		p.tailDrop = 0.68 * recoil;
		return;
	}
	// Golpe, trayectoria balística y rebote. Tras asentarse, la postura es estática.
	const q = clamp(u / 0.63);
	const bounce = clamp((u - 0.63) / 0.25);
	const settle = E(u, 0.28, 0.67);
	p.clock = Math.min(t, 1.65);
	p.x = 166 - 32 * (1 - (1 - q) ** 2) - 4 * bounce;
	p.y = 211 - (18 * p.s + 3) * (1 - settle) - 10 * p.s * settle - 82 * q * (1 - q) - 22 * bounce * (1 - bounce);
	p.angle = -0.74 * sin(q * pi) + 0.13 * settle;
	p.tilt += 0.27 * settle;
	p.shadow = 1 - 0.45 * sin(q * pi) - 0.83 * settle;
	p.fold = settle;
	p.rest = settle;
	p.wing = 1.2 - 1.85 * settle;
	p.squash += 0.17 * pulse(u, 0.54, 0.64, 0.65, 0.78);
	p.dust = u - 0.63;
	p.defeated = true;
}

function resting(p, t, key) {
	const sick = key === 'ill';
	const slump = pulse(t, 0.05, 0.64, sick ? 1.72 : 2.36, sick ? 2.36 : 2.96);
	const breath = sin(tau * t * (sick ? 2.5 : 1));
	p.y += (211 - (sick ? 13 : 10.4) * p.s - p.y + 1.3 * breath) * slump;
	p.wing += (-0.56 - p.wing + 0.08 * breath) * slump;
	p.tilt += (sick ? 0.18 + 0.09 * breath : 0.24) * slump;
	p.nod = -4 * slump;
	p.angle += (0.05 - 0.03 * breath) * slump;
	p.fold = (sick ? 0.69 : 1) * slump;
	p.rest = (sick ? 0.71 : 1) * slump;
	p.blink = slump > 0.52 && (!sick || breath < 0.58);
	p.squash = 0.045 * breath * slump;
	p.condition = key;
	p.intensity = slump;
}
function magic(p, t, key) {
	const release = key === 'release';
	const charge = pulse(t, 0.08, 0.63, release ? 0.85 : 1.23, release ? 1.01 : 1.73);
	const fire = release ? pulse(t, 0.81, 1, 1.08, 1.46) : 0;
	p.x += 12 * fire - 8 * charge;
	p.y -= 19 * charge;
	p.angle += 0.21 * fire - 0.18 * charge;
	p.tilt += 0.12 * fire - 0.07 * charge;
	p.wing += (1.27 - p.wing) * charge + (-0.68 - p.wing) * fire;
	p.d = 0.68 * fire;
	p.nod = 11 * fire;
	p.charge = charge;
	p.blink = !release && charge > 0.9;
	p.attacking = fire > 0.25;
	if (release) {
		p.impact = t - 1.33;
		p.projectile = clamp((t - 0.9) / 0.43);
		p.enemyPush = 10 * pulse(t, 1.33, 1.41, 1.43, 1.65);
		p.power = 22;
		if (p.impact >= 0) p.dealt = p.power;
	}
}
function actionPose(key, t, mx, bill) {
	const p = motion(t, mx);
	switch (key) {
		case 'stand':
			break;
		case 'attack':
		case 'air':
		case 'big':
			peck(p, t, key, bill);
			break;
		case 'walk':
		case 'run':
		case 'fly':
			travel(p, t, key);
			break;
		case 'jump':
		case 'jumpDown':
		case 'fall':
		case 'land':
			drop(p, t, key);
			break;
		case 'hit':
		case 'guard':
		case 'dodge':
		case 'special':
		case 'dead':
			incoming(p, t, key, mx);
			break;
		case 'sleep':
		case 'ill':
			resting(p, t, key);
			break;
		case 'cast':
		case 'release':
			magic(p, t, key);
			break;
		default:
			throw new RangeError('Animación desconocida: ' + key);
	}
	return p;
}
