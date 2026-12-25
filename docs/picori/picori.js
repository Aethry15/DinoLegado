'use strict';
const resources = window.picoriResources;

const sheets = [resources.PAPER, resources.TREES, resources.FRAME, resources.HP, resources.EXP].map(src => {
	const img = new Image();
	img.src = src;
	return img;
});
const land = new Image(),
	announceBar = new Image(),
	announceTitles = new Image(),
	flightTitle = new Image(),
	column = new Image();
land.src = resources.LAND;
announceBar.src = resources.ANNOUNCE;
announceTitles.src = resources.ANNOUNCE_TITLES;
flightTitle.src = window.picoriFlightLabel.src;
column.src = resources.COLUMN;
const cv = document.getElementById('stage'),
	sheetCanvas = document.getElementById('sheet');
let g = cv.getContext('2d');
const pi = Math.PI,
	tau = 2 * pi,
	{ sin, cos } = Math;

function group(x, y, a, s, draw) {
	g.save();
	g.translate(x, y);
	g.rotate(a);
	g.scale(s, s);
	draw();
	g.restore();
}
function fill(path, color, stroke, w = 3) {
	g.fillStyle = color;
	g.fill(path);
	if (stroke) {
		g.strokeStyle = stroke;
		g.lineWidth = w;
		g.stroke(path);
	}
}
function path(d, ...args) {
	fill(new Path2D(d), ...args);
}
function ellipse(x, y, w, h, ...args) {
	let p = new Path2D();
	p.ellipse(x, y, w, h, 0, 0, tau);
	fill(p, ...args);
}
const clamp = x => Math.min(1, Math.max(0, x)),
	ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x)),
	E = (t, a, b) => ease((t - a) / (b - a));

// Ciclos de aleteo y desplazamiento al golpear.
const fly = [
	0.949, 0.991, 0.924, 0.754, 0.5, 0.193, -0.134, -0.448, -0.321, -0.188, -0.052, 0.083, 0.219, 0.35, 0.477, 0.621,
	0.747, 0.85, 0.925, 0.97, 0.985, 0.985, 0.984, 0.983, 0.981, 0.978
];
const strike = [
	0.904, 0.98, 0.979, 0.9, 0.189, -0.679, -0.618, -0.555, -0.489, -0.421, 0.03, 0.477, 0.85, 0.985, 0.978
];
const strikeY = [
	-12.05, -13.3, -14.55, -15.85, -6.15, 3.5, 2.25, 0.95, -0.3, -1.6, -5.65, -9.75, -11.55, -13.35, -10.3
];
const strikeX = [7.05, 7.75, 8.35, 9.1, 1.6, -5.8, -4.4, -2.95, -1.55, -0.15, 1.15, 2.55, 2.55, 2.55, 2.55];

// Cada rasgo usa el mismo índice (1 a 6) en la ficha y en el combate.
const traitNames = [
	['Rapaz', 'Acechador', 'Teroz', 'Guerrero', 'Elemental', 'Guardián'],
	['Clásica', 'Penacho Tormenta', 'Alada', 'Corona Fénix', 'Rayo', 'Melena Fluida'],
	['Espiral clásica', 'Espiral Voltio', 'Gancho rapaz', 'Pico largo', 'Pico compacto', 'Cuerno Fénix'],
	['Látigo en S', 'Rayo Voltio', 'Cola cometa', 'Horquilla halcón', 'Abanico Fénix', 'Doble látigo']
];
const uniform = k => [k, k, k, k];
let traits = uniform(1);
const eyeTones = [
	null,
	['#144c60', '#138f99', '#41e4db'],
	['#31551e', '#81c932', '#baff62'],
	['#712706', '#c36316', '#ffb533'],
	['#813a04', '#efa019', '#ffe442'],
	['#019890', '#1beacb', '#c2fffd'],
	['#13224c', '#296cd3', '#64caff']
];

