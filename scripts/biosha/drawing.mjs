// The drawings of Biosha, the boss of «Bioshas Atack». After changing them, run
// scripts/render-biosha.mjs. Each part keeps its own coordinates and the point it turns around.
//
// Drawn like the original monsters: three-quarter view facing left, thin outlines in a dark tone of
// each material, shadows in hard-edged planes, small highlights and wear. No thick black line, no gradients.
const STEEL = { hi: '#d3dce1', light: '#a3b0b9', base: '#7a8792', shade: '#566069', deep: '#373f48', line: '#20262d' };
const FAR = { hi: '#8792a0', light: '#66707c', base: '#4c5560', shade: '#383f49', deep: '#262b33', line: '#171b21' };
const COAT = { hi: '#a06a45', light: '#815035', base: '#653b27', shade: '#47271a', deep: '#2e1811', line: '#1d0e09' };
const FACE = { hi: '#ffc79f', light: '#fbab7f', base: '#ee9168', shade: '#c96c4e', deep: '#96452f', line: '#57211a' };
const BLOND = { hi: '#ffec7a', light: '#fdd23a', base: '#ebb41c', shade: '#b98312', deep: '#7d560e', line: '#4d330b' };
const SKIN = { hi: '#f3bd95', light: '#e3a077', base: '#cb8259', shade: '#a05c3d', deep: '#743c28', line: '#471f14' };
const HAIR = { hi: '#fbe07c', light: '#eec342', base: '#d39f25', shade: '#a27317', deep: '#6e4b10', line: '#45300b' };
const RUST = { light: '#a8593a', base: '#84412a', shade: '#5b2b1d' };
const RED = { core: '#fff0d0', hot: '#ff7a48', base: '#f0230f', deep: '#7d0a05' };

/** 'x,y x,y …' as a closed line. A point with * is smooth; the rest are corners. */
const d = (text, open = false) => {
	const p = text
		.trim()
		.split(/\s+/)
		.map(t => {
			const smooth = t.endsWith('*');
			const [x, y] = t.replace('*', '').split(',').map(Number);
			return { x, y, smooth };
		});
	const n = p.length;
	const at = i => (open ? p[Math.max(0, Math.min(n - 1, i))] : p[(i + n) % n]);
	const r = v => Math.round(v * 10) / 10;
	let out = `M${r(p[0].x)} ${r(p[0].y)}`;
	for (let i = 0; i < (open ? n - 1 : n); i++) {
		const a = at(i),
			b = at(i + 1);
		if (!a.smooth && !b.smooth) {
			out += `L${r(b.x)} ${r(b.y)}`;
			continue;
		}
		const before = at(i - 1),
			after = at(i + 2);
		const c1 = a.smooth
			? { x: a.x + (b.x - before.x) / 6, y: a.y + (b.y - before.y) / 6 }
			: { x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 };
		const c2 = b.smooth
			? { x: b.x - (after.x - a.x) / 6, y: b.y - (after.y - a.y) / 6 }
			: { x: b.x - (b.x - a.x) / 3, y: b.y - (b.y - a.y) / 3 };
		out += `C${r(c1.x)} ${r(c1.y)} ${r(c2.x)} ${r(c2.y)} ${r(b.x)} ${r(b.y)}`;
	}
	return out + (open ? '' : 'Z');
};
const fill = (points, color, extra = '') => `<path d="${d(points)}" fill="${color}" ${extra}/>`;
const edge = (points, color, line, w) =>
	`<path d="${d(points)}" fill="${color}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round"/>`;
const stroke = (points, color, w) =>
	`<path d="${d(points, true)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, color, line, w = 0) =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"${line ? ` stroke="${line}" stroke-width="${w}"` : ''}/>`;
const rivet = (x, y, m, r = 5) => dot(x, y, r, m.deep) + dot(x - r * 0.25, y - r * 0.3, r * 0.55, m.light);

// ── Head: traced from Biosha's own picture (same coordinates), steel on the left half of his face ──
const TEAR =
	'560,150 546,190 566,226 548,268 574,304 550,344 582,384 556,424 586,462 550,502 580,540 542,582 562,624 534,672 526,706';
