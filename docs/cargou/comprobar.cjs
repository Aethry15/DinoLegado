// Validación local. Con --exportar se regeneran los PNG de las 13 variantes.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const timeline = require('./combate/Secuencias/tiempos.json');
const base = (...args) => path.join(__dirname, ...args);
const write = process.argv.includes('--exportar');

// --animar genera las vistas previas desde el mismo canvas que se muestra al jugar.
async function animate(page, mode, name) {
	const sharp = require(require.resolve('sharp', { paths: [base('../../app/server')] }));
	const { frames, fps } = await page.evaluate(
		key => ({ frames: Math.round(CargouMotion.length(key) * CargouMotion.fps), fps: CargouMotion.fps }),
		mode
	);
	const width = 610,
		height = 375,
		stride = width * height * 4;
	const rgba = Buffer.alloc(frames * stride);
	for (let i = 0; i < frames; i += 8) {
		const parts = await page.evaluate(
			async ({ i, width, height, mode, frames, fps }) => {
				const a = await window.Batalla,
					c = a.layer(width, height);
				return Array.from({ length: Math.min(8, frames - i) }, (_, j) => {
					a.scene(c, { t: (i + j) / fps, mode, hp: 150, id: 0 });
					return c.toDataURL().split(',')[1];
				});
			},
			{ i, width, height, mode, frames, fps }
		);
		await Promise.all(
			parts.map(async (data, j) => {
				const frame = await sharp(Buffer.from(data, 'base64')).ensureAlpha().raw().toBuffer();
				assert.equal(frame.length, stride);
				frame.copy(rgba, (i + j) * stride);
			})
		);
	}
	const raw = { width, height: height * frames, pageHeight: height, channels: 4 };
	const delay = Array(frames).fill(1000 / fps);
	for (const [format, settings] of Object.entries({
		gif: { effort: 4, dither: 0.15, interPaletteMaxError: 6 },
		webp: { lossless: true, effort: 3 }
	})) {
		const file = base('combate', name + '.' + format);
		await sharp(rgba, { raw })
			[format]({ loop: 0, delay, ...settings })
			.toFile(file);
		const meta = await sharp(file, { animated: true }).metadata();
		assert.equal(meta.width, width);
		assert.equal(meta.pageHeight, height);
		assert.equal(
			meta.delay.reduce((a, b) => a + b, 0),
			(1000 * frames) / fps
		);
		console.log(format, meta.pages, 'fotogramas codificados en', frames / fps, 's');
	}
}

async function checkAnnouncements(page) {
	const count = await page.evaluate(async () => {
		const { layer, scene, images, portrait } = await Batalla;
		const stage = layer(488, 300),
			ctx = stage.getContext('2d');
		const calls = [];
		const draw = ctx.drawImage;
		ctx.drawImage = function (image, ...args) {
			if (image === images.ANNOUNCE || image === images.ANNOUNCE_TITLES || portrait.some(p => p.full === image))
				calls.push({ image, args });
			draw.call(this, image, ...args);
		};
		function check(id, mode, t, label, land = 0) {
			calls.length = 0;
			scene(stage, { id, mode, t, land, hp: land ? 250 : 100 });
			const context = Cargou.variants[id].name + ' · ' + mode + ' · ' + t;
			if (!label) {
				if (calls.length) throw Error('Anuncio inesperado en ' + context);
				return;
			}
			const [bar, full, text] = calls;
			if (
				calls.length !== 3 ||
				bar.image !== images.ANNOUNCE ||
				full.image !== portrait[id].full ||
				text.image !== images.ANNOUNCE_TITLES
			)
				throw Error('Capas del anuncio en ' + context);
			const [row, pixels] = cargouResources.ANNOUNCE_FRAMES[label];
			if (text.args[1] !== row * 96 || Math.abs(bar.args[0] + bar.image.width - (120 + pixels / 3)) > 1)
				throw Error('Rótulo o cenefa en ' + context);
			if (
				full.args.length !== 4 ||
				Math.abs(full.args[0] - 44) > 1 ||
				Math.abs(full.args[2] / full.args[3] - 190 / 165) > 0.001
			)
				throw Error('Retrato recortado o deformado en ' + context);
		}
		for (const id of Cargou.variants.keys()) {
			for (const land of [0, 1]) {
				check(id, 'embestida', 1, 'Ataque', land);
				check(id, 'golpe', 1.2, 'Golpe de concha', land);
				check(id, 'multigolpe', 0.85, 'Multigolpe', land);
				check(id, 'duelo', 1.47, 'Ataque', land);
				check(id, 'babaal', 1.7, 'Babaal', land);
			}
		}
		for (const clip of CargouMotion.clips) {
			const label = ['embestida', 'golpe', 'multigolpe'].includes(clip.key) ? clip.label : null;
			check(0, 'serie', clip.first / CargouMotion.fps + 0.9, label);
		}
		for (const [mode, t] of [
			['multigolpe', 1.75],
			['duelo', 4.1],
			['babaal', 4.95],
			['reposo', 1],
			['grupo', 1]
		])
			check(0, mode, t);
		return portrait.length;
	});
	assert.equal(count, 13);
	console.log('Anuncios OK · 13 retratos completos, 2 escenarios, 4 rótulos y un aviso por cadena.');
}