// El trazo de combate se aplica antes de la escala por PV. La ficha y los ojos conservan su grosor.
const combatStrokeScale = 1.45;
function layer(d, color, cut, shade, detail, extras, edge = plume('#782415'), w = 2.82) {
	const p = new Path2D(d);
	fill(p, color);
	g.save();
	g.clip(p);
	if (cut) path(cut, shade);
	if (detail && extras) extras();
	g.restore();
	g.strokeStyle = edge;
	g.lineWidth = detail ? w : 3.05 * combatStrokeScale;
	g.stroke(p);
}
function gleam(d, color = plume('#ffef9c')) {
	path(d, color);
}
function trace(d, color = plume('#a54918'), w = 1.6) {
	path(d, 'transparent', color, w);
}
function newGaze(detail, far, blink, attacking = false) {
	const n = traits[0],
		c = eyeTones[n],
		glow = n === 5;
	g.save();
	if (!detail) g.scale(0.66, 0.72);
	if (far) g.scale(-0.49, 0.83);
	if (blink) {
		trace('M-14 0Q0 7 15 -1', '#662717', 2.8);
		g.restore();
		return;
	}
	g.scale(1, attacking ? 0.89 : 1);
	const shapes = [
		'',
		'M-17 -10Q4 -16 16 7C5 15 -13 13 -17 -10Z',
		'M-18 -9Q-3 -5 16 4C3 11 -14 13 -18 -9Z',
		'M-15 -1C-14 -23 16 -21 15 12C-2 19 -16 14 -15 -1Z',
		'M-18 -9Q-10 -13 0 -5L16 5Q-15 17 -18 -9Z',
		'M-17 -12Q14 -15 16 10Q-15 15 -17 -12Z',
		'M-17 -9Q11 -15 16 8Q-12 16 -17 -9Z'
	];
	if (glow) {
		g.save();
		g.shadowBlur = detail ? 11 : 4;
		g.shadowColor = '#10fff0';
		path(shapes[n], '#47ffed', '#8efff6', 4);
		g.restore();
	}
	if (detail && n === 4)
		layer(
			'M-20 -8Q-16 -12 -10 -12L-14 -17C0 -15 10 0 16 0L21 -4Q21 9 14 7Q0 4 -20 -8',
			plume('#e78923'),
			'M-22 -8L-16 -10L7 -3L16 1L18 7H-17Z',
			plume('#ad4315'),
			true,
			null,
			plume('#8e3811'),
			1.6
		);
	const p = new Path2D(shapes[n]);
	fill(p, glow ? '#49edde' : '#fff9e6');
	g.save();
	g.clip(p);
	const a = g.createLinearGradient(0, -10, 0, 11);
	c.forEach((col, i) => a.addColorStop(i / 2, col));
	const u = far ? -1.5 : 2,
		v = n === 3 ? -0.3 : -1;
	ellipse(u, v, n === 3 ? 10.7 : 10.3, n === 3 ? 14 : 11.8, detail ? a : c[1], glow ? '#31c8cb' : '#263232', 1.45);
	if (glow) {
		ellipse(u, 0, 7.5, 7.9, '#99fffb');
		ellipse(u, 0.1, 4.9, 5.4, '#f0fffa');
	} else {
		ellipse(u + (far ? -1 : 1), v - 1, n === 2 ? 3.5 : 6.5, n === 3 ? 9 : 7.6, '#152431');
		ellipse(u - 3.8, n === 2 || n === 4 ? -3 : -5, 3.55, 3.85, 'white');
		if (detail) ellipse(7, 4.1, 1.34, 1.4, '#fff');
	}
	g.restore();
	g.lineWidth = detail ? 2.35 : 2.6;
	g.strokeStyle = glow ? '#129eaa' : '#4a241c';
	g.stroke(p);
	if (detail && n === 6) gleam('M-19 -9Q7 -22 16 4Q4 -12 -19 -9', plume('#c97721'));
	g.restore();
}
function variantBill(detail) {
	const n = traits[2],
		dark = '#773818',
		cream = '#fff3c4';
	const finish = (shape, cut, accent, creases = '', deeper = '') => {
		const mix = g.createLinearGradient(232, 86, 244, 154);
		['#fff3bc', '#f4c777', '#d68a38'].forEach((c, i) => mix.addColorStop(i / 2, c));
		layer(
			shape,
			detail ? mix : '#ffda91',
			cut,
			detail ? '#b57031' : '#d9984c',
			detail,
			() => {
				if (deeper) gleam(deeper, '#d7954c');
				gleam(accent, cream);
				if (creases) trace(creases, '#8e471d', 1.8);
				trace('M226 97Q229 93 233 98', '#7b3916', 2.15);
			},
			dark,
			2.69
		);
		if (!detail) ellipse(230, 97, 3, 2, '#9c5625');
	};
	if (n === 2)
		finish(
			'M198 105Q212 104 220 90Q227 80 238 89Q242 94 258 95C314 95 329 156 289 168C263 175 250 150 266 139C275 132 289 142 282 150Q279 143 274 148Q274 157 284 155C299 150 288 128 267 132C241 138 233 152 216 119Q209 109 198 108Z',
			'M197 108Q212 102 233 110Q301 94 294 147Q286 124 267 134Q225 161 198 114Z M254 138Q267 152 284 153Q305 142 305 118C315 158 286 177 261 160Z',
			'M215 102Q225 87 236 94Q250 100 263 100Q292 102 299 125Q286 108 258 108Q234 111 215 102',
			'M207 108C228 110 249 101 271 110M263 145Q268 134 280 141'
		);
	if (n === 3)
		finish(
			'M198 106Q212 102 216 98Q223 79 234 84Q243 87 246 93C287 102 300 150 277 171Q275 148 260 148C230 153 225 148 216 119Q209 110 198 109Z',
			'M198 109Q218 108 233 119Q245 127 252 121Q269 114 279 150L278 173L211 161Z',
			'M215 105L225 91Q233 84 243 95Q230 91 215 105 M251 97Q275 102 282 135Q267 112 241 109Z',
			'M211 111Q225 113 240 125Q259 112 275 143M231 116Q235 101 246 94',
			'M215 112Q227 122 242 130Q256 122 267 132Q238 145 225 130Z'
		);
	if (n === 4)
		finish(
			'M198 106Q214 101 218 90Q223 81 232 91C255 108 311 117 325 167C285 136 262 134 229 131Q218 131 212 116L198 109Z',
			'M198 107Q213 102 235 111C272 116 296 130 327 165L325 177H209Z',
			'M216 102Q223 88 233 96C250 107 288 114 304 140Q275 116 243 112Z',
			'M209 108C242 111 288 119 311 148'
		);
	if (n === 5)
		finish(
			'M198 105Q214 102 218 91Q224 78 240 89Q272 109 258 145L248 133Q237 145 222 135L211 116L198 109Z',
			'M199 107Q212 107 221 113Q247 105 258 147L219 147Z',
			'M217 105Q224 87 237 92Q255 101 257 124Q245 105 231 105Z',
			'M207 108Q215 111 221 114Q241 109 251 132',
			'M216 116Q230 120 244 123Q232 131 221 126Z'
		);
	if (n === 6) {
		finish(
			'M198 107Q212 101 218 89Q223 82 232 89Q244 95 261 94Q287 118 275 157L266 145Q256 139 245 141Q225 149 215 121Q209 112 198 110Z',
			'M198 107Q216 108 224 115Q252 120 269 134L278 162L230 150Z',
			'M215 104Q221 90 230 92L242 111Z',
			'M209 110Q220 115 229 115Q253 119 268 134'
		);
		layer(
			'M240 96C257 105 282 95 302 63Q300 122 271 131Q241 125 240 96Z',
			'#ffdf96',
			'M237 102Q272 123 301 77L301 137H242Z',
			'#db9047',
			detail,
			() => {
				gleam('M245 101Q275 105 298 73Q283 105 251 109Z', '#fff6ca');
				trace('M251 98Q247 113 259 128M265 98Q263 113 278 126M281 90Q279 101 293 107', '#9b5420', 1.9);
			},
			dark,
			2.2
		);
	}
}
function variantCrest(detail, t) {
	const n = traits[1],
		burn = plume('#c54919'),
		honey = plume('#ffb333'),
		pale = plume('#ffdb6e'),
		auburn = plume('#8c2b13');
	group(205, 51, (n === 6 ? 0.042 : 0.018) * sin(t * tau * 2), 1, () => {
		g.translate(-205, -51);
		if (n === 2) {
			layer(
				'M222 63Q200 40 166 43L172 48Q134 38 94 61L104 48L74 56Q86 37 103 32L66 28L92 14L73 -5Q105 7 124 3L116 -5L149 4L129 -23Q152 -22 177 -3L167 -32Q196 -18 207 7L211 -11Q222 4 222 26L232 13Q236 38 222 63Z',
				plume('#f77b22'),
				'M64 26Q129 4 165 28L152 14Q192 24 218 51L233 23L227 67L107 62L68 55Z',
				burn,
				detail,
				() => {
					gleam(
						'M109 7L162 16L144 -8L186 16L179 -16Q201 6 206 29L213 6L218 47L192 19L195 31L171 18L177 28Z',
						plume('#ffcd46')
					);
					gleam('M72 26L116 17L153 29L123 26L138 31Q100 31 90 43L108 28Z', plume('#ffab35'));
					gleam('M169 10L195 18L184 -8L203 28L189 21L192 25Z', plume('#fff19c'));
					trace('M93 37Q123 22 165 38L156 31Q187 37 208 51M173 -22L183 1', auburn, 1.9);
				},
				auburn,
				2.96
			);
		}
		if (n === 3) {
			layer(
				'M209 52Q190 12 198 -23L217 11L219 -5Q243 21 223 59Z',
				plume('#f19a35'),
				'M189 -12L209 33L208 9L225 41L232 43L228 61L201 61Z',
				plume('#bc5019'),
				detail,
				() => {
					gleam('M202 -5Q211 9 213 23L218 16L220 38Z', plume('#ffdd77'));
				}
			);
			layer(
				'M193 51Q165 2 96 -23Q103 5 128 19L80 -1Q94 28 120 34L87 24Q100 45 125 47L102 50Q126 63 145 57L134 65Q172 66 193 51Z',
				pale,
				'M91 -19L151 31L115 19L148 38L111 38L148 48L122 56L180 66L197 54L182 40Z',
				plume('#ef8c26'),
				detail,
				() => {
					gleam('M104 -13L158 17L134 8L159 29Z', plume('#fff3b3'));
					trace('M127 19L153 31M120 34L151 41M125 47L144 49');
				},
				plume('#9e4116')
			);
			layer(
				'M205 59Q193 54 184 32L147 2Q150 18 162 29L143 23Q146 35 161 40L147 39Q163 56 179 54Q186 60 205 59Z',
				plume('#ffcc5a'),
				'M146 11L169 35L160 35L186 51L168 51L202 61L145 58Z',
				plume('#eb8422'),
				detail,
				() => {
					gleam('M156 13L182 33L188 46L166 30Z');
				},
				plume('#a64b19'),
				2
			);
		}
		if (n === 4) {
			layer(
				'M212 65Q174 42 139 51L148 43L94 53L109 42Q76 29 79 8Q94 20 119 24Q85 1 101 -28Q113 8 155 19L138 -13L161 1Q151 -13 166 -35L193 8L198 -21Q215 -6 215 17L227 -7Q238 24 224 44L235 36Q229 57 212 65Z',
				honey,
				'M85 11L139 37L104 1L160 31L150 5L178 24L196 23L211 41L220 27L216 49L233 41L217 67L119 54L89 46Z',
				plume('#c75a21'),
				detail,
				() => {
					gleam('M102 -19Q113 15 149 23L127 19L151 37Q112 26 102 -19M166 -28L185 1L178 -2L194 24L172 11Z');
					gleam('M155 41L138 31L173 36L152 6L187 29L181 8L205 47L179 37L176 41Z', plume('#ffca4b'));
					trace('M167 -9L182 19M210 21L203 2M109 42L137 42L109 27M147 24L128 12');
				}
			);
			layer(
				'M211 68L195 52L172 40L161 12L183 28L190 6L205 25L214 7L222 34Z',
				plume('#ffe06b'),
				'M161 11L198 48L196 12L222 38L210 70Z',
				plume('#f09323'),
				detail,
				() => {
					trace('M176 27L199 49M192 19L201 34');
				},
				plume('#a7471c'),
				2.3
			);
			layer(
				'M211 65L197 47L207 27L218 45Z',
				plume('#ffed96'),
				'M209 28L210 53L217 44L214 60L209 67Z',
				plume('#ee8822'),
				detail,
				() => gleam('M207 34L207 46L202 47Z', 'white'),
				plume('#8e381c'),
				2.5
			);
		}
		if (n === 5) {
			layer(
				'M222 55L184 19L202 18L180 -22L212 7L209 -13L238 33L224 29Z',
				plume('#ffdc43'),
				'M177 -31L202 10L219 20L209 18L222 55L190 14Z',
				plume('#f39322'),
				detail,
				() => gleam('M196 -4L220 15L218 7L229 26L218 23L219 40L211 17Z', plume('#fff8bc')),
				plume('#ae4e15')
			);
			layer(
				'M195 64L89 26L119 23L63 -19L155 14L145 -10L192 27L153 29Z',
				plume('#ffdc48'),
				'M55 -17L134 25L111 29L190 51L201 70L73 39Z',
				plume('#f19521'),
				detail,
				() => {
					gleam('M86 -6L165 20L157 6L177 23L140 25L177 53L127 32L144 29Z', plume('#fff8b7'));
					trace('M96 27L122 27', plume('#ce611f'));
				},
				plume('#ae4e15'),
				2.8
			);
		}
		if (n === 6) {
			layer(
				'M221 58C179 39 153 87 109 69Q85 64 64 77Q72 48 112 43Q86 36 63 44Q77 21 113 27Q129 28 146 16Q104 30 95 0Q114 11 139 -1Q148 -6 162 -5Q150 -10 154 -24C167 -6 202 -29 223 7Q236 19 229 37Q245 39 237 62C236 51 228 50 221 58Z',
				plume('#ffbf4c'),
				'M65 39Q111 41 137 23Q167 0 196 19Q154 14 135 40C107 59 106 45 77 57L101 51Q80 59 72 75Q96 58 114 54C162 53 172 21 206 37Q184 32 169 53Q139 86 52 87Z',
				plume('#df7428'),
				detail,
				() => {
					gleam('M98 3Q121 19 159 -1Q184 -12 209 24Q189 5 165 10C134 20 120 27 98 3 M208 4Q231 22 221 47Q224 25 208 4');
					gleam(
						'M156 -16C181 -4 192 -24 218 9Q199 -6 180 0L197 6Q164 2 156 -16M119 47C149 38 159 3 200 26Q167 15 147 41Z',
						plume('#ffec91')
					);
					trace(
						'M109 44C146 43 152 5 191 18M117 66Q151 66 175 43M161 -4Q194 -5 213 39M224 8Q231 26 220 50M230 37L226 46',
						plume('#b45120')
					);
				},
				plume('#8b3215')
			);
		}
	});
}
function variantTail(detail, t, d = 0) {
	const n = traits[3],
		s = sin(t * tau * (detail ? 1 : 5 / 3)),
		r = detail ? 0.045 * s : 0.057 * s;
	const ink = plume('#852912');
	group(145, 183, r + (detail ? 0 : d * 0.045), 1, () => {
		g.translate(-145, -183);
		if (n === 2) {
			layer(
				'M127 172L100 264L188 230L183 267L308 193L216 226L221 189L143 223L159 183Z',
				plume('#ffda40'),
				'M90 255L193 220L190 253L308 193V273H95Z',
				plume('#eb8225'),
				detail,
				() => {
					gleam('M112 246L133 189L128 236L211 201L206 239L273 211L199 250L202 214Z', plume('#fff7c2'));
					trace('M117 255L192 226L189 257L259 222', plume('#c7681e'));
				},
				plume('#aa4919'),
				3.1
			);
		}
		if (n === 3) {
			layer(
				'M138 172C99 212 112 249 178 244C224 240 247 215 258 205L250 220Q283 216 307 194Q298 222 275 231L307 226Q289 244 260 248L273 254Q237 268 210 260L217 269C160 264 119 266 99 232Q91 209 113 180Z',
				plume('#f59b31'),
				'M96 196Q92 252 181 251Q242 248 284 223Q261 243 247 245L263 245L216 254Q226 259 247 260L153 271L96 247Z',
				plume('#ce581d'),
				detail,
				() => {
					gleam(
						'M119 233C153 259 215 234 249 214L229 231Q270 226 293 209Q263 239 214 241L224 235Q182 253 119 233',
						plume('#ffdd75')
					);
					gleam(
						'M110 199Q101 232 139 247L120 240Q97 227 110 199M184 250Q203 241 242 243L222 249L242 256Q209 258 184 250'
					);
					trace('M207 259L179 255M255 248L234 249M281 228Q260 237 232 240M169 247L194 242', plume('#b64616'));
				},
				ink
			);
		}
		if (n === 4) {
			layer(
				'M146 181Q153 205 180 212Q260 209 306 255Q243 229 184 239Q215 263 271 275Q181 280 111 199L111 178Z',
				plume('#ffb445'),
				'M103 191Q174 256 229 263L258 273L178 267L107 206ZM158 224L234 223L301 252L181 240Z',
				plume('#de7022'),
				detail,
				() => {
					gleam(
						'M138 203Q155 224 193 228L181 223Q240 216 281 243Q241 216 177 215Q161 214 138 203 M154 235L210 266L177 242Z',
						plume('#ffe595')
					);
					trace('M183 238L159 221Q182 229 201 229M172 235L205 264M210 229L229 235M239 229L247 236', plume('#b4511c'));
				},
				ink
			);
		}
		if (n === 5) {
			const plumes = [
				[305, 207, 239, 225],
				[311, 231, 226, 236],
				[295, 256, 206, 242],
				[262, 272, 195, 249],
				[216, 276, 167, 247],
				[167, 259, 147, 229]
			];
			for (const [i, [X, Y, A, B]] of plumes.entries()) {
				const bow = 12 + i * 1.6;
				layer(
					'M119 175 Q' +
						A +
						' ' +
						(B - bow) +
						' ' +
						X +
						' ' +
						Y +
						' Q' +
						(X + 2) +
						' ' +
						(Y + 22) +
						' ' +
						(X - 36) +
						' ' +
						(Y + 16) +
						' Q' +
						(A - 16) +
						' ' +
						(B + 18) +
						' 124 198Z',
					i % 2 ? plume('#feaa35') : plume('#f88a29'),
					'M121 183Q' + A + ' ' + B + ' ' + X + ' ' + Y + 'V300H126Z',
					plume('#c8531d'),
					detail,
					() => {
						gleam(
							'M150 201Q' + A + ' ' + (B - 4) + ' ' + (X - 8) + ' ' + (Y + 1) + 'Q' + A + ' ' + (B + 10) + ' 150 201Z',
							plume('#ffcc55')
						);
					},
					ink,
					2.25
				);
			}
			layer(
				'M157 165Q166 189 222 196L205 205L225 213L187 216L196 228L160 217L161 238L135 215L131 225L114 196Z',
				plume('#ffcf53'),
				'M110 192L149 207L143 199L175 211L172 202L212 213L215 233L149 246Z',
				plume('#e87c22'),
				detail,
				() => gleam('M138 190L162 198L173 198L197 210L162 205Z'),
				ink,
				2.45
			);
		}
		if (n === 6) {
			layer(
				'M109 181C98 210 119 252 173 232C231 213 250 160 303 221L287 214L289 228C241 193 235 232 184 248C130 268 91 234 109 181Z',
				plume('#f69a2b'),
				'M101 202Q126 262 208 222Q265 183 296 222L283 248L141 272L94 225Z',
				plume('#d3631e'),
				detail,
				() => {
					gleam('M124 227Q157 251 215 208C236 192 265 185 290 208Q258 189 223 215Q151 257 124 227', plume('#ffda61'));
				},
				ink,
				2.6
			);
			layer(
				'M138 181C111 211 79 269 144 266C198 262 275 191 312 267L292 254L294 268C260 222 191 281 142 279C66 283 94 211 119 182Z',
				plume('#ffbc43'),
				'M93 227Q85 299 210 254Q278 229 309 269L289 275L98 295Z',
				plume('#db6624'),
				detail,
				() => {
					gleam('M107 261C143 300 253 194 295 247C246 211 151 298 107 261', plume('#fff39b'));
					trace('M113 214Q95 238 106 258');
				},
				ink,
				2.6
			);
		}
	});
}
// Los rasguños y los morados se dibujan en las coordenadas de cada pieza.
// Sus colores son independientes del plumaje.
function scratches(x, y, angle, scale) {
	group(x, y, angle, scale, () => {
		const cuts = 'M-14 -3Q-5 -6 14 -5Q1 -3 -12 0ZM-11 5Q-3 2 10 2L-8 8Z';
		group(0, 1.8, 0, 1, () => path(cuts, '#ffe0a7bc'));
		path(cuts, '#72261f');
		trace('M-8 -8L-4 0M2 1L5 6', '#712327', 1.7);
	});
}