const head = `
${edge('420,640 640,640 650,760 610,800 440,800 410,750', STEEL.deep, STEEL.line, 11)}${stroke('470,690 466,790', STEEL.base, 20)}${stroke('530,700 528,794', STEEL.light, 20)}${stroke('592,696 590,790', STEEL.base, 20)}
${edge('497,-6 520,-44* 600,-58* 700,-20* 772,70* 800,190* 796,300 760,344 748,300 712,330 640,280 560,220 500,130', BLOND.shade, BLOND.line, 11)}
${edge('688,424 742,410 780,440 784,520 750,566 694,556', STEEL.shade, STEEL.line, 10)}${edge('706,440 744,430 764,456 764,512 742,542 706,534', STEEL.base, STEEL.line, 7)}${dot(736, 486, 15, RED.base)}${dot(733, 483, 7, RED.core)}
${edge('322,436 302,406* 262,399* 228,422* 218,464* 232,502* 266,518* 302,512 318,494', FACE.base, FACE.line, 10)}${fill('300,414 262,408* 236,428* 228,462* 236,484 262,440 292,430', FACE.light)}${fill('240,498 268,511* 302,504 312,486 292,484 262,490', FACE.shade)}${stroke('260,424 284,438* 297,470', FACE.line, 8)}${stroke('281,440 268,450* 263,473', FACE.line, 7)}
${edge('500,124 470,180* 420,224* 347,256 338,330 330,448 312,496 290,516 288,562* 302,612* 334,648* 384,676* 446,692* 530,704 620,700* 664,672* 690,628* 698,540* 700,440 712,310 640,272* 570,226* 528,176*', FACE.base, FACE.line, 11)}
${fill('346,300 342,440 324,500 302,522 302,562* 316,606* 344,638* 372,650 344,590 336,530 356,470 362,380', FACE.light)}${fill('312,530 312,566* 326,604* 340,618 326,570 326,534', FACE.hi)}
${fill('500,132 474,190* 424,236* 350,268 346,306 420,276 480,232 520,190 552,196 562,160', FACE.shade)}${fill('346,268 344,330 372,290', FACE.deep)}
${fill('392,392 412,424 452,440 500,430 528,398 540,412 516,452 462,466 404,452', FACE.shade)}${fill('372,470 420,486 470,482 440,520 396,522', FACE.hi)}
${fill('302,600 344,622 420,640 500,640 556,612 562,628 534,672 526,704 446,692* 384,676* 334,648*', FACE.shade)}${fill('356,658 420,672 500,680 532,676 526,704 446,692* 384,676*', FACE.deep)}${fill('470,540 550,546 536,566 480,562', FACE.shade)}
${dot(461, 363, 62, '#fffdf2', FACE.line, 11)}${fill('404,340 420,318 461,306 502,318 518,342 500,330 461,320 422,330', '#cfc3b4')}${dot(440, 366, 9.5, '#120c0a')}
${stroke('428,262 470,250* 514,266', FACE.line, 11)}
${stroke('513,516 556,520', FACE.line, 10)}
${edge('560,150 600,246 660,284 712,308 700,440 698,540* 690,628* 664,672* 620,700* 526,706 534,672 562,624 542,582 580,540 550,502 586,462 556,424 582,384 550,344 574,304 548,268 566,226 546,190', STEEL.base, STEEL.line, 11)}
${edge('576,238 640,284 708,312 704,346 640,322 586,322 578,300', STEEL.light, STEEL.line, 7)}${fill('590,258 640,294 690,316 640,306 594,304', STEEL.hi)}${fill('600,322 640,324 700,348 696,362 640,338', STEEL.shade)}
${edge('590,462 628,474 672,466 700,446 698,506 664,524 612,520 588,504', STEEL.light, STEEL.line, 7)}${fill('600,474 632,484 676,476 694,464 680,484 632,498 602,492', STEEL.hi)}${fill('592,502 616,516 664,518 696,500 694,520 662,536 612,532 590,516', STEEL.shade)}
${edge('556,498 616,512 612,566 552,554', '#12161b', STEEL.line, 7)}${edge('560,504 575,507 574,548 560,546', '#efe6cf', STEEL.line, 3.4)}${edge('578,508 593,511 591,554 577,550', STEEL.hi, STEEL.line, 3.4)}${edge('596,512 610,514 607,558 594,556', STEEL.light, STEEL.line, 3.4)}
${stroke('632,522 624,606', STEEL.line, 24)}${stroke('632,522 624,606', STEEL.light, 12)}${stroke('658,520 654,600', STEEL.line, 24)}${stroke('658,520 654,600', STEEL.hi, 11)}${stroke('684,508 684,588', STEEL.line, 22)}${stroke('684,508 684,588', STEEL.base, 11)}
${edge('558,598 626,614 692,588 688,634* 664,672* 620,700* 526,706 534,672 562,626', STEEL.base, STEEL.line, 9)}${fill('572,612 626,626 680,606 674,632 624,652 560,646', STEEL.light)}${fill('584,620 626,632 660,622 624,642 580,638', STEEL.hi)}${fill('540,684 610,684 668,652 660,670* 620,692* 532,700', STEEL.shade)}${stroke('622,652 616,696', STEEL.line, 6)}${rivet(580, 668, STEEL, 9)}${rivet(656, 636, STEEL, 9)}${rivet(690, 366, STEEL, 9)}${rivet(604, 488, STEEL, 8)}
${dot(654, 390, 62, '#0f1317', STEEL.line, 10)}${dot(654, 390, 49, STEEL.shade)}${dot(654, 390, 42, '#1a0706')}${dot(652, 390, 33, RED.deep)}${dot(651, 390, 27, RED.base)}${dot(649, 388, 17, RED.hot)}${dot(646, 386, 8.5, RED.core)}${stroke('654,336 654,352', STEEL.hi, 7)}${stroke('654,428 654,444', STEEL.hi, 7)}${stroke('600,390 616,390', STEEL.hi, 7)}${stroke('692,390 708,390', STEEL.hi, 7)}
${stroke('600,316 706,342', STEEL.line, 13)}
${stroke(TEAR, '#5c120b', 22)}${stroke(TEAR, '#b3321f', 10)}${stroke('556,152 542,190 562,226 544,268 570,304 546,344 578,384 552,424', '#f0936c', 4)}
${edge('347,256 291,303 299,268 262,278 262,300 290,306 259,322 278,350 286,400 304,406 322,436 330,448 338,330', BLOND.shade, BLOND.line, 10)}${fill('300,320 334,280 328,400 318,424 304,396 296,350', BLOND.base)}
${edge('500,124 470,180* 420,224* 347,256 291,303 299,267 252,276 213,297 226,244 243,208 204,214 167,219 204,178 234,122 214,122 193,114 236,74* 296,38* 352,22 344,4 392,8 432,26 450,16 474,-26 500,-10 520,-44* 516,20* 498,70', BLOND.base, BLOND.line, 11)}
${fill('490,122 466,170* 418,212* 352,240 306,254 330,214 288,232 240,262 262,204 292,164 250,180 208,200 246,152 268,110 300,96 372,120* 440,120*', BLOND.light)}
${fill('474,80 420,84* 360,60 300,66 250,88 300,48* 360,34 420,46 470,30', BLOND.light)}${fill('452,60 400,64 352,48 312,54 360,42 420,54', BLOND.hi)}${fill('440,150 396,184* 340,206 296,218 344,180 380,150', BLOND.hi)}${fill('300,120 270,152 262,170 300,146 340,124', BLOND.hi)}
${fill('496,130 468,186* 420,230* 350,258 318,280 330,252 400,224* 458,176* 486,128', BLOND.shade)}${fill('500,-6 514,-36 510,20* 494,72 498,118 486,116 480,60', BLOND.shade)}
${stroke('270,170 258,196 244,208', BLOND.deep, 7)}${stroke('264,96 246,104 234,122', BLOND.deep, 7)}${stroke('352,22 400,20 430,40', BLOND.deep, 7)}${stroke('330,214 310,238 299,267', BLOND.deep, 7)}
${fill('530,-34 600,-44* 690,-8* 756,78* 740,90 690,50* 610,10* 530,14', BLOND.base)}${fill('510,60 580,70* 660,130* 720,220 760,330 744,290 700,240* 620,180* 540,150 506,120', BLOND.deep)}${stroke('536,60 620,86* 700,160', BLOND.deep, 7)}`;