async function checkBabaal(page) {
	const trained = await page.evaluate(async () => {
		const { skill, learn, knows, sample, resolve } = Babaal;
		const required = [31308, 21307, 61121];
		const base = { race: 'cargou', tree: 'VANILLA', attacker: true, hp: 150, time: 0, items: [], id: 1 };
		const rival = { ...base, id: 2, attacker: false };
		const check = (valid, why) => {
			if (!valid) throw Error('Babaal · ' + why);
		};
		check(!skill.isBaseSkill && skill.element.join() === 'WATER,WOOD', 'ramas de la invocación');
		for (let mask = 0; mask < 8; mask++) {
			const dino = { ...base, skills: required.filter((_, i) => mask & (1 << i)) };
			const attempt = learn(dino);
			check(knows(attempt) === (mask === 7), 'requisitos ' + mask);
			check(learn(attempt) === attempt, 'aprendizaje único');
			check(!resolve([dino, rival], 1).steps.length, 'requiere haber aprendido Babaal');
			const result = sample(6.1, [attempt, rival], 1);
			check(result.steps.length === (mask === 7 ? 1 : 0), 'activación ' + mask);
			if (mask !== 7) {
				check(result.blocked && result.frame === 0 && result.fighters[1].time === 0, 'sin animación ni penalización');
				check(
					!resolve([{ ...dino, skills: [...dino.skills, skill.id] }, rival], 1).steps.length,
					'requisitos incompletos'
				);
			}
		}
		for (const id of required) {
			const previous = required.filter(n => n !== id);
			check(knows(learn({ ...base, skills: [...previous, id] })), 'última competencia ' + id);
		}
		check(!knows(learn({ ...base, skills: required, race: 'picori' })), 'otra raza');
		check(!knows(learn({ ...base, skills: required, tree: 'ETHER' })), 'árbol de éter');
		const separated = [{ ...base, skills: [31308, 61121] }, { ...base, id: 3, skills: [21307] }, rival];
		check(!resolve(separated, 1).steps.length, 'no se comparten los requisitos');
		const caster = learn({ ...base, skills: required });
		for (const status of [{ escaped: true }, { hp: 0 }])
			check(!resolve([{ ...caster, ...status }, rival], 1).steps.length, 'invocador fuera de combate');
		const { scene, layer } = await Batalla;
		const blocked = scene(layer(488, 300), { mode: 'babaal', t: 4.95, training: separated[0] });
		check(blocked.blocked && !blocked.steps.length && !blocked.frame, 'sin animación al adelantar');
		return { race: caster.race, skills: caster.skills };
	});
	const fighters = [
		{ id: 11, attacker: true, ...trained },
		{ id: 12, attacker: true },
		{ id: 21, attacker: false, ...trained },
		{ id: 22, attacker: false, items: [{ itemId: 48 }] },
		{ id: 23, attacker: false, hp: 0 },
		{ id: 24, attacker: false, escaped: true },
		{ id: 25, attacker: false, clanShieldOf: 21 }
	].map(f => ({ hp: 120, energy: 70, items: [], status: ['poison'], time: 15, ...f }));
	const [before, hit, replay, reversed, none, original] = await page.evaluate(team => {
		const at = t => Babaal.sample(t, team, 11);
		return [at(222 / 40), at(223 / 40), at(8), Babaal.resolve(team, 21), Babaal.resolve(team.slice(0, 2), 11), team];
	}, fighters);
	assert.deepEqual(original, fighters);
	assert.deepEqual(before.fighters, fighters);
	assert.deepEqual(before.steps, []);
	const notify = fids => [{ action: 'notify', notification: 'InitDown', fids }];
	for (const result of [hit, replay]) {
		assert.deepEqual(result.steps, notify([21, 22]));
		assert.deepEqual(
			result.fighters,
			fighters.map(f => ({
				...f,
				time: f.time + (f.id === 21 ? 100 : f.id === 22 ? 50 : 0)
			}))
		);
	}
	assert.deepEqual(reversed.steps, notify([11, 12]));
	assert.deepEqual(
		reversed.fighters,
		fighters.map(f => ({ ...f, time: f.time + (f.attacker ? 100 : 0) }))
	);
	assert.deepEqual(none, { fighters: fighters.slice(0, 2), steps: [] });

	await page.selectOption('#mode', 'babaal');
	assert.equal(await page.locator('#seek').getAttribute('max'), '8');
	const requirements = page.locator('#babaalSkills input');
	assert.equal(await requirements.count(), 3);
	for (const [i, name] of ['Pantano', 'Primavera precoz', 'Invocador'].entries()) {
		await requirements.nth(i).uncheck();
		assert((await page.locator('#babaalState').innerText()).includes(name));
		assert(await page.locator('#play').isDisabled());
		assert(await page.locator('#seek').isDisabled());
		await page.selectOption('#mode', 'madera');
		assert(await page.locator('#play').isEnabled());
		await page.selectOption('#mode', 'babaal');
		assert(await page.locator('#reset').isDisabled());
		await requirements.nth(i).check();
		assert(await page.locator('#play').isEnabled());
		assert.equal(await page.locator('#babaalState').innerText(), 'Babaal aprendida');
	}
	const seek = t =>
		page.locator('#seek').evaluate((slider, time) => {
			slider.value = time;
			slider.dispatchEvent(new Event('input'));
		}, t);
	await seek(6.1);
	assert.match(await page.locator('#summon').innerText(), /−10 .*3 rivales/);
	await seek(4.95);
	assert.match(await page.locator('#summon').innerText(), /reducirá en 10/);
	await page.setViewportSize({ width: 390, height: 844 });
	assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Babaal en móvil');
	await page.setViewportSize({ width: 1120, height: 844 });
	await page.evaluate(async () => {
		const { scene, layer } = await Batalla;
		const canvas = layer(488, 300);
		// Comprobar la textura dibujada durante la aparición, sin alterar el agua del juego.
		const ctx = canvas.getContext('2d');
		const images = new Set();
		const draw = ctx.drawImage;
		ctx.drawImage = function (image, ...args) {
			images.add(image.src);
			draw.call(this, image, ...args);
		};
		Babaal.draw(ctx, { frame: 190, steps: [] });
		delete ctx.drawImage;
		const bubble = decodeURIComponent([...images].find(src => src.startsWith('data:image/svg+xml')) ?? '');
		if (!images.has(babaalAssets.body) || !bubble.includes('#f4f8fc') || bubble.includes('#5bcdff'))
			throw Error('Faltan Babaal o sus burbujas blancas');
		if (!babaalAssets.bubble.includes('#5bcdff')) throw Error('Se modificó la burbuja de agua original');
		for (const land of [0, 1]) {
			for (const id of Cargou.variants.keys()) {
				const render = t => scene(canvas, { id, land, mode: 'babaal', t, hp: id % 2 ? 100 : 250 });
				const frames = new Set();
				for (const t of [1.8, 2.55, 4.95, 5.5, 6.1, 8]) {
					const result = render(t);
					const ids = result.steps[0]?.fids.join(',') ?? '';
					if (ids !== (t >= 6.1 ? '2,3,4' : '')) throw Error('Objetivos incorrectos en Babaal');
					frames.add(canvas.toDataURL());
				}
				if (frames.size !== 6) throw Error('Fase ausente en la invocación de la variante ' + id);
			}
		}
	});
	await page.selectOption('#mode', 'serie');
	assert(await page.locator('#summon').isHidden());
	console.log(
		'Babaal OK · 8 combinaciones de requisitos, 10 de iniciativa, solo rivales activos · 13 variantes en dos escenarios'
	);
}

