'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

async function checkFlight(page) {
	await page.selectOption('#animation', 'envol');
	const button = page.locator('#learnFlight');
	assert(await button.isEnabled());
	assert(await page.locator('#play').isDisabled());
	await page.evaluate(() => {
		const { skill, available, learn, activate } = PicoriVuelo;
		function verify(condition, why) {
			if (!condition) throw Error('Vuelo · ' + why);
		}
		verify(skill.id === 51105 && skill.activatable && !skill.isBaseSkill && skill.type === 'A', 'competencia de Aire');
		const novice = { ...trainee, hp: 120, energy: 20 };
		verify(available(novice), 'subida de Aire');
		for (const change of [{ pending: null }, { pending: 'FIRE' }, { tree: 'ETHER' }, { race: 'cargou' }]) {
			const other = { ...novice, ...change };
			verify(!available(other) && learn(other) === other, 'subida no válida');
		}
		const trained = learn(novice);
		verify(trained.air === 1 && trained.pending === null && trained.skills.includes(skill.id), 'consume la subida');
		verify(trained.skills.includes(PlumajeLigero.skill.name) && !novice.skills.includes(skill.id), 'pasiva conservada');
		const later = { ...trained, pending: 'AIR' };
		verify(!available(later) && learn(later) === later, 'evita duplicados');
		let hits = 0;
		const assault = fighter => {
			hits++;
			return fighter;
		};
		for (const f of [
			novice,
			{ ...trained, energy: 19 },
			{ ...trained, hp: 0 },
			{ ...trained, disabled: true },
			{ ...trained, escaped: true }
		])
			verify(!activate(f, 0, assault), 'activación inválida');
		verify(!activate(trained, 30, assault) && hits === 0, 'probabilidad base');
		const result = activate(trained, 29, assault);
		verify(hits === 1 && result.flying && result.energy === 0, 'coste y despegue');
		verify(!activate(trained, 0, f => ({ ...f, hp: 0 })).flying, 'derrota durante el asalto');
		for (let bill = 1; bill <= 6; bill++)
			for (const hp of [75, 150, 250]) {
				const sample = t => PicoriVuelo.pose(t, hp, bill, result);
				for (const t of [0.52, 1.05, 1.2, 1.48, 2.08]) {
					const p = sample(t);
					verify(Math.abs(p.y - (211 - 17 * p.s)) < 1e-8, 'asalto a ras del suelo');
				}
				const high = sample(3.5);
				verify(sample(1.19).dealt === 0 && sample(1.2).dealt === 18 && high.dealt === 18, 'un solo golpe');
				verify(high.x === 166 && high.y < sample(2.4).y - 50 && high.shadow < 0.6, 'vuelo al regresar');
			}
	});
	await button.click();
	assert(await button.isDisabled());
	assert(await page.locator('#play').isEnabled());
	for (const width of [1280, 390, 360]) {
		await page.setViewportSize({ width, height: 850 });
		await page.evaluate(() => {
			playing = false;
			if (document.documentElement.scrollWidth > innerWidth) throw Error('Desbordamiento de Vuelo');
			for (const t of [800, 1200, 3500, 4799, 0]) {
				start = t;
				refresh();
				if ($('current').textContent !== (t >= 2400 ? 'En vuelo' : 'Asalto')) throw Error('Fase de Vuelo');
			}
		});
	}
	await page.locator('#repeat').click();
	await page.selectOption('#animation', 'fly');
	assert(await page.locator('#flight').isHidden());
	await page.selectOption('#animation', 'envol');
	assert.deepEqual(
		await page.evaluate(() => [
			trainee.air,
			trainee.pending,
			flightResult.energy,
			attackAnnouncement('envol', 0.8)?.label
		]),
		[1, null, 80, 'Vuelo']
	);
	await page.setViewportSize({ width: 1280, height: 900 });
	console.log('Vuelo OK · aprendizaje único, probabilidad, energía, asalto y despegue con los seis modelos.');
}

