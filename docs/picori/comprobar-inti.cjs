'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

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
		await page.locator('#invoke').click();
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
			for (const action of actions) {
				scene(0.7, action.key, 0.3);
			}
			let frames = 0;
			for (let bill = 1; bill <= 6; bill++) {
				traits = uniform(bill);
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