async function checkDecoy(page) {
	await page.evaluate(() => {
		const { createSelector, skill } = CaparazonSenuelo;
		if (skill.type !== 'P' || skill.element !== 'VOID' || skill.energy || !skill.isBaseSkill || skill.activatable)
			throw Error('Se esperaba una pasiva racial de Vacío');
		const actor = { id: 0, attacker: false, type: 'DINOZ', hp: 120 };
		const rival = { ...actor, id: 1 };
		const ally = { ...actor, id: 2, attacker: true };
		const shell = { ...ally, id: 3, race: 'cargou' };
		const second = { ...shell, id: 4 };
		const targets = [ally, shell, second];
		function expectTarget(actual, expected, reason) {
			if (actual !== expected) throw Error('Caparazón Señuelo · ' + reason);
		}
		const select = createSelector();
		for (const kind of ['invocation', 'area', 'counter', 'assist'])
			expectTarget(select(rival, targets, ally, kind), ally, kind);
		for (const other of [
			{ type: 'MONSTER' },
			{ type: 'CLONE' },
			{ type: 'REINFORCEMENT' },
			{ hp: 0 },
			{ escaped: true },
			{ clanShieldOf: 0 }
		])
			expectTarget(select({ ...rival, ...other }, targets, ally, 'assault'), ally, 'atacante no válido');
		expectTarget(select(ally, [actor, rival], rival, 'assault'), rival, 'inicia el equipo aliado');
		expectTarget(select(actor, targets, ally, 'assault'), shell, 'primer asalto');
		expectTarget(select(rival, targets, ally, 'assault'), ally, 'segundo rival');
		expectTarget(select(actor, targets, ally, 'area'), ally, 'ataque de área tras la activación');
		expectTarget(
			select({ ...actor }, [second, ally, shell], ally, 'assault'),
			shell,
			'misma identidad, orden distinto'
		);
		expectTarget(select(actor, [ally], ally, 'assault'), ally, 'Cargou fuera de alcance');
		expectTarget(select(actor, targets, ally, 'assault'), shell, 'vuelve a estar al alcance');
		for (const removed of [{ hp: 0 }, { escaped: true }]) {
			const remaining = [ally, { ...shell, ...removed }, second];
			expectTarget(select(actor, remaining, ally, 'assault'), ally, 'caída o huida del Cargou');
			expectTarget(select(rival, remaining, ally, 'assault'), ally, 'sin traspaso de señuelo');
		}
		const next = createSelector();
		expectTarget(next(rival, targets, shell, 'assault'), shell, 'el Cargou ya era el objetivo');
		expectTarget(next(actor, targets, ally, 'assault'), ally, 'nuevo combate con otro primer rival');
		expectTarget(next(rival, targets, ally, 'assault'), shell, 'persiste en el siguiente turno');
		const mirrored = { ...actor, race: 'cargou' };
		expectTarget(next(ally, [rival, mirrored], rival, 'assault'), mirrored, 'pasivas en ambos equipos');
		expectTarget(next(rival, targets, ally, 'assault'), shell, 'independencia entre bandos');
	});
	await page.selectOption('#mode', 'senuelo');
	assert.equal(await page.locator('#seek').getAttribute('max'), '7.8');
	assert(await page.locator('#decoy').isVisible());
	assert(await page.locator('#summon').isHidden());
	await page.setViewportSize({ width: 360, height: 790 });
	assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Señuelo en móvil');
	for (const first of ['4', '3']) {
		await page.selectOption('#first', first);
		const name = first === '3' ? 'Sirain' : 'Wanwan';
		const other = first === '3' ? 'Wanwan' : 'Sirain';
		for (const [time, expected] of [
			[0, name + ' ataca a Cargou'],
			[3.9, other + ' ataca a Rokky'],
			[7.8, name + ' ataca a Cargou'],
			[1.25, name + ' ataca a Cargou']
		]) {
			await page.locator('#seek').evaluate((input, time) => {
				input.value = time;
				input.dispatchEvent(new Event('input'));
			}, time);
			assert((await page.locator('#turn').innerText()).includes(expected));
		}
	}
	await page.setViewportSize({ width: 1120, height: 844 });
	await page.evaluate(async () => {
		const { scene, layer } = await Batalla;
		const map = layer(610, 375);
		for (let id = 0; id < 13; id++)
			for (const land of [0, 1])
				for (const first of [3, 4]) {
					const hp = land ? 250 : 100;
					const render = t => scene(map, { id, land, first, hp, mode: 'senuelo', t });
					const damage = Math.round(hp * 0.13);
					for (const [t, actor, target, hits, other] of [
						[0, first, 5, 0, 0],
						[1.25, first, 5, 1, 0],
						[3.55, 7 - first, 1, 1, 0],
						[3.9, 7 - first, 1, 1, 1],
						[6.45, first, 5, 2, 1],
						[7.8, first, 5, 2, 1],
						[1.2, first, 5, 0, 0]
					]) {
						const turn = render(t);
						if (
							turn.actor !== actor ||
							turn.target !== target ||
							(turn.losses[5] ?? 0) !== damage * hits ||
							(turn.losses[1] ?? 0) !== damage * other
						)
							throw Error('Objetivo o daño incorrecto, variante ' + id + ' en ' + t);
					}
				}
	});
	await page.selectOption('#mode', 'serie');
	assert(await page.locator('#decoy').isHidden());
	console.log('Caparazón Señuelo OK · un rival por bando, 13 variantes, 2 escenarios y ambos órdenes de asalto');
}

