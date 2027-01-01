'use strict';
// Cargou · dibujos de combate por piezas. El origen coincide con el punto de apoyo.
// Entradas de color de ADino y Winks usadas por la ficha. Las piezas se dibujan ya en perspectiva.
window.Cargou = (() => {
	const variants = [
		// Nombre, concha, cuerpo, tipo de concha, ojo, boca, acento
		['Clásico', 7, 2, 'alta', 'redondo', 'aspa'],
		['Arrecife', 7, 6, 'placas', 'cuerno', 'dientes', 8],
		['Magma', 2, 10, 'pinchos', 'felino', 'dientes', 7],
		['Glaciar', 6, 13, 'pinchos', 'redondo', 'rueda', 10],
		['Miel', 9, 24, 'alta', 'cuerno', 'labios', 2],
		['Bruma', 7, 0, 'alta', 'sueño', 'aspa'],
		['Rubí', 1, 0, 'pinchos', 'rubí', 'aspa', 12],
		['Musgo', 14, 6, 'redonda', 'felino', 'rueda'],
		['Limón', 11, 8, 'alta', 'felino', 'dientes'],
		['Nácar', 0, 5, 'mosaico', 'redondo', 'aspa', 13],
		['Ámbar', 2, 8, 'alta', 'felino', 'dientes'],
		['Trigo', 2, 12, 'alta', 'felino', 'aspa'],
		['Avellana', 9, 11, 'lisa', 'redondo', 'raya', 2]
	].map(([name, shell, foot, form, eye, mouth, trim]) => ({ name, shell, foot, form, eye, mouth, trim }));

	const scaleFor = hp => Math.pow(hp / 100, 0.65);
	const width = 30.6,
		TAU = Math.PI * 2;
	// El pie se alarga para avanzar, la concha lo sigue y las antenas se retraen al recibir el golpe.
	function draw(ctx, id = 0, pose = {}) {
		const { time = 0, run = 0, wind = 0, thrust = 0, hit = 0, shelter = 0, blink = true, portrait = false } = pose;
		const { tilt = 0, compress = 0, roll = 0, fall = 0, whip = 0 } = pose;
		const data = variants[id],
			{ eye, mouth, form } = data;
		const s = palette.shell[data.shell].combat,
			b = palette.body[data.foot].combat,
			a = data.trim === undefined ? b : palette.shell[data.trim].combat;
		const edge = portrait ? '#611724' : 'rgba(114,43,33,.85)',
			w = portrait ? 1.26 : 1.44;
		const rim = portrait ? edge : 'rgba(94,43,52,.83)';
		const phase = (time * TAU) / 1.6,
			wave = Math.sin(phase),
			crawl = Math.sin(time * TAU * 4.5) * run;
		const hide = Math.max(hit, shelter, 0.94 * roll),
			bend = wind * 5 - 7 * thrust + hit * 4;
		// El pie se estira por delante y se recoge por detrás. La base no se despega.
		const px = 5 * crawl + 4 * run - bend,
			py = 0.67 * wave + wind * 2.4 - hit * 1.4 + thrust + 3 * run;
		const path = (d, fill, stroke = null, size = w) => {
			const p = new Path2D(d);
			if (fill) {
				ctx.fillStyle = fill;
				ctx.fill(p);
			}
			if (stroke) {
				ctx.lineWidth = size;
				ctx.strokeStyle = stroke;
				ctx.stroke(p);
			}
		};
		function oval(x, y, rx, ry, fill, stroke = null, size = w, angle = 0) {
			ctx.beginPath();
			ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
			ctx.fillStyle = fill;
			ctx.fill();
			if (stroke) {
				ctx.lineWidth = size;
				ctx.strokeStyle = stroke;
				ctx.stroke();
			}
		}
		function inset(d, paint, edgeColor, detail, weight = w) {
			path(d, paint);
			ctx.save();
			ctx.clip(new Path2D(d));
			detail();
			ctx.restore();
			path(d, null, edgeColor, weight);
		}
		ctx.save();
		ctx.lineJoin = ctx.lineCap = 'round';
		// El pie se comprime al aterrizar. La concha gira sobre su propia base.
		if (tilt) {
			ctx.translate(0, -13 + 12 * Math.min(0, tilt));
			ctx.rotate(tilt);
			ctx.translate(0, 13);
		}
		ctx.translate(-50, 0);
		// Pie y cabeza comparten una sola silueta, con apoyo fijo incluso cuando se encoge.
		const nose = 88 + px - 11 * hide - 10 * roll + 5 * fall + 3 * compress,
			top = -25 + py + 6 * hide + 6 * compress + 10 * fall,
			tail = 5 - 4 * run + 5 * crawl + 8 * roll - 3 * fall;
		const sole = run
			? ` 0 Q${66 + 4 * crawl} 2 ${58 + 4 * crawl} 0 Q${47 + 4 * crawl} ${-11 * run} ${33 + 4 * crawl} 0 L19 -3 Q6 -4 `
			: ' 0 Q71 2 53 0 L19 -3 Q6 -4 ';
		const body =
			'M' +
			tail +
			' -8 Q17 -9 26 -20 Q40 -39 61 -27 Q' +
			(nose - 7) +
			' ' +
			(top - 2.5) +
			' ' +
			(nose - 2) +
			' ' +
			(top + 6) +
			' Q' +
			(nose + 8) +
			' -3 ' +
			(nose - 5) +
			sole +
			tail +
			' -8Z';
		inset(
			body,
			b.mid,
			edge,
			() => {
				path('M5 -28L69 -34Q51 -21 54 -7Q86 -2 96 -14L99 8H-2Z', b.shadow);
				if (portrait) path('M30 -7Q57 -3 62 -6L58 -4Q80 -1 89 -12Q87 3 75 3H34Z', b.line);
			},
			w + 0.24
		);
		ctx.save();
		ctx.translate(32 + 4 * roll - 4 * fall - 3 * crawl, -10 + 2.8 * compress + 2 * fall);
		if (compress || fall) ctx.scale(1 + 0.035 * compress, 1 - 0.105 * compress - 0.09 * fall);
		ctx.rotate(
			-0.048 -
				0.025 * wave -
				0.09 * crawl +
				0.15 * run -
				0.12 * wind +
				0.14 * thrust -
				0.09 * hit +
				0.98 * roll +
				0.66 * fall
		);
		ctx.translate(-32, 10);
		const high =
			'M8 -11C-2 -26 11 -56 26 -71Q34 -80 41 -73Q54 -63 58 -38Q59 -29 67 -24C50 -26 47 -11 34 -6Q18 1 8 -11Z';
		const round = 'M8 -10C-5 -29 9 -54 30 -55C49 -57 60 -45 62 -31L67 -23C51 -27 47 -9 33 -5Q18 0 8 -10Z';
		if (form === 'alta' || form === 'redonda' || form === 'pinchos') {
			const tall = form === 'alta',
				d = tall ? high : round;
			if (form === 'pinchos') {
				if (portrait) {
					for (const horn of ['M10 -36Q4 -44 3 -52Q15 -50 22 -45Z', 'M5 -27L-1 -37L12 -35Z']) {
						inset(horn, a.mid, edge, () => path('M-1 -54L23 -31H-8Z', a.shadow));
					}
				} else path('M10 -36L3 -52L22 -45Z', a.mid, edge);
			}
			inset(
				d,
				s.mid,
				rim,
				() => {
					// En la arena se lee una espiral abierta y una sola masa de sombra.
					if (!portrait) {
						path('M0 -54Q8 -5 40 -22Q55 -31 70 -25L32 4H0Z', s.shadow);
						path('M7 -22C16 -13 36 -26 31 -36Q27 -43 19 -33', null, s.line, 2);
						return;
					}
					path(
						'M24 -74Q6 -36 16 -26Q24 -20 36 -36Q30 -20 15 -18Q29 -9 42 -21Q54 -33 65 -29Q68 -26 71 -18L42 1H0L-3 -66Z',
						s.shadow
					);
					path('M5 -25C7 -13 29 -19 35 -32C42 -49 25 -53 17 -39C11 -28 23 -26 25 -35', null, s.line, 1.1);
					path('M15 -8Q29 -3 42 -17Q51 -26 62 -25Q42 -16 37 -6L21 -1Z', s.shadow);
					path('M4 -20Q7 -11 21 -9L16 -7L25 -3L7 -6Z M11 -33Q12 -27 21 -28L18 -25Q10 -26 11 -33Z', s.line);
					path('M10 -26l3 -5M11 -23l3 -4M17 -12l2 -3M20 -11l2 -3', null, s.line, 0.7);
					oval(tall ? 42 : 48, tall ? -63 : -44, 2.6, 6, 'rgba(255,255,255,.82)', null, 1, -0.59);
					oval(tall ? 47 : 53, tall ? -55 : -38, 1, 1.35, '#ffffff');
				},
				w + 0.15
			);
			if (form === 'pinchos') {
				for (const horn of [
					'M27 -54Q29 -60 34 -64Q38 -58 39 -52Q34 -50 27 -54Z',
					'M21 -39L5 -44L15 -31Q21 -30 21 -39Z'
				]) {
					if (portrait)
						inset(horn, a.mid, edge, () => path('M11 -40L23 -35L13 -27ZM35 -63L41 -48L34 -49Z', a.shadow), w * 0.9);
					else path(horn, a.mid, edge);
				}
			}
		} else {
			const low = 'M8 -16C7 -34 21 -48 41 -44Q58 -42 62 -24Q48 -23 36 -11Q17 -2 8 -16Z';
			const plates = form === 'placas';
			const d = plates ? 'M7 -17L9 -28L16 -34L19 -41L30 -45L35 -50L49 -47L54 -41L60 -40L65 -25L41 -13L24 -5Z' : low;
			inset(d, s.mid, rim, () => {
				if (!portrait) {
					path('M4 -44Q20 -19 68 -34V-5H4Z', s.shadow);
					if (plates || form === 'mosaico') path('M16 -35L30 -31L37 -51M30 -31L38 -19', null, s.line, 1.75);
					return;
				}
				path('M2 -54L25 -40Q19 -24 38 -26L65 -36V-7H1Z', s.shadow);
				if (plates || form === 'mosaico') {
					path(
						'M7 -27L18 -29L25 -20L33 -29L28 -37L18 -40M28 -37L40 -40L48 -33L55 -40M40 -40L34 -51M48 -33L51 -22M33 -29L46 -31',
						null,
						s.line,
						1.65
					);
					path('M25 -20L33 -29L29 -36L39 -38L45 -32L34 -30L30 -22ZM8 -28L18 -29L23 -21L14 -18Z', s.line);
				}
				oval(43, -39, 4.8, 1.9, '#ffffffa1', null, 1, 0.31);
			});
			const band = 'M6 -20Q18 -8 32 -21Q54 -40 67 -24Q50 -27 37 -11C20 4 4 -8 4 -15Q2 -21 6 -20Z';
			if (portrait) inset(band, a.mid, edge, () => path('M1 -24Q13 -3 31 -15Q51 -29 61 -24L36 -4L1 1Z', a.shadow));
			else path(band, a.mid, edge);
		}
		ctx.restore();
		// Dos tallos a distinta profundidad, el cercano es más ancho y tiene más recorrido.
		const shut = blink ? Math.max(0, 1 - Math.abs((time % 3.9) - 2.1) / 0.078) : 0;
		function stalk(far) {
			const size = far ? 0.82 : 1,
				root = (far ? 77 : 64) + px - 11 * hide + 4 * fall - 9 * roll;
			const x =
				root +
				(far ? 12 : -3) +
				1.05 * Math.sin(phase - (far ? 0.7 : 0.15)) +
				3.4 * thrust -
				3 * wind -
				(far ? 5 : -1) * hide +
				(far ? 10 : 2) * fall +
				(far ? 5.5 : 8) * whip -
				6 * roll -
				run * (far ? 6 : 10) -
				3 * crawl;
			const erect =
				(far ? -40 : -45) + py + 1.25 * Math.sin(phase + (far ? 0.3 : 0)) + hide * 20 + 4 * wind + 4 * thrust;
			const y = (erect + 10 * compress + 4 * roll) * (1 - fall) + (far ? -13 : -10) * fall;
			const start = top + (far ? 3 : 4);
			const center =
				'M' + root + ' ' + start + ' Q' + (root + (far ? 1 : -5)) + ' ' + (y * 0.48 + start * 0.52) + ' ' + x + ' ' + y;
			if (eye === 'cuerno') {
				const tip = x + (far ? 10 : 8),
					topy = y - 11 + 13 * fall + 3 * roll;
				const h =
					'M' +
					(root - 2) +
					' ' +
					start +
					' Q' +
					(root - 2) +
					' ' +
					(y - 1) +
					' ' +
					tip +
					' ' +
					topy +
					' Q' +
					(root + 4) +
					' ' +
					(y + 1) +
					' ' +
					(root + 2.7) +
					' ' +
					start +
					'Z';
				path(h, a.mid, edge, w);
				return;
			}
			path(center, null, edge, 5.8 * size);
			path(center, null, b.mid, 3.3 * size);
			ctx.save();
			ctx.translate(x, y);
			ctx.scale(size, size);
			if (portrait || fall > 0.55) oval(0, 0, 11.6, 11.15, b.mid, edge, w + 0.15);
			if (fall > 0.55) {
				path('M-6 -1 Q0 4 6 -1', null, '#512b2d', 1.9);
				ctx.restore();
				return;
			}
			const squint = Math.max(shut, hit * 0.85, shelter * 0.23, roll * 0.88, Math.min(1, 2 * fall));
			ctx.scale(1, 1 - 0.88 * squint);
			if (portrait) oval(1.35, -0.55, 9.6, 9.15, '#fff7db', b.line, w * 0.58);
			else oval(0, 0, 10.6, 10, '#fff3d8', edge, w + 0.25);
			ctx.save();
			ctx.clip();
			if (portrait) path('M-10 1Q-1 7 12 2V11H-10Z', '#e0c8ab');
			const slit = eye === 'felino',
				ruby = eye === 'rubí',
				cx = slit ? 3 : 4.7,
				cy = slit ? -0.6 : 1.45;
			oval(cx, cy, slit ? 1.65 : ruby ? 3.8 : 5.4, slit ? 8.5 : ruby ? 4 : 5.5, ruby ? '#bd1526' : '#49262a');
			if (portrait && ruby) oval(cx + 0.6, cy, 0.98, 1.55, '#3b1018');
			if (portrait && !slit) oval(cx + 1.2, cy - 2.55, 1.55, 1.55, 'white');
			if (eye === 'sueño') path('M-13 3L13 .4V-15H-13Z', b.mid, edge, w);
			ctx.restore();
			ctx.restore();
		}
		stalk(true);
		stalk(false);
		ctx.save();
		ctx.translate(nose - 9, -11 + py * 0.5 + hide * 2.5 + 2.2 * compress + 5 * fall);
		ctx.scale(1 - hide * 0.3, 1 - hide * 0.35 - 0.25 * fall);
		if (mouth === 'dientes') {
			inset(
				'M-14 -5Q-6 -2 8 -4Q11 6 -1 5Q-11 5 -14 -5Z',
				'#fffbec',
				edge,
				() => {
					path(portrait ? 'M-12 -5L-7 4L-4 -3L0 5L3 -3L6 4L9 -4' : 'M-7 -4L-2 2L2 -4', null, '#864028', 1.15);
				},
				1.55
			);
		} else if (mouth === 'rueda') {
			oval(-2, 0, 8.4, 7.4, '#a12225', edge, 1.7);
			const teeth = portrait ? 6 : 2;
			for (let i = 0; i < teeth; i++) {
				ctx.save();
				ctx.translate(-2, 0);
				ctx.rotate((i * TAU) / teeth);
				path(portrait ? 'M-1.9 -6L.2 -3L1.8 -6Z' : 'M-3 -6L0 -2L3 -6Z', '#fff2cd');
				ctx.restore();
			}
		} else if (mouth === 'labios') path('M-8 0Q-4 -5 0 -3Q3 -6 8 -1Q2 6 -8 0Z M-6 0L6 -1', '#df2a28', edge, 1.5);
		else path(mouth === 'raya' ? 'M-6 0L3 0' : 'M-3.4 -3L2.6 2M-3 2L2.8 -3.4', null, edge, 1.62);
		ctx.restore();
		ctx.restore();
	}
	return { draw, variants, scaleFor, width };
})();