function cheekWound() {
	// El moretón se limita al plumaje de la mejilla.
	const shadow = g.createRadialGradient(178, 99, 1, 178, 99, 18);
	shadow.addColorStop(0, '#492035b8');
	shadow.addColorStop(0.53, '#78375494');
	shadow.addColorStop(1, '#9a344100');
	path('M161 90L176 94L172 89Q185 97 198 97Q192 104 178 106L183 103Q171 105 161 99L170 99Z', shadow);
	path('M138 83L166 93L157 93L164 98Q150 94 138 83Z', '#8c393274');
	path('M137 83Q148 89 170 95L156 94L160 97L149 93Z M143 95L156 100L151 100Z', '#791d21');
	path('M147 89Q158 92 156 96C153 103 157 110 151 112Q146 111 150 104Q153 96 147 89Z', '#a31516');
	path('M154 94L153 104L152 99L150 92Z M150 109Q151 105 153 106L152 110Z', '#f4522a');
}

function wingWound() {
	path('M100 155Q115 132 143 129L137 135L155 131Q136 148 119 151L124 145Z', '#86323f77');
	path('M98 159L124 136L121 142L145 130Q133 141 113 149Z M119 157L140 144L135 150Z', '#782125');
	path('M101 157L120 143L117 147L131 141Q120 150 112 151L99 164Z', '#b41c13');
	path('M98 161L111 154L106 158Z M129 154L140 147L136 151Z', '#ffda8a');
}

// La vida solo selecciona marcas sobre el mismo dibujo y la misma animación.
const sheetMarks = {
	scratched: {
		chest: () => scratches(194, 169, -0.34, 0.82),
		cheek: () => scratches(157, 93, 0.56, 1.05),
		wing: () => scratches(115, 151, -0.72, 1.17)
	},
	critical: {
		chest: () => path('M184 177L202 166L198 171Z M194 178L208 170L204 174Z', '#812727'),
		cheek: cheekWound,
		wing: wingWound
	}
};