async function checkWood(page) {
	await page.evaluate(async () => {
		const { carapace, moss, thorns, available, learn, defense, retaliation } = CargouMadera;
		const check = (condition, why) => {
			if (!condition) throw Error('Madera · ' + why);
		};
		const base = { race: 'cargou', skills: [carapace], wood: 21, attacker: true, hp: 150 };
		const enemy = { attacker: false, hp: 100, resilience: 0 };
		const hit = { damage: 1, melee: true };
		const next = d => available(d, 'WOOD', 'VANILLA');
		const choose = (d, id) => learn(d, id, 'WOOD', 'VANILLA');
		check(!next({ ...base, skills: [] }) && next(base) === moss, 'se exige Caparazón');
		check(choose(base, thorns.id) === base, 'no permite saltarse Coraza');
		const armored = choose(base, moss.id);
		const complete = choose(armored, thorns.id);
		check(
			next(armored) === thorns && !next(complete) && choose(complete, thorns.id) === complete,
			'una vez por competencia'
		);
		for (const d of [base, armored]) {
			check(
				!next({ ...d, race: 'quetzu' }) && !available(d, 'WATER', 'VANILLA') && !available(d, 'WOOD', 'ETHER'),
				'rama exclusiva'
			);
			check(retaliation(d, enemy, hit) === 0, 'sin Espinas aprendida');
		}
		check(
			defense(base, 'WOOD', 30) === 30 && defense(armored, 'WOOD', 30) === 45 && defense(complete, 'WOOD', 30) === 45,
			'bono fijo'
		);
		for (const element of ['FIRE', 'WATER', 'LIGHTNING', 'AIR', 'ARMOR'])
			check(defense(complete, element, 30) === 30, 'defensa de ' + element);
		check(!thorns.activatable && !thorns.isBaseSkill && thorns.energy === 0, 'respuesta automática');
		const before = JSON.stringify(complete);
		for (const [wood, amount] of [
			[2, 1],
			[5, 3],
			[20, 10],
			[21, 11],
			[40, 20]
		]) {
			check(retaliation({ ...complete, wood }, enemy, hit) === amount, 'redondeo ' + wood);
		}
		for (const attack of [{ damage: 0 }, { melee: false }, { reflected: true }])
			check(retaliation(complete, enemy, { ...hit, ...attack }) === 0, 'sin devolución ' + JSON.stringify(attack));
		for (const attacker of [{ attacker: true }, { escaped: true }, { hp: 0 }])
			check(retaliation(complete, { ...enemy, ...attacker }, hit) === 0, 'atacante inválido');
		check(retaliation(complete, { ...enemy, hp: 4 }, hit) === 4, 'PV restantes del atacante');
		check(retaliation(complete, { ...enemy, resilience: 40 }, hit) === 4, 'resiliencia del atacante');
		check([1, 2, 3, 4].reduce(total => total + retaliation(complete, enemy, hit), 0) === 44, 'cuatro impactos');
		check(JSON.stringify(complete) === before, 'sin coste para Cargou');
		const { scene, layer } = await Batalla;
		const map = layer(610, 375);
		for (let id = 0; id < 13; id++)
			for (const land of [0, 1])
				for (const first of [3, 4]) {
					const render = (t, level = 3) => scene(map, { mode: 'madera', hp: 150, id, land, first, level, wood: 21, t });
					check(!Object.keys(render(1.2).losses).length, 'antes del impacto');
					const basic = render(6.6, 1),
						mossOnly = render(6.6, 2);
					check(basic.losses[5] === 58 && mossOnly.losses[5] === 28 && !mossOnly.losses[first], 'Coraza sin Espinas');
					const opening = render(1.35),
						middle = render(3.95),
						last = render(6.6);
					check(opening.losses[5] === 14 && opening.losses[first] === 11, 'primer impacto');
					check(middle.losses[1] === 20 && !middle.losses[7 - first] && !middle.returned, 'ataque a Rokky');
					check(last.cleansed && last.losses[5] === 28 && last.losses[first] === 22, 'tras Estado Primario');
				}
	});
	await page.selectOption('#mode', 'madera');
	await page.setViewportSize({ width: 360, height: 790 });
	assert(await page.locator('#woodTree').isVisible());
	assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Madera en móvil');
	for (const [level, expected] of [
		[1, 'pierde 29 PV'],
		[2, 'pierde 14 PV'],
		[3, 'devuelve 11 de daño']
	]) {
		await page
			.locator('#branches button')
			.nth(level - 1)
			.click();
		assert((await page.locator('#woodSummary').innerText()).includes(expected));
	}
	await page.locator('#wood').press('ArrowLeft');
	assert((await page.locator('#woodSummary').innerText()).includes('devuelve 10 de daño'));
	await page.locator('#wood').press('ArrowRight');
	await page.selectOption('#mode', 'serie');
	assert(await page.locator('#woodTree').isHidden());
	await page.setViewportSize({ width: 1120, height: 844 });
	console.log('Madera OK · árbol exclusivo, defensa, multigolpe, Estado Primario y 13 variantes');
}