// ── Torso: a torn jacket over a steel rib cage ──
const torso = `
${edge('126,30 158,14 206,16 232,40 222,84 140,88', STEEL.deep, STEEL.line, 5)}${stroke('150,28 146,76', STEEL.base, 9)}${stroke('174,22 172,80', STEEL.light, 9)}${stroke('200,24 200,78', STEEL.base, 9)}
${edge('104,66 62,84* 34,128* 40,186 62,238 82,300 104,338 122,304 142,346 164,306 194,344 218,304 248,336 268,296 300,316 312,250 340,190* 338,132* 304,88* 246,62 176,82', COAT.base, COAT.line, 5)}
${fill('100,74 66,90* 44,130* 48,172 78,140 96,112', COAT.light)}${fill('74,96 56,122* 58,142 80,116', COAT.hi)}
${fill('48,184 66,234 86,298 104,330 112,290 96,236 82,196', COAT.shade)}${fill('60,196 82,216 74,238', COAT.deep)}
${fill('214,100 246,70 300,94* 330,136* 330,176 288,150 250,140', COAT.light)}${fill('252,80 292,98* 312,122 282,116 254,100', COAT.hi)}
${fill('232,210 290,190 334,184 308,250 298,306 268,288 248,326 230,300', COAT.shade)}${fill('262,230 312,206 296,250 284,290 266,280', COAT.deep)}
${stroke('240,160 268,176 302,178', COAT.deep, 4)}${stroke('70,160 86,176 90,196', COAT.deep, 4)}${stroke('252,196 280,214', COAT.deep, 4)}
${edge('116,76 92,132 94,204 116,292 136,336 164,302 190,336 198,262 200,190 196,128 208,72 168,96', '#171b21', COAT.line, 5)}
${edge('104,132 142,126 146,142 102,150', STEEL.base, STEEL.line, 3.6)}${edge('156,126 194,130 196,148 158,142', STEEL.light, STEEL.line, 3.6)}${fill('108,136 138,131 139,135 107,141', STEEL.hi)}
${edge('100,162 126,158 122,176 100,180', STEEL.base, STEEL.line, 3.6)}${edge('178,158 198,162 198,180 182,176', STEEL.shade, STEEL.line, 3.6)}
${edge('102,212 142,220 146,236 108,228', STEEL.base, STEEL.line, 3.6)}${edge('160,220 196,212 196,230 162,238', STEEL.shade, STEEL.line, 3.6)}${edge('112,246 146,252 148,268 118,262', STEEL.shade, STEEL.line, 3.6)}${edge('162,254 194,246 194,262 164,270', STEEL.deep, STEEL.line, 3.6)}
${edge('126,160 150,148 176,160 184,186 170,210 148,216 126,206 116,184', STEEL.shade, STEEL.line, 4)}${dot(150, 183, 23, '#140606')}${dot(150, 183, 18, RED.deep)}${dot(150, 183, 14, RED.base)}${dot(148, 181, 8.6, RED.hot)}${dot(146, 180, 4.4, RED.core)}
${stroke('150,160 150,206', STEEL.deep, 4)}${stroke('127,183 173,183', STEEL.deep, 4)}
${edge('104,66 116,76 92,132 92,176 70,144 82,122 64,112 84,80', COAT.light, COAT.line, 5)}${fill('100,76 86,90 78,108 92,112', COAT.hi)}
${edge('246,62 208,72 196,128 200,184 232,146 218,126 246,114 256,84', COAT.base, COAT.line, 5)}${fill('240,72 214,82 208,116 228,100', COAT.light)}
${edge('104,66 98,38 116,20 134,42 146,66 128,90', COAT.shade, COAT.line, 5)}${edge('246,62 250,34 224,18 212,48 196,70 214,92', COAT.shade, COAT.line, 5)}${fill('108,40 116,30 126,46 122,60', COAT.base)}${fill('240,38 226,28 218,50 226,62', COAT.base)}`;