// Modelo detallado para la ficha y el retrato junto a las barras.
function detailedPicori(t = 0, icon = false, marks) {
	const blink = !icon && t > 2.64 && t < 2.77;
	const phase = t * tau,
		breath = icon ? 0 : sin(phase),
		flap = icon ? 0 : sin(phase * 2);
	const border = plume('#782415'),
		caramel = plume('#a84a1a'),
		sienna = plume('#933916'),
		deep = plume('#682016');
	function fade(x, y, X, Y, ...tones) {
		const ramp = g.createLinearGradient(x, y, X, Y);
		tones.forEach((s, i) => ramp.addColorStop(i / (tones.length - 1), s));
		return ramp;
	}
	function feather(outline, base, draw, c = border, w = 2.85) {
		const shape = new Path2D(outline);
		fill(shape, base);
		g.save();
		g.clip(shape);
		draw();
		g.restore();
		g.lineWidth = w;
		g.strokeStyle = c;
		g.stroke(shape);
	}
	const mark = (d, c = caramel, w = 1.55) => path(d, 'transparent', c, w);
	if (!icon && traits[3] !== 1) variantTail(true, t);
	else if (!icon)
		group(139, 188, 0.05 * breath, 1, () => {
			g.translate(-139, -188);
			feather(
				'M149 166C151 189 101 203 97 237C92 277 152 278 209 256C275 230 271 243 294 239Q308 237 314 221C285 232 286 203 214 230C161 250 129 256 128 236Q127 220 170 196Z',
				fade(165, 198, 174, 263, plume('#ffa840'), plume('#ed7522'), plume('#ce481a')),
				() => {
					path(
						'M93 236C102 267 144 266 200 247C259 227 264 227 289 232Q309 234 319 211L316 241L202 272L95 277Z',
						plume('#9e3219')
					);
					path('M134 195C125 212 99 243 135 252Q124 241 132 222L166 193Z', plume('#ad3817'));
					path(
						'M109 237Q111 216 134 202Q116 222 113 242Z M176 248C210 238 249 214 281 225C242 220 228 240 176 248',
						plume('#ffb353')
					);
					mark('M110 250Q120 261 148 259Q175 258 217 243Q262 226 285 230', plume('#bc4316'), 1.4);
				},
				deep,
				3.1
			);
		});
	group(139, 135, 0.065 * flap, 1, () => {
		g.translate(-139, -135);
		feather(
			'M161 107Q63 69 18 98C24 108 57 118 74 123Q44 132 29 143Q48 155 116 152L166 133Z',
			fade(29, 83, 45, 150, plume('#ffad45'), plume('#e76925'), plume('#ca4819')),
			() => {
				path(
					'M16 99Q36 110 78 112L105 123L77 124Q24 121 16 99 M25 139Q55 151 107 133L107 159L34 155Z',
					plume('#ae391b')
				);
				path('M27 96Q57 84 89 92Q54 89 27 96M37 141Q60 130 79 129L53 137Z', plume('#ffd177'));
				mark('M73 123Q102 119 111 128', deep, 2);
			}
		);
	});
	feather(
		'M92 147Q105 89 183 82Q219 84 227 127L223 132Q241 150 243 157L230 156Q236 164 233 176L224 174L226 182L217 181Q202 195 175 200L153 214L157 204Q127 218 100 211L118 195L91 199Q116 176 92 147Z',
		fade(143, 114, 179, 212, plume('#ca4a16'), plume('#ffac43'), plume('#f57723')),
		() => {
			path(
				'M95 192Q134 187 166 158Q195 176 219 161L231 169Q214 196 168 194L143 203L148 195L102 216Z',
				plume('#ffcc64')
			);
			path(
				'M117 212Q165 178 171 151Q200 152 218 140L232 148L222 137L245 153L232 156L237 172L218 164Q207 191 163 190L137 202L146 190Z',
				plume('#ffe692')
			);
			path(
				'M76 142L180 121L224 113L224 132Q215 138 202 140L224 150L193 146L200 164Q184 160 172 151Q166 186 109 202L134 180L94 184Z',
				plume('#d36820')
			);
			path('M111 92L218 100L223 127Q209 141 185 140L199 149Q184 152 171 146Q155 180 115 184Z', plume('#b54419'));
			mark('M169 183Q198 185 216 171M175 199Q194 195 206 183M214 146L231 156', plume('#b55720'));
		}
	);
	marks?.chest();
	group(171, 110, 0.028 * breath, 1, () => {
		g.translate(-171, -110);
		if (traits[1] === 1)
			feather(
				'M189 50C157 32 131 23 93 22L101 30Q84 27 70 22Q77 35 94 43L75 39Q83 50 104 55L91 56Q112 68 146 74Z',
				fade(105, 22, 97, 58, plume('#ffba45'), plume('#ff9227'), plume('#ce4719')),
				() => {
					path('M75 26Q106 38 124 36L105 26Q132 28 168 49Q141 42 115 42L124 46Q98 44 75 26', plume('#ffd469'));
					path('M90 39Q107 46 137 48L119 51L159 54L148 64Q102 55 90 39', plume('#b03b14'));
					mark('M91 43Q110 51 133 51', deep, 1.8);
				}
			);
		feather(
			traits[1] === 1
				? 'M147 36Q135 23 138 16Q149 27 179 29Q194 31 200 36Q198 28 201 24C207 36 227 40 235 57L238 52Q249 62 246 79L252 92L246 107L224 119Q210 137 171 133L154 127Q126 129 107 121L120 118Q87 115 70 104L80 100L68 80L97 88L73 66Q88 69 107 69Q84 60 76 53L120 57L99 45L135 48L116 35Z'
				: 'M83 70Q119 64 130 48C152 22 218 18 235 57L238 52Q249 62 246 79L252 92L246 107L224 119Q210 137 171 133L154 127Q126 129 107 121L120 118Q87 115 70 104L80 100L68 80L97 88L73 66Z',
			fade(169, 23, 157, 127, plume('#ffe27d'), plume('#ffbf46'), plume('#ffab3d'), plume('#ef7823')),
			() => {
				path(
					'M137 19Q151 30 174 31Q188 32 204 41Q205 38 204 35Q223 45 232 60Q212 45 188 42L193 47Q164 36 151 38Z',
					plume('#ffef9b')
				);
				path(
					'M111 49C140 56 158 44 183 60L176 53Q199 61 206 77C186 57 149 70 111 49M86 57Q114 69 146 66L132 62Z',
					plume('#ffe990')
				);
				path(
					'M70 70Q105 83 142 78Q121 73 102 61Q123 71 160 74L176 86L160 93L196 113L222 112Q210 130 174 126Q142 126 120 108L132 109Q110 101 87 104Q100 100 113 98L82 90Z',
					plume('#f18b29')
				);
				path(
					'M83 82Q104 87 144 86L137 81Q163 89 173 80Q190 102 214 93L225 80Q229 67 241 63L250 79L254 98L229 118Q189 127 156 109L164 107Q147 105 132 97L150 98Q134 91 83 82Z',
					plume('#ffda74')
				);
				path('M76 99Q107 110 148 109L134 113Q164 115 189 124Q207 127 230 110L231 138L105 143Z', plume('#d7601b'));
				path('M119 117Q145 118 163 124Q197 137 223 116Q217 143 160 138Z', plume('#af4216'));
				path(
					'M104 103Q125 110 154 106L144 109Q125 112 104 103 M130 92L154 94L145 90Q163 92 170 102L153 99Z',
					plume('#ffe690')
				);
				mark(
					'M147 36Q175 35 193 46M135 48Q159 46 180 54M121 57Q133 63 160 65M108 69Q126 72 140 71M96 87Q119 90 129 96M121 118Q141 115 150 121',
					plume('#bd5c20'),
					1.45
				);
				path('M145 76Q159 71 176 78L168 71Q190 59 210 87Q196 65 185 63Q173 63 145 76', plume('#df7523'));
				path('M166 69Q189 60 204 79Q185 67 166 69M179 46Q190 45 197 51L180 47Z', plume('#fff3af'));
			},
			border,
			2.95
		);
		if (traits[1] !== 1) variantCrest(true, icon ? 0 : t);
		marks?.cheek();
		function iris(x, y, scale, angle) {
			group(x, y, angle, scale, () => {
				if (blink) {
					mark('M-15 1Q0 7 15 -2', '#682016', 2.85);
					return;
				}
				const shape = 'M-17 -10Q4 -16 16 7C5 15 -13 13 -17 -10Z';
				feather(
					shape,
					'#ffffe9',
					() => {
						ellipse(2, 0, 10.9, 12.1, fade(0, -10, 0, 10, '#144c60', '#138f99', '#41e4db'), '#163745', 1.65);
						ellipse(3, -1, 6.6, 8.1, '#122837');
						ellipse(-1.9, -4.8, 3.55, 3.8, 'white');
						ellipse(7.4, 4.3, 1.45, 1.45, '#faffef');
					},
					'#532019',
					2.35
				);
			});
		}
		if (traits[0] !== 1) {
			group(237, traits[0] === 3 ? 76 : 79, 0.16, 1, () => newGaze(true, true, blink));
			group(193, traits[0] === 3 ? 78 : 81, 0.058, 1, () => newGaze(true, false, blink));
		} else {
			group(237, 79, 0.16, 1, () => {
				g.scale(-0.45, 0.84);
				iris(0, 0, 1, 0);
			});
			iris(193, 81, 1, 0.058);
		}
		if (traits[2] !== 1) variantBill(true);
		else
			feather(
				'M198 105Q212 103 219 94Q227 82 237 87L249 93C288 101 313 111 314 135C315 153 298 166 282 162C261 158 259 138 276 130C264 125 245 125 232 126Q219 127 211 114Q207 109 198 107Z',
				fade(249, 90, 241, 153, '#fff3bc', '#efc079', '#d48f46'),
				() => {
					path('M198 105Q221 106 254 111Q281 116 289 135Q278 127 261 126L231 128L211 121Z', '#b57234');
					path(
						'M218 101Q232 85 242 95L238 96C268 101 302 112 307 132Q298 117 259 107L269 112Q239 103 218 105Z',
						'#fff6cb'
					);
					path('M238 95Q275 102 292 114Q277 104 256 102Z', '#fffde3');
					path('M267 148C283 166 311 145 306 126Q320 138 307 155Q270 176 267 148', '#c07a39');
					path('M269 145Q273 131 286 135Q295 142 285 144Q297 140 288 133Q269 124 269 145', '#ffebae');
					mark('M275 130C290 128 297 143 285 145Q280 145 280 141M229 97Q231 94 235 98', '#82401d', 2.1);
					mark('M205 108Q256 105 275 119', '#95521f', 1.55);
				},
				'#75351a',
				2.65
			);
	});
	group(164, 138, 0.085 * flap, 1, () => {
		g.translate(-164, -138);
		feather(
			'M173 125Q166 117 153 116Q96 96 69 107L81 113L67 119Q86 131 112 133L89 137L99 141Q62 161 48 180Q74 184 115 175Q100 184 86 197C121 193 169 169 177 146Q181 134 173 125Z',
			fade(123, 107, 142, 184, plume('#ffe588'), plume('#ffb23b'), plume('#e36b21')),
			() => {
				path(
					'M44 178Q79 169 104 151L101 160Q126 154 165 138L150 152L111 177Q79 185 44 178 M90 196Q137 175 174 145Q168 183 90 196',
					plume('#c44b19')
				);
				path(
					'M68 128Q108 131 124 141L117 136Q142 147 151 145L175 135Q165 118 143 116L135 112L99 100L65 108L95 119Q81 119 68 121Z',
					plume('#ffe080')
				);
				path('M68 120Q113 121 145 143Q118 130 93 128Z M94 111Q140 123 145 131Q126 123 94 119Z', plume('#fff0a6'));
				path('M56 174Q84 153 126 145L115 151Q152 145 170 139Q123 159 110 161L116 154Q91 160 56 174', plume('#ffbe4c'));
				mark(
					'M115 175Q135 166 149 157M99 141Q129 134 146 144L165 137M111 133Q98 127 81 126M90 114Q119 117 139 129',
					plume('#ad4d1c'),
					1.55
				);
				path('M150 119Q167 119 175 137Q166 125 143 124Z', plume('#ffed9c'));
			},
			plume('#923a18'),
			2.6
		);
		marks?.wing();
	});
}

// Modelo simplificado para el campo de batalla.
const lineWeight = 2.06;