async function main() {
	const browser = await chromium.launch({ channel: process.env.CARGOU_BROWSER || undefined });
	try {
		const errors = [];
		const page = await browser.newPage({ reducedMotion: 'reduce' });
		page.on('pageerror', e => errors.push(e.message));
		page.on('requestfailed', r => errors.push(r.url().slice(0, 150)));
		await page.route(/^https?:/, r => r.abort());
		await page.goto(pathToFileURL(base('index.html')).href);
		await page.evaluate(async () => {
			await window.ready;
		});
		assert.deepEqual(errors, []);
		if (process.argv.includes('--senuelo')) {
			await checkDecoy(page);
			assert.deepEqual(errors, []);
			await animate(page, 'senuelo', 'Caparazon-Senuelo');
			return;
		}
		if (process.argv.includes('--animar')) {
			await animate(page, 'serie', 'Cargou-acciones');
			await animate(page, 'duelo', 'Cargou-combate');
			return;
		}
		const { variants, shades, indices } = await page.evaluate(() => ({
			variants: Cargou.variants.map(v => v.name),
			shades: palette,
			indices: Cargou.variants.map(v => [v.shell, v.foot])
		}));
		for (const list of [shades.shell, shades.body]) {
			assert.equal(list.length, 48);
			assert.equal(new Set(list.map(v => v.color)).size, 48);
			for (const tone of list) {
				const rgb = tone.color
					.slice(1)
					.match(/../g)
					.map(v => parseInt(v, 16));
				const offset = (...diffs) =>
					'#' +
					rgb
						.map((v, i) =>
							Math.max(0, v - diffs[i])
								.toString(16)
								.padStart(2, '0')
						)
						.join('')
						.toUpperCase();
				assert.equal(tone.light, tone.color);
				assert.equal(tone.mid, offset(13, 21, 21));
				assert.equal(tone.shade, offset(31, 52, 52));
				assert.equal(tone.deep, offset(51, 86, 86));
				assert.equal(tone.ink, offset(92, 149, 149));
				assert.deepEqual(tone.combat, { mid: offset(5, 7, 7), shadow: offset(41, 69, 69), line: tone.ink });
			}
		}
		assert.deepEqual(
			indices.map(([, b]) => shades.body[b].color),
			[
				'#FFC795',
				'#B1DAFF',
				'#FAA3A4',
				'#D1F49B',
				'#FFF0BF',
				'#FFF2DF',
				'#FFF2DF',
				'#B1DAFF',
				'#F2B495',
				'#D5EAFF',
				'#F2B495',
				'#F0DC99',
				'#FFF9AE'
			]
		);
		const tonePath = base('ficha', 'Tonos.json');
		if (write) fs.writeFileSync(tonePath, JSON.stringify(shades, null, '\t') + '\n');
		assert.deepEqual(JSON.parse(fs.readFileSync(tonePath, 'utf8')), shades);
		assert.equal(new Set(variants).size, 13);
		const filenames = variants.map((v, i) => String(i + 1).padStart(2, '0') + '-' + v + '.png');
		// Mantener los índices del duelo original. Los nuevos clips se muestrean con el mismo reloj del visor.
		const generated = await page.evaluate(
			({ hp, start }) => {
				const { fps, clips, sample } = CargouMotion;
				const frames = [];
				const actions = clips.map(c => {
					const from = start + frames.length;
					for (let i = 0; i < c.count; i++) {
						const m = sample(c.key, i / fps, Cargou.scaleFor(hp), hp);
						const rounded = n => Math.round(n * 100000) / 100000;
						frames.push(
							Object.fromEntries(
								Object.entries({ ...m.pose, dx: m.x - 166, dy: -m.height }).map(([k, v]) => [k, rounded(v)])
							)
						);
					}
					return { name: c.key, start: c.first / fps, count: c.count, fps, loop: false, from, contacts: c.contacts };
				});
				return JSON.parse(JSON.stringify({ frames, actions }));
			},
			{ hp: timeline.hp, start: 72 }
		);
		if (write) {
			timeline.poses.splice(72, timeline.poses.length - 72, ...generated.frames);
			timeline.clips.splice(3, timeline.clips.length - 3, ...generated.actions);
			timeline.rows = timeline.poses.length / timeline.columns;
			const file = base('combate', 'Secuencias', 'tiempos.json');
			const prettier = require('prettier');
			fs.writeFileSync(
				file,
				await prettier.format(JSON.stringify(timeline), { ...(await prettier.resolveConfig(file)), filepath: file })
			);
		}
		assert.deepEqual(timeline.clips.slice(3), generated.actions);
		assert.equal(
			JSON.stringify(timeline.poses.slice(72)) === JSON.stringify(generated.frames),
			true,
			'Poses de combate desactualizadas'
		);
		const observed = await page.evaluate(() => {
			const { sample, clips, fps, length } = CargouMotion;
			return [100, 150, 250].map(hp => {
				const s = Cargou.scaleFor(hp);
				const events = clips.map(c => {
					const times = [];
					const attacking = ['embestida', 'golpe', 'multigolpe'].includes(c.key);
					const directions = new Set();
					// Muestrear también los pasos intermedios del MP4 a 40 fps.
					for (let j = 0; j < 2 * c.count; j++) {
						const m = sample(c.key, j / (2 * fps), s, hp);
						if (attacking && (m.height !== 0 || m.pose.tilt)) throw Error('Ataque en el aire en ' + c.key);
						if (!attacking && m.hop !== 0) throw Error('Sirain en el aire al atacar');
						const speed = attacking ? m.rush : m.enemyRush;
						if (speed) {
							if (attacking && !m.pose.run) throw Error('Falta el movimiento de carrera');
							directions.add(Math.sign(speed));
						}
					}
					if (directions.size !== 2) throw Error('Falta la carrera de ida o de regreso en ' + c.key);
					for (let i = 0; i < c.count; i++) {
						const solo = sample(c.key, i / fps, s, hp);
						const all = sample('serie', (c.first + i) / fps, s, hp);
						if (attacking && all.height !== 0) throw Error('Salto de ataque en la secuencia completa');
						if (
							all.clip !== c ||
							!Number.isFinite(all.x + all.height + all.enemy + all.hop) ||
							all.height < 0 ||
							all.hop < -0.00001
						)
							throw Error('Posición de combate inválida en ' + c.key);
						if (solo.hits.length !== all.hits.length) throw Error('Desfase de impacto en ' + c.key);
						if (solo.hits.some(hit => hit.age < 0.000001)) {
							times.push(i);
							if (Math.abs(solo.x - solo.enemy) > 25 * s + 0.001) throw Error('Impacto fuera de alcance en ' + c.key);
						}
						if (c.key === 'esquiva' && (solo.loss !== 0 || solo.received !== 0)) throw Error('Daño durante la esquiva');
					}
					return [c.key, times];
				});
				const end = sample('serie', length('serie'), s, hp);
				return {
					events,
					airborne: sample('esquiva', 0.75, s, hp).height > 30,
					landed: sample('esquiva', 1.9, s, hp).height === 0,
					still: JSON.stringify(end.pose) === JSON.stringify(sample('muerte', 2, s, hp).pose),
					dead: end.received === 1 && end.pose.fall === 1
				};
			});
		});
		for (const result of observed)
			assert.deepEqual(result, {
				events: [
					['embestida', [20]],
					['esquiva', []],
					['golpe', [24]],
					['multigolpe', [17, 25, 35]],
					['dano', [15]],
					['muerte', [15]]
				],
				airborne: true,
				landed: true,
				still: true,
				dead: true
			});
		const { clips, poses, cell, pivot, columns, rows, hp, scale } = timeline;
		assert.equal(poses.length, columns * rows);
		assert.equal(
			clips.reduce((total, c) => total + c.count, 0),
			poses.length
		);
		assert.deepEqual(
			clips.map(c => [c.from, c.count]),
			[
				[0, 16],
				[16, 32],
				[48, 24],
				[72, 48],
				[120, 40],
				[160, 48],
				[208, 64],
				[272, 40],
				[312, 56]
			]
		);
		const size = [cell[0] * columns, cell[1] * rows];
		for (const width of [390, 1120]) {
			await page.setViewportSize({ width, height: 844 });
			assert(
				await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
				'Desbordamiento en combate'
			);
		}
		const choices = page.locator('#choose button');
		assert.equal(await choices.count(), 13);
		// Exportar primero la pose de reposo de todos los modelos, como en la lámina original.
		// Intercalar lecturas de las hojas grandes cambia el muestreo de Canvas en Chromium.
		const stills = await page.evaluate(
			async ({ cell, pivot, scale, hp }) => {
				const { layer, sprite } = await window.Batalla;
				return Cargou.variants.map((_, index) => {
					const c = layer(...cell);
					const g = c.getContext('2d');
					g.imageSmoothingQuality = 'high';
					sprite(g, index, ...pivot, scale * Cargou.scaleFor(hp), { time: 0.35 });
					const pixels = g.getImageData(0, 0, ...cell).data;
					if (!pixels.some((alpha, i) => i % 4 === 3 && alpha === 255)) throw Error('Sprite vacío ' + index);
					return c.toDataURL().split(',')[1];
				});
			},
			{ cell, pivot, scale, hp }
		);
		for (const [index, filename] of filenames.entries()) {
			await choices.nth(index).click();
			assert.equal(await page.locator('#name').textContent(), variants[index]);
			assert.deepEqual(
				await page.evaluate(() => ['shell', 'body'].map(id => +document.getElementById(id).value)),
				indices[index]
			);
		}
		// Completar primero los cuadros del duelo original en todas las variantes. Un mismo
		// número de lecturas antes de cada lote evita diferencias de suavizado en Chromium.
		const sequences = await page.evaluate(
			async ({ cell, pivot, columns, size, hp, scale, poses, actionsFrom }) => {
				const { layer, sprite } = await window.Batalla;
				const s = scale * Cargou.scaleFor(hp);
				const sheets = Cargou.variants.map(() => layer(...size));
				for (const [from, to] of [
					[0, actionsFrom],
					[actionsFrom, poses.length]
				]) {
					for (const [index, c] of sheets.entries()) {
						const g = c.getContext('2d');
						g.imageSmoothingQuality = 'high';
						for (let n = from; n < to; n++) {
							const m = poses[n];
							const x = (n % columns) * cell[0],
								y = Math.floor(n / columns) * cell[1];
							sprite(g, index, x + pivot[0], y + pivot[1], s, m);
							const pixels = g.getImageData(x, y, ...cell).data;
							let opaque = 0;
							for (let i = 3; i < pixels.length; i += 4) {
								if (!pixels[i]) continue;
								const col = (i >> 2) % cell[0],
									row = Math.floor(i / (4 * cell[0]));
								if (!col || !row || col === cell[0] - 1 || row === cell[1] - 1)
									throw Error('Recorte en ' + index + ' / ' + n);
								if (pixels[i] === 255) opaque++;
							}
							if (opaque < 300) throw Error('Pose vacía en ' + index + ' / ' + n);
						}
					}
				}
				return sheets.map(c => c.toDataURL().split(',')[1]);
			},
			{ cell, pivot, columns, size, hp, scale, poses, actionsFrom: clips[3].from }
		);
		for (const [index, filename] of filenames.entries()) {
			const sequence = sequences[index];
			for (const [dir, data] of Object.entries({ Sprites: stills[index], Secuencias: sequence })) {
				const file = base('combate', dir, filename),
					png = Buffer.from(data, 'base64');
				if (write) fs.writeFileSync(file, png);
				const actual = fs.readFileSync(file);
				assert.equal(actual.toString('ascii', 1, 4), 'PNG');
				assert.equal(actual.readUInt32BE(16), png.readUInt32BE(16));
				assert.equal(actual.readUInt32BE(20), png.readUInt32BE(20));
				assert.equal(actual[25], 6, 'El PNG debe tener canal alfa');
			}
		}
		for (const dir of ['Sprites', 'Secuencias'])
			assert.deepEqual(
				fs
					.readdirSync(base('combate', dir))
					.filter(f => f.endsWith('.png'))
					.sort(),
				filenames
			);
		const modes = await page.evaluate(() => {
			const frames = new Set();
			const mode = document.getElementById('mode'),
				seek = document.getElementById('seek');
			for (const c of CargouMotion.clips) {
				mode.value = c.key;
				mode.dispatchEvent(new Event('change'));
				if (mode.value !== c.key || +seek.max !== c.count / CargouMotion.fps)
					throw Error('Selector incorrecto ' + c.key);
				seek.value = String(c.key === 'muerte' ? 2 : (c.contacts[0] ?? 15) / CargouMotion.fps);
				seek.dispatchEvent(new Event('input'));
				frames.add(document.getElementById('map').toDataURL());
			}
			mode.value = 'serie';
			mode.dispatchEvent(new Event('change'));
			return frames.size;
		});
		assert.equal(modes, 6);
		await checkAnnouncements(page);
		await checkBabaal(page);
		await checkDecoy(page);
		await checkWood(page);
		const frames = await page.evaluate(() => {
			const src = () => document.querySelector('#map').toDataURL();
			const first = src();
			document.querySelector('#volcan').click();
			const second = src();
			const hp = document.querySelector('#hp');
			hp.value = 225;
			hp.dispatchEvent(new Event('input'));
			const third = src();
			const mode = document.querySelector('#mode');
			mode.value = 'grupo';
			mode.dispatchEvent(new Event('change'));
			return new Set([first, second, third, src()]).size;
		});
		assert.equal(frames, 4);
		await page.selectOption('#shell', '36');
		await page.selectOption('#body', '27');
		await page.evaluate(() => window.colorsReady);
		assert(
			await page.evaluate(async () => {
				const { portrait } = await Batalla;
				const expected = cargou({ shell: 36, body: 27, variant: 12 });
				return portrait[12].full.src === 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(expected);
			}),
			'El retrato de ataque debe seguir los colores seleccionados'
		);
		await page.locator('#toSheet').click();
		await page.waitForURL('**/ficha/index.html?concha=36&cuerpo=27&variante=12');
		await page.evaluate(async () => {
			await window.ready;
		});
		for (const width of [390, 1120]) {
			await page.setViewportSize({ width, height: 844 });
			assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Desbordamiento en ficha');
		}
		const initial = await page.evaluate(() => [model.variant, model.shell, model.body]);
		assert.deepEqual(initial, [12, 36, 27]);
		assert.equal(await page.locator('#variant option').count(), 13);
		const cards = await page.evaluate(async () => {
			const distinct = new Set();
			const comparison = document.createElement('canvas');
			comparison.width = 1106;
			comparison.height = 4 * 198 + 90;
			const g = comparison.getContext('2d');
			g.imageSmoothingQuality = 'high';
			g.fillStyle = '#fff2d5';
			g.fillRect(0, 0, comparison.width, comparison.height);
			g.fillStyle = '#632b1b';
			g.font = 'bold 24px "Trebuchet MS", sans-serif';
			g.fillText('Cargou   /   Ficha y combate', 26, 36);
			g.font = '15px "Trebuchet MS", sans-serif';
			g.fillText('Las 13 variantes a 150 PV máximos', 26, 60);
			const names = [];
			for (let id = 0; id < 13; id++) {
				$('variant').value = String(id);
				$('variant').dispatchEvent(new Event('change'));
				await window.updated;
				const v = defaults[id];
				if (model.variant !== id || model.shell !== v.shell || model.body !== v.foot)
					throw Error('Colores de ' + v.name);
				const detail = cargou(model),
					simple = cargou(model, true);
				distinct.add(detail);
				if (simple.length >= detail.length || simple === detail) throw Error('Detalle de ' + v.name);
				const clean = detail.split('</svg>')[0];
				for (const stage of [1, 2]) {
					const damaged = cargou(model, false, stage);
					if (!damaged.startsWith(clean + '<g id="marcas">')) throw Error('Cambio de pose con heridas en ' + v.name);
				}
				if (new URL($('animate').href).searchParams.get('variante') !== String(id)) throw Error('Variante al animar');
				const x = 22 + (id === 0 ? 0 : (id - 1) % 4) * 268;
				const y = 78 + (id === 0 ? 0 : 1 + Math.floor((id - 1) / 4)) * 198;
				g.fillStyle = '#f2d6a6';
				g.beginPath();
				g.roundRect(x, y, 260, 188, 10);
				g.fill();
				g.fillStyle = '#fff6df';
				g.beginPath();
				g.roundRect(x + 1, y + 1, 258, 186, 9);
				g.fill();
				g.drawImage(models[0], x - 4, y, 190, 165);
				g.drawImage(battle.portrait[id], x + 190, y + 18, 49, 49);
				battle.shade(g, x + 213, y + 144, Cargou.width, 1.25 * Cargou.scaleFor(150));
				battle.sprite(g, id, x + 213, y + 144, 1.25 * Cargou.scaleFor(150), { time: 0.35 });
				g.fillStyle = '#712e17';
				g.font = 'bold 15px "Trebuchet MS", sans-serif';
				g.fillText(String(id + 1).padStart(2, '0') + '  ' + v.name, x + 18, y + 174);
				if (id === 0) {
					for (const [stage, label] of ['Sano · 150 PV', 'Rasguños · 75 PV', 'Crítico · 9 PV'].entries()) {
						const xx = x + (stage + 1) * 268;
						g.fillStyle = '#f6e0b9';
						g.beginPath();
						g.roundRect(xx, y, 260, 188, 10);
						g.fill();
						g.drawImage(models[stage], xx + 35, y, 190, 165);
						g.fillStyle = '#743b22';
						g.textAlign = 'center';
						g.fillText(label, xx + 130, y + 174);
						g.textAlign = 'left';
					}
				}
				names.push(v.name);
			}
			return { count: distinct.size, names, png: comparison.toDataURL().split(',')[1] };
		});
		assert.equal(cards.count, 13);
		assert.deepEqual(cards.names, variants);
		if (write) fs.writeFileSync(base('ficha', 'Variantes.png'), Buffer.from(cards.png, 'base64'));
		await page.selectOption('#variant', '0');
		await page.evaluate(() => window.updated);

		for (const key of ['shell', 'body']) assert.equal(await page.locator('#' + key + ' button').count(), 48);
		await page.evaluate(async () => {
			await pick(allMode, 7, 2);
		});
		const graphics = await page.evaluate(() => {
			const canvas = document.createElement('canvas');
			canvas.width = 1140;
			canvas.height = 990;
			canvas.getContext('2d').drawImage(models[0], 0, 0);
			return {
				'Ficha.png': $('sheet').toDataURL(),
				'Retrato.png': thumb.toDataURL(),
				'Modelo.png': canvas.toDataURL(),
				'Cargou.svg': cargou(model),
				'Cargou-combate.svg': cargou(model, true)
			};
		});
		for (const [name, data] of Object.entries(graphics)) {
			const svg = name.endsWith('.svg');
			const file = base('ficha', name);
			if (write) fs.writeFileSync(file, svg ? data + '\n' : Buffer.from(data.split(',')[1], 'base64'));
			if (svg) assert.equal(fs.readFileSync(file, 'utf8').trim() === data, true, 'Modelo desactualizado ' + name);
		}
		const { states, health } = await page.evaluate(async () => {
			const $ = id => document.getElementById(id);
			const strip = document.createElement('canvas');
			strip.width = 3 * 274;
			strip.height = 322;
			const graphics = strip.getContext('2d');
			graphics.imageSmoothingQuality = 'high';
			for (const [i, hp] of [150, 75, 9].entries()) {
				check(hp);
				graphics.drawImage($('sheet'), i * 274, 0, 274, 322);
			}
			function check(hp) {
				$('life').value = hp;
				$('life').dispatchEvent(new Event('input'));
				return $('bodySave').href;
			}
			const healthy = check(150),
				scratched = check(75),
				critical = check(9);
			const result = [
				healthy === check(76),
				scratched === check(10),
				critical === check(0),
				new Set([healthy, scratched, critical]).size
			];
			const images = new Set();
			for (const btn of $('forms').children) {
				btn.click();
				await window.updated;
				images.add($('sheet').toDataURL());
			}
			return { states: [...result, images.size], health: strip.toDataURL().split(',')[1] };
		});
		assert.deepEqual(states, [true, true, true, 3, 22]);
		if (write) fs.writeFileSync(base('ficha', 'Estados.png'), Buffer.from(health, 'base64'));
		await page.locator('#animate').click();
		await page.waitForURL('**/index.html?concha=2&cuerpo=34&variante=0');
		await page.evaluate(async () => {
			await window.ready;
		});
		const matches = await page.evaluate(async () => {
			const snapshots = [];
			const buttons = [...document.querySelectorAll('#choose button')];
			for (const [i, btn] of buttons.entries()) {
				btn.click();
				await window.colorsReady;
				const v = Cargou.variants[i];
				snapshots.push([v.shell, v.foot]);
			}
			document.querySelector('#restore').click();
			await window.colorsReady;
			return snapshots;
		});
		assert.deepEqual(
			matches,
			variants.map(() => [2, 34])
		);
		assert.deepEqual(await page.evaluate(() => Cargou.variants.map(v => [v.shell, v.foot])), indices);
		assert.deepEqual(errors, []);
		console.log(
			'Ficha y combate sin conexión, 3 estados de vida, 48 × 48 tonos, 22 ejemplos, 13 variantes y ' +
				variants.length * poses.length +
				' fotogramas.'
		);
	} finally {
		await browser.close();
	}
}
main().catch(e => {
	console.error(e);
	process.exitCode = 1;
});