// ── Front of the body: armoured plates where the legs hang ──
const chassis = `
${edge('30,120 66,72 140,44 250,36 360,50 432,88 452,132 420,186 330,222 220,232 120,214 52,176', STEEL.shade, STEEL.line, 6)}
${fill('52,150 120,186 220,204 330,194 424,158 418,184 330,218 220,228 122,210 56,174', STEEL.deep)}
${edge('40,112 74,72 142,48 206,44 188,92 130,122 72,142', STEEL.base, STEEL.line, 5)}${fill('56,108 82,78 140,56 186,52 176,74 122,96 78,118', STEEL.light)}${fill('74,98 92,80 140,62 162,60 116,82', STEEL.hi)}
${edge('206,44 262,40 336,50 350,96 270,110 188,92', STEEL.light, STEEL.line, 5)}${fill('214,52 262,47 320,55 324,68 262,62 212,68', STEEL.hi)}${fill('196,88 270,100 344,90 348,94 270,107 192,92', STEEL.shade)}
${edge('336,50 404,70 446,118 430,146 392,122 350,96', STEEL.base, STEEL.line, 5)}${fill('346,60 398,78 428,112 396,98', STEEL.light)}
${edge('72,142 130,122 188,92 270,110 262,158 214,182 140,176 92,164', STEEL.base, STEEL.line, 5)}${fill('92,146 138,130 188,102 230,112 184,134 130,152', STEEL.light)}${fill('110,162 180,166 232,150 262,130 258,154 212,176 142,172', STEEL.shade)}
${edge('270,110 350,96 392,122 430,146 384,176 300,186 262,158', STEEL.shade, STEEL.line, 5)}${fill('284,118 350,106 384,126 330,140', STEEL.base)}
${edge('104,170 150,180 168,214 140,238 112,214', STEEL.deep, STEEL.line, 5)}${edge('112,178 146,184 156,208 138,222 120,206', RED.deep, STEEL.line, 3)}${fill('120,184 142,188 148,200 128,196', RED.base)}${fill('126,186 138,189 140,194 130,192', RED.hot)}
${edge('186,186 232,190 242,224 214,244 188,222', STEEL.deep, STEEL.line, 5)}${edge('194,192 226,196 232,216 214,230 198,214', RED.deep, STEEL.line, 3)}${fill('202,198 222,200 226,210 206,208', RED.base)}
${fill('300,60 330,64 322,80 306,74', RUST.base)}${fill('310,62 324,66 318,74', RUST.light)}${fill('80,120 102,110 96,130 84,132', RUST.base)}${fill('396,104 416,120 404,126', RUST.shade)}
${stroke('150,70 176,62', STEEL.shade, 3)}${stroke('240,74 296,80', STEEL.shade, 3)}${stroke('256,82 280,86', STEEL.shade, 3)}
${rivet(66, 126, STEEL, 6)}${rivet(172, 104, STEEL, 6)}${rivet(216, 84, STEEL, 6)}${rivet(330, 84, STEEL, 6)}${rivet(422, 130, STEEL, 6)}${rivet(248, 146, STEEL, 6)}${rivet(282, 166, STEEL, 6)}`;