async function checkRecovery(page) {
	const values = await page.evaluate(() => {
		const { recover } = PlumajeLigero;
		const base = Object.freeze({
			id: 1,
			race: 'picori',
			type: 'DINOZ',
			hp: 150,
			energy: 20,
			maxEnergy: 100,
			energyRecovery: 1
		});
		return [
			recover(base, 40),
			recover({ ...base, race: 'aliado' }, 40),
			recover({ ...base, type: 'CLONE' }, 40),
			recover({ ...base, hp: 0 }, 40),
			recover({ ...base, escaped: true }, 40),
			recover(base, 40, { currentId: 1, lastId: 1 }),
			recover(base, 40, { currentId: 2, lastId: 2 }),
			recover({ ...base, energyRecovery: 1.2 }, 40),
			recover({ ...base, energy: 95 }, 40),
			recover({ ...base, energy: 95, maxEnergy: 130 }, 40),
			recover(base, 0),
			recover(base, 40)
		];
	});
	assert.deepEqual(values, [43, 40, 40, 20, 20, 20, 43, 48, 100, 118, 20, 43]);
	await page.selectOption('#animation', 'ligero');
	assert(await page.locator('#recovery').isVisible());
	for (const width of [1280, 390, 360]) {
		await page.setViewportSize({ width, height: 850 });
		const readings = await page.evaluate(() => {
			playing = false;
			if (document.documentElement.scrollWidth > innerWidth) throw Error('Desbordamiento de Plumaje Ligero');
			return [0, 1399, 1400, 2800, 4200, 6999, 1400].map(ms => {
				start = ms;
				refresh();
				return [$('normal').value, $('boosted').value];
			});
		});
		assert.deepEqual(readings, [
			[8, 8],
			[8, 8],
			[28, 31],
			[48, 54],
			[68, 77],
			[88, 100],
			[28, 31]
		]);
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	console.log('Plumaje Ligero OK · 15 % personal, tope, turnos consecutivos, redondeo y rebobinado.');
}

async function checkIntiTraining(page) {
	await page.evaluate(() => {
		const { learn, knows, newFight, skill } = PicoriInti;
		const base = { race: 'picori', tree: 'VANILLA', hp: 150, attacker: true, multihit: 1.2 };
		const required = [11311, 41309, 61121];
		const check = (ok, why) => {
			if (!ok) throw Error('Inti · ' + why);
		};
		check(!skill.isBaseSkill && skill.element.join() === 'FIRE,LIGHTNING', 'ramas de la invocación');
		for (let mask = 0; mask < 8; mask++) {
			const skills = required.filter((_, i) => mask & (1 << i));
			const dino = { ...base, skills };
			const attempt = learn(dino);
			check(knows(attempt) === (mask === 7), 'requisitos ' + mask);
			check(learn(attempt) === attempt, 'sin duplicados');
			const fight = newFight();
			check(!fight.cast(dino), 'debe aprender Inti antes de invocarla');
			check(fight.cast(attempt) === (mask === 7), 'invocación ' + mask);
			if (mask !== 7) {
				check(attempt === dino && fight.multihit(dino) === 1.2, 'sin bono parcial');
				check(!fight.cast({ ...dino, skills: [...skills, skill.id] }), 'no basta el nombre de la habilidad');
			}
		}
		for (const id of required) {
			const partial = required.filter(n => n !== id);
			check(knows(learn({ ...base, skills: [...partial, id] })), 'última competencia ' + id);
		}
		check(!knows(learn({ ...base, skills: required, race: 'cargou' })), 'raza distinta');
		check(!knows(learn({ ...base, skills: required, tree: 'ETHER' })), 'aprendizaje en árbol de éter');
		const fight = newFight();
		check(
			!fight.cast({ ...base, skills: required.slice(0, 2) }) && !fight.cast({ ...base, skills: [61121] }),
			'sin compartir competencias'
		);
		const ready = learn({ ...base, skills: required });
		check(!fight.cast({ ...ready, escaped: true }) && fight.cast(ready), 'huida sin consumir el bono');
	});
	const invoke = page.locator('#invoke');
	const choices = page.locator('#intiSkills input');
	assert.equal(await choices.count(), 3);
	await page.selectOption('#animation', 'inti');
	for (const [i, label] of ['Combustión', 'Zancadilla', 'Invocador'].entries()) {
		await choices.nth(i).uncheck();
		assert(await invoke.isDisabled());
		assert((await page.locator('#intiState').innerText()).includes(label));
		assert(await page.locator('#play').isDisabled());
		assert.equal(await page.locator('#seek').inputValue(), '0');
		await page.selectOption('#animation', 'attack');
		assert(await page.locator('#play').isEnabled());
		await page.selectOption('#animation', 'inti');
		assert(await page.locator('#repeat').isDisabled());
		await choices.nth(i).check();
		assert(await invoke.isEnabled());
		assert(await page.locator('#play').isEnabled());
	}
	assert(await page.evaluate(() => PicoriVuelo.knows(trainee) && trainee.skills.includes(PlumajeLigero.skill.name)));
	console.log('Requisitos de Inti OK · 8 combinaciones, mismo Picori, sin duplicados ni activación por el selector.');
}

async function check() {
	const browser = await chromium.launch({ channel: process.env.PICORI_BROWSER || undefined });
	try {
		const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 900 } });
		const errors = [];
		page.on('pageerror', e => errors.push(e.message));
		await page.goto(pathToFileURL(path.join(__dirname, 'index.html')).href);
		await page.evaluate(async () => {
			await window.ready;
			playing = false;
		});
		await checkFlight(page);
		await checkRecovery(page);
		await checkIntiTraining(page);
		await page.locator('#invoke').click();
		assert(await page.locator('#recovery').isHidden());
		const stats = await page.evaluate(() => {
			playing = false;
			const { newFight, combo, pose } = window.PicoriInti;
			const fight = newFight();
			const a = Object.freeze({ ...trainee, hp: 150, attacker: true, multihit: 1.2 });
			const b = { ...a, race: 'aliado', multihit: 1.1 };
			const rival = { ...a, attacker: false };
			const near = (a, b) => Math.abs(a - b) < 1e-9;
			function verify(condition, what) {
				if (!condition) throw new Error(what);
			}
			verify(animation.value === 'inti' && cycleTime() === 11, 'Selector de Inti');
			verify(!fight.cast(b) && !fight.cast({ ...a, hp: 0 }), 'Solo invoca un Picori vivo');
			verify(near(fight.chance(a), 0.2) && near(fight.chance(b), 0.1), 'Bases');
			verify(fight.cast(a) && !fight.cast(a) && !fight.cast({ ...a, hp: 200 }), 'Dos invocadores de un bando');
			verify(near(fight.multihit(a), 1.32) && near(fight.multihit(b), 1.21), 'Bono único de equipo');
			verify(near(fight.chance(rival), 0.2), 'Rival sin bono');
			verify(
				fight.cast(rival) && near(fight.chance(rival), 0.32) && near(fight.chance(a), 0.32),
				'Bandos independientes'
			);
			verify(fight.chance({ ...a, multihit: 1.9 }) === 0.9, 'Tope');
			verify(near(newFight().chance(a), 0.2), 'Reinicio de combate');
			verify(combo(fight, a, [0.99]) === 1 && combo(fight, a, [0.12, 0.27, 0.18, 0.7]) === 4, 'Cadena por tiradas');
			verify(actions.length === 20 && sequenceLength === 43200, 'Secuencia original');
			const attacks = ['attack', 'air', 'big', 'release'];
			for (const action of actions) {
				const notice = attackAnnouncement(action.key, 0.7);
				verify(attacks.includes(action.key) ? notice?.label === action.label : !notice, 'Anuncio de ' + action.label);
				verify(!attackAnnouncement(action.key, action.ms / 1000), 'Cierre de ' + action.label);
				scene(0.7, action.key, 0.3);
			}
			verify(attackAnnouncement('inti', 1.4)?.label === 'Inti', 'Nombre de la invocación');
			verify(!attackAnnouncement('inti', 4), 'Despejar la invocación');
			verify(attackAnnouncement('inti', 7.55)?.label === 'Multigolpe', 'Nombre de la cadena');
			verify(![8.55, 9.05, 10.95].some(t => attackAnnouncement('inti', t)), 'Una sola entrada por cadena');
			const preview = document.createElement('canvas');
			preview.width = 488;
			preview.height = 300;
			const pen = preview.getContext('2d', { willReadFrequently: true });
			const visible = (x, y, w, h) => pen.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v);
			for (const [key, time] of [...attacks.map(k => [k, 0.8]), ['envol', 0.8], ['inti', 1.5], ['inti', 7.55]]) {
				pen.clearRect(0, 0, 488, 300);
				drawAttackAnnouncement(pen, key, time);
				const strip = pen.getImageData(44, 290, 400, 1).data;
				const edge = strip.findIndex((v, i) => i % 4 === 3 && v === 0);
				const end = 44 + Math.floor(edge / 4);
				// Medidas de Announce con el mismo mensaje en el motor de combate.
				verify(
					key === 'inti' ? Math.abs(end - (time === 1.5 ? 152 : 216)) <= 1 : end > 152 && end < 300,
					'Ancho de la cenefa ' + key + ' ' + end
				);
				verify(!visible(0, 0, 44, 300) && !visible(444, 0, 44, 300), 'Columnas libres ' + key);
			}
			pen.clearRect(0, 0, 488, 300);
			drawAttackAnnouncement(pen, 'attack', 0.025);
			verify(visible(44, 283, 20, 17) && !visible(154, 283, 24, 17), 'Entrada de la cenefa');
			let frames = 0;
			for (let bill = 1; bill <= 6; bill++) {
				traits = uniform(bill);
				pen.clearRect(0, 0, 488, 300);
				drawAttackAnnouncement(pen, 'big', 0.8);
				verify(visible(55, 193, 80, 68) && visible(158, 266, 70, 17), 'Retrato y texto ' + bill);
				verify(!visible(44, 0, 1, 283), 'Margen del retrato ' + bill);
				verify(g === cv.getContext('2d'), 'Restaurar el lienzo del combate');
				for (const pv of [75, 150, 250]) {
					maximum.value = String(pv);
					config();
					const impacts = [];
					let last = 0;
					for (let i = 0; i < 440; i++) {
						const p = pose(i / 40, pv, bill);
						verify(p.blessed === i >= 223, 'Duración de Inti');
						if (i < 302) verify(p.dealt === 0, 'La invocación no hace daño');
						if (i >= 275 && i <= 400) verify(near(p.y, 211 - 17 * p.s), 'Carrera sin salto');
						if (p.dealt !== last) {
							impacts.push(i);
							last = p.dealt;
						}
						verify(Number.isFinite(p.x + p.y + p.angle), 'Postura válida');
						frames++;
					}
					verify(impacts.join() === '302,322,342,362' && last === 72, 'Cuatro contactos');
					verify(near(pose(10.95, pv, bill).x, 166), 'Vuelta al origen');
					for (const ms of [4800, 6050, 7600, 9090, 10999, 0]) {
						start = ms;
						refresh();
					}
				}
			}
			return { frames };
		});
		for (const width of [1280, 390, 360]) {
			await page.setViewportSize({ width, height: 850 });
			await page.evaluate(() => {
				traits = uniform(1);
				maximum.value = '150';
				config();
				showTraits();
				playing = false;
				start = 4700;
				refresh();
			});
			assert.equal(
				await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
				true,
				'Ancho ' + width
			);
			if (process.env.PICORI_PREVIEW)
				await page
					.locator('main')
					.screenshot({ path: path.join(process.env.PICORI_PREVIEW, 'taller-' + width + '.png') });
			await page.locator('#zoom').click();
			await page.evaluate(() => {
				start = 6100;
				refresh();
			});
			await page.locator('#zoom').click();
		}
		await page.locator('#attack').click();
		assert.equal(await page.locator('#animation').inputValue(), 'attack');
		assert.deepEqual(errors, []);
		console.log('Inti OK', stats, 'frames, 6 modelos, 3 escalas, 3 anchos de pantalla. Secuencia original OK.');
	} finally {
		await browser.close();
	}
}
check().catch(err => {
	console.error(err);
	process.exitCode = 1;
});
