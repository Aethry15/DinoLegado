// Validación local. Con --exportar se regeneran los PNG de las 13 variantes.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const timeline = require('./combate/Secuencias/tiempos.json');
const base = (...args) => path.join(__dirname, ...args);
const write = process.argv.includes('--exportar');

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
				[48, 24]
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
			const sequence = await page.evaluate(
				async ({ index, cell, pivot, columns, size, hp, scale, poses }) => {
					const { layer, sprite } = await window.Batalla;
					const s = scale * Cargou.scaleFor(hp);
					function render(w, h, seq) {
						const c = layer(w, h),
							g = c.getContext('2d');
						g.imageSmoothingQuality = 'high';
						seq.forEach((m, n) => {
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
						});
						return c.toDataURL().split(',')[1];
					}
					return render(...size, poses);
				},
				{ index, cell, pivot, columns, size, hp, scale, poses }
			);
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
		await page.locator('#toSheet').click();
		await page.waitForURL('**/ficha/index.html?concha=36&cuerpo=27');
		await page.evaluate(async () => {
			await window.ready;
		});
		for (const width of [390, 1120]) {
			await page.setViewportSize({ width, height: 844 });
			assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Desbordamiento en ficha');
		}
		assert.deepEqual(await page.evaluate(() => [model.shell, model.body]), [36, 27]);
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
		await page.waitForURL('**/index.html?concha=2&cuerpo=34');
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