// ── Abdomen: overlapping plates with spikes, hot vents in the gaps ──
const spike = (x, y, tx, ty, w, m = RUST) => {
	const len = Math.hypot(tx - x, ty - y),
		nx = (-(ty - y) / len) * w,
		ny = ((tx - x) / len) * w;
	const mx = x + (tx - x) * 0.55 + nx * 0.9,
		my = y + (ty - y) * 0.55 + ny * 0.9;
	return (
		edge(
			`${x - nx},${y - ny} ${x + (tx - x) * 0.5 - nx * 0.35},${y + (ty - y) * 0.5 - ny * 0.35}* ${tx},${ty} ${mx - nx * 0.25},${my - ny * 0.25}* ${x + nx},${y + ny}`,
			STEEL.base,
			STEEL.line,
			5
		) +
		fill(
			`${x - nx * 0.7},${y - ny * 0.7} ${x + (tx - x) * 0.5 - nx * 0.2},${y + (ty - y) * 0.5 - ny * 0.2} ${tx},${ty} ${x},${y}`,
			STEEL.hi
		) +
		fill(`${x + nx * 0.2},${y + ny * 0.2} ${tx},${ty} ${x + nx * 0.8},${y + ny * 0.8}`, STEEL.shade) +
		fill(
			`${x - nx * 0.8},${y - ny * 0.8} ${x + (tx - x) * 0.2 - nx * 0.6},${y + (ty - y) * 0.2 - ny * 0.6} ${x + (tx - x) * 0.14 + nx * 0.4},${y + (ty - y) * 0.14 + ny * 0.4} ${x + nx * 0.8},${y + ny * 0.8}`,
			m.base
		)
	);
};
const abdomen = `
${spike(150, 92, 92, 10, 17)}${spike(226, 72, 200, -26, 19)}${spike(306, 86, 334, -18, 19)}${spike(372, 134, 440, 54, 18)}${spike(424, 208, 500, 196, 15)}
${stroke('96,150 20,96* -60,120 -96,176', STEEL.line, 30)}${stroke('96,150 20,96* -60,120 -96,176', STEEL.shade, 19)}${stroke('88,140 20,90* -52,112', STEEL.light, 6)}${stroke('90,210 10,160* -60,196', STEEL.line, 26)}${stroke('90,210 10,160* -60,196', RUST.shade, 16)}${stroke('82,200 10,155* -50,186', RUST.light, 5)}
${edge('62,214 70,150* 120,96* 200,68* 296,74* 376,122* 436,196 462,240 412,286* 354,320* 280,344* 180,338* 96,292*', STEEL.deep, STEEL.line, 6)}
${edge('70,216 80,152* 128,102* 168,84 150,150 146,222 164,300 176,332 104,288*', STEEL.base, STEEL.line, 5)}${fill('86,196 94,154* 134,112* 150,104 136,156 132,210', STEEL.light)}${fill('98,170 106,146* 134,122 124,158', STEEL.hi)}${fill('84,234 140,250 158,308 164,322 108,282*', STEEL.shade)}
${edge('182,80 226,68* 262,68 248,146 244,230 256,310 262,346 190,336 176,296 162,222 166,150', STEEL.base, STEEL.line, 5)}${fill('190,90 226,78* 248,78 234,144 230,200 178,196 180,148', STEEL.light)}${fill('200,98 236,88 224,136 190,142', STEEL.hi)}${fill('176,246 238,256 248,318 250,336 196,326 186,292', STEEL.shade)}
${edge('276,70 336,90* 356,106 344,170 344,244 346,300 334,334 276,346 268,306 258,230 262,146', STEEL.base, STEEL.line, 5)}${fill('284,84 330,100* 340,112 330,166 328,200 272,196 274,146', STEEL.light)}${fill('290,94 326,108 318,150 284,146', STEEL.hi)}${fill('272,250 332,250 334,298 324,328 286,336 280,300', STEEL.shade)}
${edge('368,118 414,176* 452,238 402,286* 354,322 360,298 358,242 358,172', STEEL.shade, STEEL.line, 5)}${fill('374,136 396,178* 402,222 372,216 370,172', STEEL.base)}
${fill('168,86 180,82 164,150 160,222 174,298 186,334 178,332 162,300 148,222 152,150', RED.deep)}${fill('168,110 158,154 154,220 162,270 157,220 162,154', RED.base)}${fill('262,70 274,70 260,146 256,230 266,308 272,344 264,345 256,310 246,230 250,146', RED.deep)}${fill('262,100 254,150 250,226 256,280 253,226 258,150', RED.base)}${fill('356,108 366,114 356,172 356,242 358,298 352,328 346,330 348,298 346,244 346,172', RED.deep)}${fill('356,134 351,174 350,238 353,272 353,238 355,174', RED.base)}
${fill('204,150 226,146 222,176 210,170', RUST.base)}${fill('300,190 324,196 316,222 302,212', RUST.base)}${fill('304,194 316,198 312,208', RUST.light)}${fill('108,220 128,214 126,240 112,238', RUST.base)}
${stroke('190,206 226,212', STEEL.deep, 3.4)}${stroke('282,166 318,172', STEEL.deep, 3.4)}${stroke('106,196 126,192', STEEL.deep, 3.4)}
${rivet(116, 262, STEEL, 6)}${rivet(196, 314, STEEL, 6)}${rivet(238, 100, STEEL, 6)}${rivet(328, 122, STEEL, 6)}${rivet(326, 312, STEEL, 6)}${rivet(138, 132, STEEL, 6)}`;

// ── Legs ──
const long = (text, ox, sx, oy, sy) =>
	text.replace(
		/(-?[\d.]+)([ ,])(-?[\d.]+)/g,
		(_a, x, sep, y) => `${+(ox + (x - ox) * sx).toFixed(1)}${sep}${+(oy + (y - oy) * sy).toFixed(1)}`
	);
const LONG = 1.32;
const onlyPaths = (text, ox, sx, oy, sy) =>
	text.replace(/ d="([^"]+)"/g, (_a, path) => ` d="${long(path, ox, sx, oy, sy)}"`);