function plumage(d, baseColor, cut, shade, outline = plume('#782f1e'), width = lineWeight) {
	const shape = new Path2D(d);
	fill(shape, baseColor);
	if (cut) {
		g.save();
		g.clip(shape);
		path(cut, shade);
		g.restore();
	}
	g.lineWidth = width * combatStrokeScale;
	g.strokeStyle = outline;
	g.stroke(shape);
}
function tail(t, d) {
	const lag = sin(t * tau * (5 / 3) - 0.8),
		v = sin(t * tau * (5 / 3) - 1.8),
		a = sin(t * tau * (5 / 3));
	const p = [
		[-19, 24],
		[-72 - d * 14, 48 + 8 * a],
		[-56 - d * 9, 97 + 9 * a],
		[8 - d * 59, 75 + 12 * lag],
		[42 - d * 90, 64 + 18 * lag],
		[53 - d * 129, 75 + 12 * v],
		[65 - d * 156, 68 + 10 * v]
	];
	const pts = [];
	for (let n = 0; n < 2; n++)
		for (let i = 0; i <= 32; i++) {
			if (n && i === 0) continue;
			let k = i / 32,
				L = 1 - k;
			pts.push(
				[0, 1].map(
					axis =>
						p[n * 3][axis] * L ** 3 +
						3 * p[n * 3 + 1][axis] * L * L * k +
						3 * p[n * 3 + 2][axis] * L * k * k +
						p[n * 3 + 3][axis] * k ** 3
				)
			);
		}
	const normals = pts.map(([x, y], i) => {
		let [x1, y1] = pts[Math.max(0, i - 1)],
			[x2, y2] = pts[Math.min(64, i + 1)],
			k = i / 64,
			w = (12.2 - 6.5 * k) * (1 - k ** 11),
			s = w / Math.hypot(x2 - x1, y2 - y1);
		return [(y1 - y2) * s, (x2 - x1) * s];
	});
	function ribbon(from, to, c, border) {
		const line = f => pts.map(([x, y], i) => [x + normals[i][0] * f, y + normals[i][1] * f]);
		path('M' + line(from).concat(line(to).reverse()).join('L') + 'Z', c, border, lineWeight * combatStrokeScale);
	}
	ribbon(-1, 1, plume('#ed7928'), plume('#792c19'));
	ribbon(0.31, 0.83, plume('#ca511c'));
}
function wing(flap, far, d, pose) {
	const f = (flap + 0.7) / 1.7;
	const fold = pose.fold ?? 0,
		brace = far ? 0 : (pose.brace ?? 0);
	const turn = (far ? 0.05 : -0.31) + (far ? 0.87 : 1.05) * f - 0.39 * d;
	const angle = turn * (1 - fold) + fold * (-0.21 + sin(tau * pose.clock) * 0.01);

	group((far ? -11 : -21) + brace * 16, far ? 0 : 10, angle * (1 - brace) + brace * 2.56, far ? 0.8 : 1, () => {
		g.scale(1 + d * 0.1 - 0.29 * fold - 0.13 * brace, 0.86 + 0.15 * sin(pi * f) - 0.22 * fold + 0.43 * brace);
		plumage(
			'M0 -14 Q-17 -26 -54 -23 Q-75 -23 -91 -32 Q-88 -13 -65 -6 Q-79 -4 -88 -8 Q-77 11 -55 11 L-77 16 Q-62 30 -39 24 L-50 34 Q-23 39 -6 22 Q6 9 0 -14Z',
			far ? plume('#e98225') : plume('#ffbb42'),
			'M-95 -17 Q-64 2 -38 0L-51 8Q-18 12 6 -3 V45H-96Z',
			far ? plume('#c6531a') : plume('#ed8723')
		);
	});
}
function eye(x, y, far, blink, attacking) {
	group(x, y, -0.15, far ? 0.74 : 0.92, () => {
		if (far) g.scale(0.56, 1);
		if (blink) {
			path('M-8 1Q0 -5 8 1', 'transparent', '#53282a', 2.1);
			return;
		}
		g.scale(1, attacking ? 0.9 : 1);
		ellipse(0, 0, 10, 10.6, '#fff7d9', '#783821', 1.6);
		ellipse(1.7, 0.4, 7.8, 9, '#11c8b7');
		ellipse(3.5, -0.6, 4.4, 6.2, '#142c36');
		ellipse(1, -3.4, 2.5, 2.6, 'white');
	});
}
function face(t, d, blink, attacking) {
	if (traits[1] === 1)
		group(10, -37, 0.05 * sin((t * tau * 5) / 3 + 0.5) - d * 0.08, 1, () => {
			plumage(
				'M19 -4 Q-6 -19 -36 -19 L-60 -25 L-53 -17 L-73 -22 Q-66 -10 -49 -7 L-67 -7 Q-56 5 -37 6 L-45 10 Q-16 17 14 6Z',
				plume('#ed8923'),
				null,
				null,
				plume('#893815'),
				1.95
			);
		});
	plumage(
		traits[1] === 1
			? 'M-20 -32 L-46 -41L-24 -42L-36 -50Q-20 -47 -6 -48Q-15 -54 -18 -64Q-7 -57 7 -56Q17 -56 25 -51L23 -60Q27 -55 37 -50 L45 -43L46 -47Q60 -39 59 -28L63 -21L58 -15Q50 2 37 5Q19 10 -5 1L-19 1L-13 -4L-35 -8L-24 -12Q-40 -14 -52 -26L-24 -23L-35 -32Z'
			: 'M-25 -39Q-8 -60 22 -53Q55 -48 59 -28L63 -21L58 -15Q50 2 37 5Q19 10 -5 1L-19 1L-13 -4L-35 -8L-24 -12Q-40 -14 -52 -26L-24 -23L-35 -32Z',
		plume('#ffc249'),
		'M-55 -24 Q-24 -11 -4 -14L-12 -10Q17 -2 43 -14L43 12L-60 12Z',
		plume('#ed8b24')
	);
	if (traits[1] !== 1)
		group(43, -37, 0, 0.65, () => {
			g.scale(1, 0.88);
			g.translate(-219, -62);
			variantCrest(false, t);
		});
	else ellipse(16, -42, 5.2, 2.3, plume('#fff4c5'));
	if (traits[0] !== 1) {
		group(53, -27, 0.03, 0.76, () => newGaze(false, true, blink, attacking));
		group(18, -22, 0.02, 0.92, () => newGaze(false, false, blink, attacking));
	} else {
		eye(53, -27, true, blink, attacking);
		eye(18, -22, false, blink, attacking);
	}
	if (traits[2] !== 1) {
		group(22, -7, 0, 0.68, () => {
			g.translate(-198, -105);
			variantBill(false);
		});
		return;
	}
	plumage(
		'M22 -9 Q30 -9 38 -17 Q45 -23 54 -18 Q61 -15 74 -11 Q101 -2 101 19 Q100 38 82 38 Q66 38 66 25 Q66 13 78 15 Q72 5 48 5 Q30 6 22 -9Z',
		'#ffdb91',
		'M21 -10Q36 -5 54 -4Q82 -2 86 17L78 17Q68 24 83 30Q96 32 102 17L104 43L20 43Z',
		'#d9984c',
		'#783819',
		2.1
	);
	ellipse(45, -13, 2.3, 1.4, '#9c5625');
}
function picori(t, flap, d, blink, attacking, pose = { clock: t }) {
	// La cola pivota en la base y descansa detrás del cuerpo al tomar tierra.
	g.save();
	const rest = pose.rest ?? 0;
	if (rest || pose.tailDrop) {
		g.translate(-30, 26);
		g.rotate(-0.25 * (pose.tailDrop ?? 0));
		g.transform(1, -0.16 * rest, 0, 1 - 0.62 * rest, 0, 0);
		g.translate(30, -26);
	}
	if (traits[3] === 1) tail(t, d);
	else
		group(-30, 26, 0, 0.585, () => {
			g.translate(-145, -183);
			if ([2, 3, 6].includes(traits[3])) g.transform(1, 0.11, 0, 1, 0, -15);
			if ([2, 3, 4, 6].includes(traits[3])) {
				g.translate(0, 183);
				g.scale(1, 1.12);
				g.translate(0, -183);
			}
			variantTail(false, t, d);
		});
	g.restore();
	wing(flap, true, d, pose);
	plumage(
		'M-40 -29Q-77 -5 -62 25L-71 30L-54 35L-57 48L-39 44L-37 56L-23 49Q6 59 23 42L30 43L29 35Q40 27 42 9L36 -15Z',
		plume('#ffb237'),
		'M-70 -25 L40 -22 L45 18Q24 19 7 12L14 21Q-9 18 -19 9 Q-12 34 22 41Q-28 68 -69 50Z',
		plume('#e47721')
	);
	group(
		5 + (pose.nod ?? 0),
		-9 + 7 * rest,
		(pose.tilt ?? 0) + 0.042 * sin((t * tau * 5) / 3 + 0.6) - d * 0.11,
		1,
		() => {
			g.translate(-5, 9);
			face(t, d, blink, attacking);
		}
	);
	wing(flap, false, d, pose);
}

// Simulación local con los Dinos de referencia.
const $ = id => document.getElementById(id);
const [play, attack, slow, zoom, seek, maximum, maxlabel, dojo, volcan, showNames] = [
	'play',
	'attack',
	'slow',
	'zoom',
	'seek',
	'maximum',
	'maxlabel',
	'dojo',
	'volcan',
	'names'
].map($);
const actorSet = resources.POSE_DATA;
const imageFrom = src => {
	const i = new Image();
	i.src = src;
	return i;
};
const originalFrames = actorSet.frames.map(imageFrom),
	hud = imageFrom(actorSet.hud),
	otherBG = imageFrom(resources.VOLCAN),
	shade = imageFrom(resources.SHADE);
const pressed = b => b.getAttribute('aria-pressed') === 'true',
	flip = b => b.setAttribute('aria-pressed', !pressed(b));
const scaleFor = max => Math.pow(max / 100, 0.65),
	base = 0.187;
let start = 0,
	last = 0,
	playing = true,
	speed = 1;
const home = [
	[105, 148],
	[110, 267],
	[378, 148],
	[318, 211],
	[371, 267]
];
const originalModels = actorSet.models,
	lifeBar = imageFrom(resources.LIFE);
const life = $('life'),
	lifePresets = document.querySelectorAll('#health [data-life]');
