'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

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
		await checkRecovery(page);
		await page.locator('#invoke').click();
		assert(await page.locator('#recovery').isHidden());
		const stats = await page.evaluate(() => {
			playing = false;
			const { newFight, combo, pose } = window.PicoriInti;
			const fight = newFight();
			const a = Object.freeze({ race: 'picori', hp: 150, attacker: true, multihit: 1.2 });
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
			for (const [key, time] of [...attacks.map(k => [k, 0.8]), ['inti', 1.5], ['inti', 7.55]]) {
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