const KNEE = (218 - 31) * (LONG - 1);
const thighPlates = m => `
${edge('14,54 34,22 92,8 170,10 214,30 226,58 196,84 128,92 62,94 26,82', m.base, m.line, 5)}
${fill('34,38 48,26 96,15 168,17 204,34 168,38 96,36 46,52', m.light)}${fill('52,32 98,20 150,21 96,28', m.hi)}${fill('26,70 72,72 140,70 218,58 194,80 128,88 62,90 30,80', m.shade)}
${edge('70,10 92,-16 112,8', m.shade, m.line, 4)}${edge('128,7 154,-20 170,10', m.shade, m.line, 4)}${fill('80,8 91,-8 96,8', m.light)}${fill('140,7 153,-11 158,8', m.light)}
${stroke('88,16 82,90', m.line, 3.6)}${stroke('150,14 152,86', m.line, 3.6)}
${stroke('44,104 170,98', m.line, 13)}${stroke('46,103 120,100', m.light, 6)}${stroke('120,100 166,98', m.base, 8)}`;
const thighJoints =
	m => `${edge('8,50 30,34 52,46 54,74 34,90 10,78', m.deep, m.line, 5)}${dot(31, 62, 9, m.base, m.line, 3)}<g transform="translate(${KNEE} 4)">
${edge('186,20 222,8 250,30 252,66 226,90 194,82 180,52', m.shade, m.line, 5)}${edge('200,32 222,22 240,36 240,60 224,74 202,68 192,50', m.base, m.line, 3.6)}${fill('204,36 221,28 232,38 212,48', m.light)}${dot(218, 50, 7, m.deep)}</g>`;
const thigh = m => onlyPaths(thighPlates(m), 31, LONG, 62, 0.84) + thighJoints(m);
const shinPlates = m => `
${edge('6,22 34,2 74,8 90,34 82,92 84,150 66,216 50,276 38,322 30,276 22,212 8,150 12,88', m.base, m.line, 5)}
${fill('14,28 34,10 46,12 36,60 34,120 38,200 38,290 28,212 15,150 20,88', m.light)}${fill('20,36 34,20 28,70 26,124 20,140 25,86', m.hi)}${fill('62,18 80,34 73,90 75,148 58,214 44,272 52,206 58,148 56,90', m.shade)}
${edge('80,60 108,78 81,96', m.shade, m.line, 4)}${edge('82,112 112,134 82,150', m.shade, m.line, 4)}${edge('74,168 98,190 68,204', m.shade, m.line, 4)}
${stroke('10,100 80,104', m.line, 3.6)}${stroke('10,158 80,160', m.line, 3.6)}
${edge('20,206 68,208 52,268 38,324 28,268', m.deep, m.line, 4)}${fill('26,212 38,212 36,300 30,262', m.hi)}${stroke('46,216 42,268', m.shade, 5)}
${fill('40,64 58,70 54,86 42,84', RUST.shade)}`;
const shin = m => onlyPaths(shinPlates(m), 44, 0.84, 24, LONG);

// ── Near arm: spiked shoulder, piston, crusher claw ──
const arm = `
${edge('58,92 104,84 122,112 116,186 96,212 66,208 50,176', STEEL.shade, STEEL.line, 5)}${fill('64,100 84,96 78,150 74,196 58,172', STEEL.base)}${stroke('104,104 98,190', STEEL.line, 14)}${stroke('104,106 101,146', STEEL.hi, 7)}${stroke('101,146 98,188', STEEL.base, 9)}
${spike(56, 36, 18, -30, 14)}${spike(92, 22, 84, -52, 15)}${spike(128, 34, 160, -28, 14)}
${edge('26,86 32,46* 66,20* 112,18* 150,46* 162,92 138,122 98,108 58,112', STEEL.base, STEEL.line, 5)}${fill('38,74 44,50* 70,30* 104,28 96,56 62,72', STEEL.light)}${fill('50,60 58,48* 80,38 74,52', STEEL.hi)}${fill('108,102 124,70 146,54 154,90 136,114', STEEL.shade)}${stroke('34,82 74,82 112,74 152,64', STEEL.line, 3.6)}${rivet(54, 94, STEEL, 6)}${rivet(134, 96, STEEL, 6)}${fill('86,84 108,80 104,96 90,98', RUST.base)}`;
const claw = `
${edge('34,18 76,8 104,34 108,92 92,136 48,140 26,100', STEEL.base, STEEL.line, 5)}${fill('40,28 66,20 60,70 56,120 38,94', STEEL.light)}${fill('46,34 60,30 54,66 46,74', STEEL.hi)}${fill('86,34 100,42 102,90 86,130 74,130 84,84', STEEL.shade)}${stroke('32,72 106,70', STEEL.line, 3.6)}${stroke('34,96 104,94', STEEL.line, 3.6)}${edge('56,76 82,75 80,90 58,91', RED.deep, STEEL.line, 3)}${fill('60,79 78,78 77,84 61,85', RED.base)}
${edge('24,124 66,116 72,150 48,176 40,214 54,256 30,268 4,226 0,172', STEEL.base, STEEL.line, 5)}${fill('26,134 44,128 28,166 20,212 32,252 10,220 8,174', STEEL.light)}${fill('20,150 30,140 18,176 14,196', STEEL.hi)}${edge('48,176 60,186 44,196', STEEL.hi, STEEL.line, 3)}${edge('41,204 56,212 43,226', STEEL.hi, STEEL.line, 3)}
${edge('66,116 112,120 126,160 122,210 98,252 76,262 90,214 86,176 70,150', STEEL.shade, STEEL.line, 5)}${fill('78,124 106,128 118,162 104,160 90,146', STEEL.base)}${edge('88,186 74,194 90,206', STEEL.light, STEEL.line, 3)}${edge('88,220 74,226 84,238', STEEL.light, STEEL.line, 3)}
${dot(68, 138, 18, STEEL.deep, STEEL.line, 5)}${dot(68, 138, 8, STEEL.light)}`;