function sheetHealth(pv, max) {
	if (pv < 10) return 'critical';
	return pv * 2 <= max ? 'scratched' : 'healthy';
}
function presetLife(key) {
	if (key === 'full') return +maximum.value;
	if (key === 'half') return Math.floor(maximum.value / 2);
	return Number(key);
}
function updateLife() {
	$('lifeLabel').value = life.value + ' / ' + maximum.value;
	for (const btn of lifePresets) {
		const value = presetLife(btn.dataset.life);
		btn.setAttribute('aria-pressed', btn.dataset.life === '9' ? +life.value <= value : +life.value === value);
	}
}
life.oninput = () => {
	updateLife();
	refresh();
};
for (const btn of lifePresets) {
	btn.onclick = () => {
		life.value = presetLife(btn.dataset.life);
		life.oninput();
	};
}
function config() {
	const full = life.value === life.max;
	life.max = maximum.value;
	if (full) life.value = life.max;
	updateLife();
	maxlabel.value = maximum.value + ' PV';
}
function flash(u, hitX, hitY, amount) {
	if (u < 0 || u > 0.57) return;
	group(hitX, hitY, 0, 1, () => {
		for (let j = 0; j < 9; j++) {
			let a = j * 2.4,
				r = (11 + 44 * u) * (1 + (j % 4) * 0.25);
			group(cos(a) * r, sin(a) * r + 65 * u * u, a, 1 - u / 0.58, () =>
				path('M-6 0L0 -2L5 0L0 2Z', '#fff9b9', '#ec821e', 0.7)
			);
		}
		if (u < 0.18)
			group(0, 0, u * 2, 0.2 + 0.8 * sin((pi * (u + 0.02)) / 0.2), () => {
				let pts = Array.from({ length: 16 }, (_, i) => [
					cos((i * pi) / 8) * (i % 2 ? 6 : 22),
					sin((i * pi) / 8) * (i % 2 ? 6 : 22)
				]);
				path('M' + pts.join('L') + 'Z', '#fff282', '#d25d0d', 1);
				ellipse(0, 0, 6, 6, '#fff');
			});
	});
	g.save();
	g.globalAlpha = clamp((0.57 - u) * 7);
	g.lineWidth = 2;
	g.strokeStyle = '#922e17';
	g.font = 'bold 13px Arial';
	g.fillStyle = '#fff9e4';
	g.strokeText(String(amount), hitX + 6, hitY - 30 - 32 * u);
	g.fillText(String(amount), hitX + 6, hitY - 30 - 32 * u);
	g.restore();
}
function card() {
	g.fillStyle = '#9a4926';
	g.fillRect(0, 0, 34, 34);
	g.save();
	g.beginPath();
	g.rect(0, 0, 34, 34);
	g.clip();
	g.lineJoin = 'round';
	g.lineCap = 'round';
	g.scale(34 / 158, 34 / 158);
	g.translate(-114, traits[1] === 1 ? -9 : 12);
	detailedPicori(0, true);
	g.restore();
}
function panel(right, index, ratio, num, energy = 0.62) {
	const x = right ? 433 : 3;
	group(x, 3 + index * 40, 0, 1, () => {
		g.fillStyle = '#5f3114';
		g.fillRect(0, 0, 54, 38);
		g.fillStyle = '#ffe34c';
		g.fillRect(0.5, 0.5, 53, 37);
		g.fillStyle = '#874327';
		g.fillRect(1.3, 1.3, 51.4, 35.4);
		if (num === -1)
			group(1.5, 1.5, 0, 1, () => {
				if (right) {
					g.translate(34, 0);
					g.scale(-1, 1);
				}
				card();
			});
		else g.drawImage(hud, num * 108, 0, 108, 108, 1.5, 1.5, 34, 34);
		for (const [x, h, col, bg] of [
			[36, ratio, '#ffd526', '#a5641a'],
			[44, energy, '#00bdfc', '#05567a']
		]) {
			g.fillStyle = '#eeb226';
			g.fillRect(x, 1, 8, 35);
			g.fillStyle = bg;
			g.fillRect(x + 0.7, 1.2, 6.6, 34.6);
			g.fillStyle = col;
			g.fillRect(x + 1.6, 34.5 - 32 * h, 5, 32 * h);
			g.fillStyle = '#ffffff99';
			g.fillRect(x + 1.6, 34.5 - 32 * h, 1.2, 32 * h);
		}
	});
}

const buffer = document.createElement('canvas');
buffer.width = 480;
buffer.height = 384;
const inkCtx = buffer.getContext('2d');
function paintPicori(m, t) {
	const main = g;
	g = inkCtx;
	g.setTransform(1, 0, 0, 1, 0, 0);
	g.clearRect(0, 0, 480, 384);
	g.lineJoin = 'round';
	g.lineCap = 'round';
	g.translate(240, 191);
	g.rotate(m.angle);
	g.scale(base * actorSet.N, base * actorSet.N);
	const squash = m.squash ?? 0;
	g.scale(1 + 0.46 * squash, 1 - squash);
	picori(m.clock ?? t, m.wing, m.d, m.blink, m.attacking, m);
	g = main;
	const f = m.s / actorSet.N;
	g.drawImage(buffer, m.x - 240 * f, m.y - 191 * f, buffer.width * f, buffer.height * f);
}
const picoriWidth = 27;
function drawShade(x, y, w, s) {
	const sc = w * 0.025 * s;
	g.save();
	g.globalAlpha = 0.45;
	g.drawImage(shade, x - 23.55 * sc, y - 5.9 * sc, 47.1 * sc, 11.8 * sc);
	g.restore();
}
// Igual que el anuncio del motor, entra por el lado del atacante. El encuadre
// de la ficha completa es independiente del recorte del icono de los PV.
function drawAttackAnnouncement(ctx, key, t) {
	const notice = attackAnnouncement(key, t);
	if (!notice) return;
	const { label, elapsed, duration } = notice;
	// Announce y AnnounceText del motor. El retrato reserva 60 px y el fondo
	// deja 8 px de margen a cada lado del ancho del rótulo.
	const exit = Math.max(0, 1 - (duration - elapsed) / 0.2);
	const slide = (speed, delay = 0) => Math.pow(1 - speed * 0.8, Math.max(0, elapsed * 40 - delay)) + exit;
	ctx.save();
	ctx.beginPath();
	const left = (488 - 400) / 2;
	ctx.rect(left, 0, 400, 300);
	ctx.clip();
	// Rótulos de AnnounceText a triple resolución, incluido el halo negro.
	const [row, pixels] = key === 'envol' ? window.picoriFlightLabel.frame : resources.ANNOUNCE_FRAMES[label];
	const width = pixels / 3;
	const end = left + 60 + width + 16;
	ctx.drawImage(announceBar, end - announceBar.width - 160 * slide(0.5), 300 - announceBar.height);
	ctx.lineJoin = ctx.lineCap = 'round';
	ctx.save();
	const previous = g;
	try {
		g = ctx;
		// La cola de abanico sobresale más por abajo que el látigo del modelo base.
		const portraitScale = 0.7 / 3.36;
		const scale = portraitScale * 1.75;
		const portraitWidth = 570 * portraitScale;
		const centerY = 300 - (495 - 248) * portraitScale;
		ctx.translate(left + portraitWidth * (0.5 - slide(0.3)), traits[3] === 5 ? 243 : centerY);
		ctx.scale(scale, scale);
		ctx.translate(-166, -142);
		detailedPicori(0);
	} finally {
		g = previous;
		ctx.restore();
	}
	const x = left + 60 - (width + 68) * slide(0.4, 10);
	ctx.drawImage(
		key === 'envol' ? flightTitle : announceTitles,
		0,
		row * 96,
		pixels + 18,
		96,
		x - 3,
		268,
		width + 6,
		32
	);
	ctx.restore();
}

function scene(t, key, progress, energy, flight) {
	const pv = Number(maximum.value),
		m =
			key === 'inti'
				? PicoriInti.pose(t, pv, traits[2])
				: key === 'envol'
					? PicoriVuelo.pose(t, pv, traits[2], flight)
					: actionPose(key, t, pv, traits[2]),
		s = m.s;
	const loc = home.map(([x, y]) => [x, y]);
	loc[3][0] += m.enemyPush - 13 * m.enemyStep;
	g.setTransform(cv.width / 488, 0, 0, cv.width / 488, 0, 0);
	g.clearRect(0, 0, 488, 300);
	g.lineJoin = 'round';
	g.lineCap = 'round';
	g.imageSmoothingQuality = 'high';
	g.save();
	g.beginPath();
	g.rect(34, 0, 420, 300);
	g.clip();
	if (pressed(zoom)) {
		// El encuadre fijo incluye el ápice del vuelo y la caída a 250 PV.
		g.translate(244, 150);
		g.scale(1.35, 1.35);
		g.translate(-223, -149);
	}
	g.fillStyle = '#ffe5bc';
	g.fillRect(34, 0, 420, 300);
	g.drawImage(pressed(volcan) ? otherBG : land, 34, -10, 420, 320);
	for (const [i, model] of originalModels.entries())
		if (!pressed(zoom) || i === 3) drawShade(loc[i][0], loc[i][1], model.width, s);
	drawShade(m.x, m.shadowY, picoriWidth, s * m.shadow);
	trail(m, t);
	function fighter(i) {
		const model = originalModels[i],
			[x, y] = loc[i],
			hit = i === 3 && m.dealt > 0 && m.impact < 0.2;
		const frames = hit ? model.hit : model.stand;
		const [k, dx, dy] = frames[(Math.floor(t * 40 + 0.0001) + i * 7) % frames.length];
		const frame = originalFrames[k],
			q = s / actorSet.N;
		g.drawImage(frame, x + dx * q, y + dy * q, frame.width * q, frame.height * q);
	}
	if (!pressed(zoom)) {
		fighter(0);
		fighter(2);
	}
	fighter(3);
	paintPicori(m, t);
	if (!pressed(zoom)) {
		fighter(1);
		fighter(4);
	}
	effects(m, t);
	if (pressed(showNames)) {
		function label(text, x, y, chosen) {
			g.save();
			g.font = 'bold 9px "Trebuchet MS",Arial,sans-serif';
			g.textAlign = 'center';
			g.textBaseline = 'middle';
			const w = g.measureText(text).width + 11;
			g.fillStyle = chosen ? '#752711f0' : '#2b150ece';
			g.strokeStyle = chosen ? '#ffe67f' : '#ffdda966';
			g.lineWidth = 0.75;
			g.beginPath();
			g.roundRect(x - w / 2, y - 6.5, w, 13, 4);
			g.fill();
			g.stroke();
			g.fillStyle = chosen ? '#ffea86' : '#fff6d8';
			g.fillText(text, x, y + 0.3);
			g.restore();
		}
		for (const [i, [x, y]] of loc.entries())
			if (!pressed(zoom) || i === 3) label(originalModels[i].name, x, y + 8 * s + 6, false);
		label('Picori', Math.min(m.x, loc[3][0] - 47), m.shadowY + 8 * s + 6, true);
	}
	g.restore();
	if (key === 'inti') PicoriInti.draw(g, t, m, loc, pressed(zoom));
	drawAttackAnnouncement(g, key, t);
	for (const side of [false, true])
		group(side ? 488 : 0, 0, 0, 1, () => {
			if (side) g.scale(-1, 1);
			g.drawImage(column, 0, 0, 34, 300);
		});
	g.fillStyle = '#994923';
	g.fillRect(55, 3, 294, 11);
	g.fillStyle = '#ffc32a';
	g.fillRect(55, 4, 293, 9);
	g.fillStyle = '#fdec58';
	g.fillRect(55, 5, 292 * (1 - progress), 7);
	g.fillStyle = '#fffab8';
	g.fillRect(55, 6, 292 * (1 - progress), 3);
	[0, -1, 1].forEach((num, i) =>
		panel(false, i, num === -1 ? 1 - m.taken / pv : 1, num, num === -1 ? energy : undefined)
	);
	[2, 3, 4].forEach((num, i) => panel(true, i, num === 3 ? 1 - m.dealt / pv : 1, num));
}