// ── Far arm: torn sleeve and a clenched human hand ──
const sleeve = `
${edge('96,10* 132,26 140,66 118,112 84,152 60,176 48,150 34,164 26,132 14,138 24,96* 52,40*', COAT.shade, COAT.line, 5)}${fill('88,22* 56,50* 36,96 44,122 70,82 104,48', COAT.base)}${fill('74,42 54,66 60,78 84,54', COAT.light)}${stroke('100,60 78,96 72,126', COAT.deep, 4)}
${edge('30,136 66,158 60,196 20,184', SKIN.shade, SKIN.line, 5)}${fill('34,144 48,152 42,186 26,180', SKIN.base)}
${edge('14,180 40,176 66,190 72,218 58,244 26,250 4,232 2,202', SKIN.base, SKIN.line, 5)}${fill('14,188 38,184 52,192 34,202 12,206', SKIN.light)}${stroke('10,210 44,208', SKIN.deep, 3.6)}${stroke('10,224 44,222', SKIN.deep, 3.6)}${stroke('16,237 44,236', SKIN.deep, 3.6)}${fill('50,196 66,204 66,224 54,238 48,216', SKIN.shade)}`;

const halo = `<radialGradient id="h"><stop offset="0" stop-color="#ff5a34" stop-opacity=".9"/><stop offset=".4" stop-color="#ff1e10" stop-opacity=".38"/><stop offset="1" stop-color="#ff1e10" stop-opacity="0"/></radialGradient><circle cx="60" cy="60" r="60" fill="url(#h)"/>`;

const shadow = `<ellipse cx="110" cy="17" rx="108" ry="15" fill="#000" opacity=".3"/>`;

const part = (w, h, px, py, scale, body, pad = 0) => ({
	svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${+((w + 2 * pad) * scale).toFixed(2)}" height="${+((h + 2 * pad) * scale).toFixed(2)}" viewBox="${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}">${body.replace(/\n\s*/g, '')}</svg>`,
	offset: { x: +((px + pad) * scale).toFixed(2), y: +((py + pad) * scale).toFixed(2) }
});

export const PARTS = {
	head: part(800, 800, 505, 716, 0.105, head, 70),
	torso: part(350, 350, 180, 316, 0.235, torso, 6),
	chassis: part(460, 250, 236, 128, 0.25, chassis, 8),
	abdomen: part(500, 356, 92, 236, 0.235, abdomen, 110),
	thigh: part(320, 112, 31, 62, 0.25, thigh(STEEL), 26),
	thighFar: part(320, 112, 31, 62, 0.25, thigh(FAR), 26),
	shin: part(116, 426, 44, 24, 0.25, shin(STEEL), 6),
	shinFar: part(116, 426, 44, 24, 0.25, shin(FAR), 6),
	arm: part(170, 216, 92, 66, 0.25, arm, 60),
	claw: part(130, 270, 68, 14, 0.29, claw, 6),
	sleeve: part(144, 254, 104, 34, 0.235, sleeve, 6),
	glow: part(120, 120, 60, 60, 0.26, halo),
	shadow: part(220, 34, 110, 17, 1, shadow)
};

// ── The final phase: his skin comes off, the steel turns black and red-hot, and he unfolds what he was hiding ──
const BURNT = { hi: '#c4b4b0', light: '#86797b', base: '#544b51', shade: '#3a333b', deep: '#241f27', line: '#110d12' };
const BURNT_FAR = {
	hi: '#675d63',
	light: '#4d454c',
	base: '#393239',
	shade: '#29232b',
	deep: '#1a161c',
	line: '#0c090d'
};
const CHARRED = {
	hi: '#6d5450',
	light: '#503b39',
	base: '#392928',
	shade: '#271b1b',
	deep: '#170f10',
	line: '#0b0607'
};
const HOT = { light: '#ff8a4c', base: '#dd3318', shade: '#8a1008' };

const repaint = (svg, ...changes) =>
	changes.reduce(
		(text, [from, to]) => Object.keys(from).reduce((painted, tone) => painted.replaceAll(from[tone], to[tone]), text),
		svg
	);
const burn = svg => repaint(svg, [STEEL, BURNT], [FAR, BURNT_FAR], [COAT, CHARRED], [RUST, HOT]);

/** Skin torn off, with the steel under it: a raw edge outside and a bright one inside. */
const wound = (points, inside) =>
	edge(points, BURNT.base, '#5c120b', 20) + edge(points, BURNT.base, '#c23a22', 7) + inside;