function drawSheet(t = 0) {
	const pv = +life.value,
		max = +maximum.value,
		marks = sheetMarks[sheetHealth(pv, max)];
	const saved = g;
	g = sheetCanvas.getContext('2d');
	g.save();
	g.setTransform(sheetCanvas.width / 274, 0, 0, sheetCanvas.height / 322, 0, 0);
	g.imageSmoothingQuality = 'high';
	g.lineJoin = 'round';
	g.lineCap = 'round';
	const [paper, trees, frame, hp, xp] = sheets;
	g.fillStyle = '#ffdfa2';
	g.fillRect(0, 0, 274, 322);
	g.drawImage(paper, 350, 0, 210, 237, 0, 0, 274, 322);
	g.drawImage(trees, 43, 13, trees.width * 1.25, trees.height * 1.25);
	const bob = sin(t * tau),
		dx = 148;
	g.save();
	g.translate(dx, 232);
	g.scale(40 - 1.7 * bob, 6);
	const shadow = g.createRadialGradient(0, 0, 0.01, 0, 0, 1);
	shadow.addColorStop(0, '#3d1c1da6');
	shadow.addColorStop(0.71, '#49251274');
	shadow.addColorStop(1, '#4b2c1000');
	ellipse(0, 0, 1, 1, shadow);
	g.restore();
	group(dx, 164 - bob * 2, 0, 0.463, () => {
		g.translate(-166, -142);
		detailedPicori(t, false, marks);
	});
	g.drawImage(frame, 43, 262, 225, 50);
	// El aviso rojo de la barra sigue el umbral de DinozBars del juego.
	if (pv <= Math.round(max * 0.1)) g.drawImage(hp, 129.25, 270.75, 122.5, 13.75);
	else g.drawImage(lifeBar, 129.25, 270.75, Math.round((pv / max) * 98) * 1.25, 13.75);
	g.drawImage(xp, 129.25, 289.5, Math.round((195 / 567) * 98) * 1.25, 13.75);
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	function label(text, x, y, size, col, shadow, sx, sy) {
		g.font = 'bold ' + size + 'px "Trebuchet MS",Arial,sans-serif';
		g.fillStyle = shadow;
		g.fillText(text, x + sx, y + sy);
		g.fillStyle = col;
		g.fillText(text, x, y);
	}
	label('25', 68, 288, 28, '#faf1c5', '#581a10', -1, -2);
	label(pv + ' / ' + max, 190.5, 279, 15, '#fef4d4', '#8f5203', 1, 1);
	label('195 / 567', 190.5, 297.5, 15, '#fbd7ff', '#812b56', 1, 1);
	g.restore();
	g = saved;
}

function groupArena(t) {
	const old = traits,
		s = scaleFor(+maximum.value);
	g.setTransform(cv.width / 488, 0, 0, cv.width / 488, 0, 0);
	g.imageSmoothingQuality = 'high';
	g.lineJoin = 'round';
	g.lineCap = 'round';
	g.fillStyle = '#ffe5bc';
	g.fillRect(0, 0, 488, 300);
	g.drawImage(land, 34, -10, 420, 320);
	for (const side of [false, true])
		group(side ? 488 : 0, 0, 0, 1, () => {
			if (side) g.scale(-1, 1);
			g.drawImage(column, 0, 0, 34, 300);
		});
	g.fillStyle = '#994923';
	g.fillRect(55, 3, 294, 11);
	g.fillStyle = '#ffc32a';
	g.fillRect(55, 4, 293, 9);
	g.fillStyle = '#fdec58';
	g.fillRect(55, 5, 290, 7);
	g.fillStyle = '#fffab8';
	g.fillRect(55, 6, 290, 3);
	for (let i = 0; i < 6; i++) {
		traits = uniform(i + 1);
		const side = i >= 3,
			j = i % 3,
			loc = [119, 173, 109][j],
			x = side ? 488 - loc : loc,
			y = [116, 193, 269][j];
		const a = motion(t, +maximum.value);
		a.x = 0;
		a.y = y - 18 * s - 3 + 2.7 * s * sin((t * tau * 5) / 3);
		a.angle = 0.036 * sin((tau * t * 5) / 3);
		const q = (((t * 5) / 3) * 26) % 26,
			f = Math.floor(q);
		a.wing = fly[f] + (fly[(f + 1) % 26] - fly[f]) * (q - f);
		a.blink = (t + 0.3 * i) % 3 > 2.91;
		drawShade(x, y, picoriWidth, s);
		group(x, 0, 0, 1, () => {
			if (side) g.scale(-1, 1);
			paintPicori(a, t);
		});
		group(x, y + 14, 0, 1, () => {
			const text = i + 1 + ' · ' + traitNames[0][i];
			g.font = 'bold 9px "Trebuchet MS",Arial,sans-serif';
			g.textBaseline = 'middle';
			g.textAlign = 'center';
			const w = g.measureText(text).width + 12;
			g.beginPath();
			g.roundRect(-w / 2, -6.5, w, 13, 3);
			g.fillStyle = '#412211e6';
			g.fill();
			g.strokeStyle = '#ffda87';
			g.lineWidth = 0.7;
			g.stroke();
			g.fillStyle = '#ffedbf';
			g.fillText(text, 0, 0.25);
		});
		panel(side, j, 1, -1);
	}
	traits = old;
}

// Exportación de la lámina de los seis conjuntos de ejemplo.
function gallery() {
	const old = traits,
		mg = g,
		board = document.createElement('canvas'),
		W = 244,
		H = 464,
		pad = 12;
	board.width = 2 * (W * 3 + 4 * pad);
	board.height = 2 * (H * 2 + 3 * pad);
	g = board.getContext('2d');
	g.setTransform(2, 0, 0, 2, 0, 0);
	g.imageSmoothingQuality = 'high';
	g.lineCap = 'round';
	g.lineJoin = 'round';
	g.fillStyle = '#351c13';
	g.fillRect(0, 0, board.width, board.height);
	for (let i = 0; i < 6; i++) {
		traits = uniform(i + 1);
		drawSheet(0);
		group(pad + (W + pad) * (i % 3), pad + (H + pad) * Math.floor(i / 3), 0, 1, () => {
			g.beginPath();
			g.roundRect(0, 0, W, H, 6);
			g.clip();
			g.fillStyle = '#792d19';
			g.fillRect(0, 0, W, H);
			g.drawImage(sheetCanvas, 58, 68, 488, 576, 0, 35, W, 288);
			g.drawImage(land, 89, 154, 244, 141, 0, 323, 244, 141);
			const bar = g.createLinearGradient(0, 0, 0, 35);
			bar.addColorStop(0, '#af522d');
			bar.addColorStop(1, '#81321a');
			g.fillStyle = bar;
			g.fillRect(0, 0, W, 35);
			g.fillStyle = '#e8ae50';
			g.fillRect(0, 34, W, 1);
			g.fillRect(0, 322, W, 1);
			g.textAlign = 'center';
			g.textBaseline = 'middle';
			g.font = 'bold 17px Georgia';
			g.fillStyle = '#ffecb3';
			g.fillText(traitNames[0][i], W / 2, 18);
			for (const x of [17, W - 17]) {
				ellipse(x, 17, 3.7, 3.7, '#773819', '#ffbf5d', 0.7);
				ellipse(x, 16.65, 1.9, 1.9, '#ffce63');
			}
			const a = motion(0.35, 200);
			// Conserva el fotograma de referencia de la lámina dorada.
			a.wing = flapAt(0.96);
			a.x = 0;
			a.y = -18 * a.s - 3 + 2.7 * a.s * sin((0.35 * tau * 5) / 3);
			group(W / 2, 433, 0, 1.66, () => {
				drawShade(0, 0, picoriWidth, a.s);
				paintPicori(a, 0.35);
			});
			g.beginPath();
			g.roundRect(0.7, 0.7, W - 1.4, H - 1.4, 6);
			g.lineWidth = 1.45;
			g.strokeStyle = '#f5c267';
			g.stroke();
		});
	}
	g = mg;
	traits = old;
	return board.toDataURL();
}

// Controles del personalizador.
const traitLabels = ['Ojos', 'Cresta', 'Pico', 'Cola'];
const presets = [],
	options = [];
const allButton = $('all'),
	animation = $('animation');
// Un único Picori de prueba con una subida de Aire pendiente. Los seis modelos son apariencias del mismo Dino.
let trainee = { race: 'picori', tree: 'VANILLA', pending: 'AIR', air: 0, skills: [PlumajeLigero.skill.name] };
// Las casillas simulan lo que ya aprendió este Picori. Cambiarlas conserva Vuelo y Plumaje Ligero.
function initIntiTraining() {
	const choices = PicoriInti.requirements.map(({ id, name, source }) => {
		const label = document.createElement('label');
		const input = document.createElement('input');
		input.type = 'checkbox';
		input.value = id;
		input.checked = true;
		const title = document.createElement('b');
		title.textContent = name;
		label.append(input, title, '· ' + source);
		$('intiSkills').append(label);
		return { input, id, name };
	});
	function update() {
		const { skill, learn, knows } = PicoriInti;
		const skills = trainee.skills.filter(id => id !== skill.id && !skill.unlockedFrom.includes(id));
		for (const { input, id } of choices) if (input.checked) skills.push(id);
		trainee = learn({ ...trainee, skills });
		const ready = knows(trainee);
		const missing = choices.filter(c => !c.input.checked).map(c => c.name);
		$('invoke').disabled = !ready;
		$('intiState').toggleAttribute('data-locked', !ready);
		$('intiState').textContent = ready ? 'Inti aprendida' : 'Pendiente · ' + missing.join(', ');
	}
	$('intiSkills').onchange = () => {
		update();
		refresh();
	};
	update();
}
let flightResult = null;
$('learnFlight').onclick = () => {
	if (!PicoriVuelo.available(trainee)) return;
	trainee = PicoriVuelo.learn(trainee);
	// Tirada favorable y rival sin contraataque para poder reproducir la misma escena.
	flightResult = PicoriVuelo.activate({ ...trainee, hp: +maximum.value, energy: 100 }, 15, fighter => fighter);
	playAction('envol');
};
function mode(team) {
	allButton.setAttribute('aria-pressed', team);
	allButton.textContent = team ? 'Volver al combate' : 'Ver los seis';
	$('mode').textContent = team ? 'Los seis modelos' : 'Combate';
	for (const ctl of [dojo.parentNode, zoom, $('actions')]) ctl.hidden = team;
}
allButton.onclick = () => {
	mode(!pressed(allButton));
	start = 0;
	playing = true;
	refresh();
};
function showTraits() {
	mode(false);
	for (const [i, node] of options.entries()) node.value = traits[i];
	presets.forEach((btn, i) =>
		btn.setAttribute(
			'aria-pressed',
			traits.every(k => k === i + 1)
		)
	);
	refresh();
}
function drawPresets() {
	const original = g,
		selection = traits;
	presets.forEach((btn, i) => {
		traits = uniform(i + 1);
		const thumb = btn.querySelector('canvas');
		g = thumb.getContext('2d');
		g.clearRect(0, 0, thumb.width, thumb.height);
		g.lineJoin = 'round';
		g.lineCap = 'round';
		group(133, 91, 0, 0.56, () => {
			g.translate(-164, -125);
			detailedPicori(0);
		});
	});
	g = original;
	traits = selection;
}
const paletas = { picori: plumages, juego: gamePlumages };
const lastColors = { picori: plumages[0], juego: gamePlumages[2] };
function selectPlumage(palette) {
	const family = gamePlumages.includes(palette) ? 'juego' : 'picori';
	$('paleta').value = family;
	if (!paletas[family].includes(activePlumage) || !$('swatches').childElementCount) {
		showSwatches(paletas[family]);
	}
	lastColors[family] = palette;
	activePlumage = palette;
	$('plumageName').textContent = palette.name;
	$('plumageHex').textContent = palette.tones[5].toUpperCase();
	$('swatches').children[paletas[family].indexOf(palette)].checked = true;
	drawPresets();
}
function showSwatches(list) {
	$('swatches').replaceChildren();
	$('swatches').classList.toggle('classic', list === gamePlumages);
	for (const palette of list) {
		const { name, tones } = palette;
		const swatch = document.createElement('input');
		swatch.type = 'radio';
		swatch.name = 'plumage';
		swatch.value = name;
		swatch.setAttribute('aria-label', name);
		swatch.title = name + ' · ' + tones[5].toUpperCase();
		swatch.style.setProperty('--highlight', tones[6]);
		swatch.style.setProperty('--color', tones[5]);
		swatch.style.setProperty('--shade', tones[3]);
		swatch.onchange = () => {
			selectPlumage(palette);
			refresh();
		};
		$('swatches').append(swatch);
	}
}
function init() {
	initIntiTraining();
	for (const a of actions) animation.add(new Option(a.label, a.key));
	$('paleta').onchange = () => {
		selectPlumage(lastColors[$('paleta').value]);
		refresh();
	};
	for (let i = 1; i <= 6; i++) {
		const btn = document.createElement('button'),
			thumb = document.createElement('canvas');
		thumb.width = 264;
		thumb.height = 179;
		btn.append(thumb, document.createTextNode(i + ' · ' + traitNames[0][i - 1]));
		btn.onclick = () => {
			traits = uniform(i);
			showTraits();
		};
		$('presets').appendChild(btn);
		presets.push(btn);
	}
	selectPlumage(plumages[0]);
	traitNames.forEach((list, i) => {
		const lbl = document.createElement('label'),
			name = document.createElement('span'),
			sel = document.createElement('select');
		name.className = 'cap';
		name.textContent = traitLabels[i];
		sel.id = 'part' + i;
		list.forEach((text, j) => sel.add(new Option(j + 1 + ' · ' + text, j + 1)));
		sel.onchange = () => {
			traits[i] = +sel.value;
			showTraits();
		};
		lbl.append(name, sel);
		$('selector').appendChild(lbl);
		options.push(sel);
	});
	$('mix').onclick = () => {
		const list = paletas[$('paleta').value];
		selectPlumage(list[Math.floor(Math.random() * list.length)]);
		traits = traits.map(() => 1 + Math.floor(Math.random() * 6));
		showTraits();
	};
	$('reset').onclick = () => {
		life.value = maximum.value;
		updateLife();
		selectPlumage(plumages[0]);
		traits = uniform(1);
		showTraits();
	};
	$('save').onclick = () => {
		const a = document.createElement('a');
		a.href = sheetCanvas.toDataURL();
		const suffix = activePlumage === plumages[0] ? '' : '-' + activePlumage.name;
		a.download = 'Picori-' + traits.join('-') + suffix + '-' + life.value + 'PV.png';
		a.click();
	};
	start = 350;
	traits = uniform(1);
	config();
	if (location.hash === '#vuelo') animation.value = 'envol';
	showTraits();
}
function cycleTime() {
	if (pressed(allButton)) return 3;
	if (animation.value === 'inti') return PicoriInti.duration;
	if (animation.value === 'ligero') return PlumajeLigero.duration;
	if (animation.value === 'envol') return PicoriVuelo.duration;
	return (actions.find(a => a.key === animation.value)?.ms ?? sequenceLength) / 1000;
}
function refresh() {
	const length = Math.round(cycleTime() * 1000);
	seek.max = length - 1;
	start = Math.min(start, length - 1);
	seek.value = start;
	const compare = !pressed(allButton) && animation.value === 'ligero';
	const flight = !pressed(allButton) && animation.value === 'envol';
	const locked = !pressed(allButton) && animation.value === 'inti' && !PicoriInti.knows(trainee);
	const waiting = (flight && !flightResult) || locked;
	if (waiting) {
		playing = false;
		start = 0;
		seek.value = 0;
	}
	$('flight').hidden = !flight;
	play.disabled = seek.disabled = $('repeat').disabled = waiting;
	$('recovery').hidden = !compare;
	if (pressed(allButton)) groupArena(start / 1000);
	else if (locked) {
		$('current').textContent = 'Faltan requisitos';
		scene(0, 'stand', 0);
	} else if (flight) {
		const t = start / 1000;
		const airborne = flightResult?.flying && t >= PicoriVuelo.takeoff;
		const status = waiting ? 'Subida de Aire disponible' : 'Aire +1 · Energía ' + flightResult.energy + ' / 100';
		const learn = $('learnFlight');
		if ($('flightState').textContent !== status) {
			$('flightState').textContent = status;
			learn.disabled = !PicoriVuelo.available(trainee);
			learn.textContent = learn.disabled ? 'Vuelo aprendido' : 'Aprender Vuelo';
		}
		$('current').textContent = waiting ? 'Por aprender' : airborne ? 'En vuelo' : 'Asalto';
		scene(t, waiting ? 'stand' : 'envol', start / length, waiting ? 1 : flightResult.energy / 100, flightResult);
	} else if (compare) {
		const frame = PlumajeLigero.sample(start / 1000);
		for (const key of ['normal', 'boosted']) {
			if ($(key).value === frame[key]) continue;
			$(key).max = frame.max;
			$(key).value = frame[key];
			$(key + 'Value').textContent = frame[key] + ' / ' + frame.max;
		}
		$('current').textContent = frame.step ? 'Recarga ' + frame.step + ' de 4' : 'Después del asalto';
		scene(start / 1000, 'stand', start / length, frame.boosted / frame.max);
	} else {
		const { action, time } =
			animation.value === 'inti'
				? { action: { key: 'inti', label: 'Inti' }, time: start / 1000 }
				: clipAt(animation.value, start);
		$('current').textContent = action.label;
		scene(time, action.key, start / length);
	}
	drawSheet((start % 3000) / 1000);
	play.textContent = playing ? 'Pausar' : start >= length - 1 ? 'Repetir' : 'Reproducir';
}
function frame(ms) {
	if (playing && ms - last >= 24) {
		const length = Math.round(cycleTime() * 1000);
		start += Math.min(ms - last, 80) * speed;
		if (
			start >= length - 1 &&
			!pressed(allButton) &&
			['demo', 'dead', 'inti', 'ligero', 'envol'].includes(animation.value)
		) {
			start = length - 1;
			playing = false;
		} else start %= length;
		refresh();
		last = ms;
	}
	if (!playing) last = ms;
	requestAnimationFrame(frame);
}
function playAction(key) {
	mode(false);
	animation.value = key;
	start = 0;
	playing = true;
	last = performance.now();
	refresh();
}
animation.onchange = () => playAction(animation.value);
$('repeat').onclick = () => playAction(animation.value);
play.onclick = () => {
	if (!playing && start >= Number(seek.max)) start = 0;
	playing = !playing;
	refresh();
};
zoom.onclick = () => {
	flip(zoom);
	zoom.textContent = pressed(zoom) ? 'Alejar' : 'Acercar';
	refresh();
};
showNames.onclick = () => {
	flip(showNames);
	refresh();
};
dojo.onclick = volcan.onclick = e => {
	for (const b of [volcan, dojo]) b.setAttribute('aria-pressed', e.currentTarget === b);
	refresh();
};
attack.onclick = () => playAction('attack');
$('invoke').onclick = () => playAction('inti');
slow.onclick = () => {
	flip(slow);
	speed = pressed(slow) ? 0.35 : 1;
};
seek.oninput = () => {
	playing = false;
	start = +seek.value;
	refresh();
};
maximum.oninput = () => {
	config();
	refresh();
};
window.ready = Promise.all(
	[
		land,
		announceBar,
		announceTitles,
		flightTitle,
		column,
		hud,
		otherBG,
		shade,
		lifeBar,
		PicoriInti.art,
		...originalFrames,
		...sheets
	].map(i => i.decode())
).then(() => {
	init();
	requestAnimationFrame(frame);
});