const rageHead = `${burn(head)}
${wound('318,528 352,498 396,520 390,556 420,588 396,634 352,622 330,596 340,566', fill('334,530 354,512 380,526 374,556 350,560', BURNT.light) + fill('362,580 396,592 386,618 358,610', BURNT.shade) + rivet(352, 534, BURNT, 8) + rivet(380, 604, BURNT, 8))}
${dot(461, 363, 62, '#1c0706', FACE.line, 11)}${dot(461, 363, 47, RED.deep)}${dot(459, 364, 33, RED.base)}${dot(457, 364, 19, RED.hot)}${dot(455, 363, 9, RED.core)}
${edge('384,300 470,292 540,352 528,384 470,340* 398,324', FACE.shade, FACE.line, 9)}${stroke('392,268 466,280 540,338', FACE.line, 17)}
${edge('428,526 500,508 556,512 552,566 496,572 436,560', '#12090a', FACE.line, 9)}${edge('444,530 466,524 468,560 448,557', '#efe6cf', FACE.line, 4)}${edge('472,523 496,517 498,564 474,562', '#efe6cf', FACE.line, 4)}${edge('502,517 526,516 526,563 504,565', '#d8cbb0', FACE.line, 4)}`;

const crack = points => stroke(points, RED.base, 6) + stroke(points, RED.hot, 2.4);
const rageTorso = `${burn(torso)}
${dot(150, 183, 34, BURNT.deep, BURNT.line, 5)}${dot(150, 183, 27, RED.deep)}${dot(150, 183, 21, RED.base)}${dot(148, 181, 13, RED.hot)}${dot(146, 179, 6.5, RED.core)}
${crack('150,152 146,120 156,96')}${crack('180,190 214,204 236,238')}${crack('122,192 96,214 84,250')}`;

// ── A second crusher claw, where he had a human hand ──
const farArm = `
${edge('84,14 128,20 136,56 104,132 62,128 60,84', BURNT_FAR.shade, BURNT_FAR.line, 5)}${fill('90,24 116,28 100,76 76,112 72,82', BURNT_FAR.base)}${fill('94,30 108,32 94,68 82,80', BURNT_FAR.light)}${rivet(106, 44, BURNT_FAR, 7)}
<g transform="translate(20 98) rotate(8)">${repaint(claw, [STEEL, BURNT_FAR])}</g>`;

// ── The blades of his back: an arm and a scythe that comes over his head ──
const blade = m => `
${edge('246,432 238,280 246,112 290,108 294,284 290,434', m.shade, m.line, 6)}${fill('256,420 249,280 256,122 270,120 268,280 272,424', m.base)}${stroke('280,128 281,410', m.line, 11)}${stroke('280,130 281,250', m.light, 5)}
${edge('296,150 334,168 295,190', m.shade, m.line, 5)}${edge('296,216 334,236 295,256', m.shade, m.line, 5)}${edge('296,284 330,302 294,320', m.shade, m.line, 5)}${stroke('242,206 290,204', m.line, 4)}${stroke('241,300 292,300', m.line, 4)}
${edge('300,120 296,74* 256,38* 190,18* 110,30* 48,82* 6,176 58,128* 120,102* 186,104* 238,132 270,142', m.base, m.line, 6)}
${fill('288,84* 250,50* 190,30* 114,42* 60,86* 24,146 70,98* 130,66* 196,62* 250,86', m.hi)}${fill('6,176 58,128* 120,102* 186,104* 238,132 252,116 190,86* 124,86* 62,116*', m.shade)}
${stroke('12,170 60,126* 121,100* 186,102* 236,129', HOT.base, 7)}${stroke('30,152 64,124* 121,100* 180,100*', HOT.light, 2.8)}
${dot(268, 116, 30, m.shade, m.line, 6)}${dot(268, 116, 17, m.base, m.line, 4)}${dot(268, 116, 7, RED.hot)}`;

export const RAGE_PARTS = {
	head: part(800, 800, 505, 716, 0.105, rageHead, 70),
	torso: part(350, 350, 180, 316, 0.235, rageTorso, 6),
	chassis: part(460, 250, 236, 128, 0.25, burn(chassis), 8),
	abdomen: part(500, 356, 92, 236, 0.235, burn(abdomen), 110),
	thigh: part(320, 112, 31, 62, 0.25, thigh(BURNT), 26),
	thighFar: part(320, 112, 31, 62, 0.25, thigh(BURNT_FAR), 26),
	shin: part(116, 426, 44, 24, 0.25, burn(shin(STEEL)), 6),
	shinFar: part(116, 426, 44, 24, 0.25, burn(shin(FAR)), 6),
	arm: part(170, 216, 92, 66, 0.25, burn(arm), 60),
	claw: part(130, 270, 68, 14, 0.29, burn(claw), 6),
	sleeve: part(200, 390, 104, 34, 0.235, farArm, 40),
	blade: part(340, 440, 268, 420, 0.43, blade(BURNT), 8),
	bladeFar: part(340, 440, 268, 420, 0.39, blade(BURNT_FAR), 8)
};
