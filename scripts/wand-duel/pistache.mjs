// Pistache, as whoever is turned into him by the green rays of the Korgons looks: small, chubby, on two legs, with
// a tiny tail and no visible knees. His head, his neck and his shoulders are the ones of his portrait; the rest of
// the body goes on from the lines of those shoulders, in the coordinates of the portrait and with its colours.
// After changing him, run scripts/render-wand-duel.mjs.
import { HEAD } from './pistache-head.mjs';
import { crease, fill, inked, melted, piece, shade } from './tools.mjs';

// Measured on the portrait.
const SKIN = {
	line: '#660f0f',
	shade: '#933032',
	base: '#bf4848',
	warm: '#cb5150',
	light: '#e06767',
	hi: '#ec8a8a',
	spark: '#ffd9d9'
};
/** The arm and the leg on the other side, a little darker. */
const FAR = { ...SKIN, base: '#b84545', light: '#d56161', shade: '#8a2d2f' };
const CLAW = { line: '#7e6a39', base: '#e9d39c', light: '#f6e7bd' };
const LINE = 2.5;

const claw = (x, y, scale = 1, turn = 0) =>
	`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">` +
	inked(
		'3.6,-3 -.5,-3.1* -4.6,-.9* -5.6,1 -2.4,2.5* 3.4,2.6',
		CLAW.base,
		CLAW.line,
		1.3,
		fill('-4.6,-.6 -.5,-2.6* 3.6,-2.6 3.6,-1 -1,-1*', CLAW.light)
	) +
	'</g>';

// ── The tiny tail ──
const tail = inked(
	'84,143:0 98,148.4* 109,149.6* 117.4,147.4* 125,141.4 124.6,149.4* 118.6,156.4* 108.6,160.4* 97,161.4* 84,161:0',
	SKIN.base,
	SKIN.line,
	LINE,
	shade('82,156 101,156.6* 115,153.6* 125,145 134,148 122,166 82,166', SKIN.base, SKIN.shade, [107, 152, 110, 162]) +
		fill('94,150.8 106,151.6* 116.4,149.8* 123.4,144.6 120,150.4* 110,153.8* 96,153.6', SKIN.light)
);

// ── Trunk: a plush body, not much wider than the neck, that goes on into the legs. Only the fold between them and
// the two of the hips are drawn ──
const BODY =
	'42,74:.9 33.4,81*:.9 26.6,85.8*:.9 21.6,91*:.4 19.6,98.5*:0 19.8,107*:.3 18,117* 16.4,128* 16.8,139.4* 21,149.4*:.8 27.4,155.8*:.1 36,160*:0 49,163*:0 54,163.7*:.7 57.4,163.8*:.8 61,163.7*:.7 66,163*:0 79,160*:0 88.4,155.8*:.1 95,149.4*:.8 99,139.4* 99.2,128* 97.8,117* 96.6,107*:.3 97.6,99*:0 95.6,92.4*:.4 91,88.2*:.9 86,85.1*:.95 83.4,83.6:0 80,74:0 58,68:0';
const belly = inked(
	BODY,
	SKIN.base,
	SKIN.line,
	LINE,
	shade(
		'106,84 93,104* 92.6,120* 90.4,134* 88,146* 87,158 87,170 108,170 114,100',
		SKIN.base,
		SKIN.shade,
		[82, 126, 99, 134]
	) +
		shade(
			'42,101 31.6,108* 24.8,118* 22.4,130* 25.6,140.4* 35.4,146.6* 49,146.6* 61,140* 67,127* 63.6,112* 54.6,102.6*',
			SKIN.warm,
			SKIN.base,
			[29, 114, 66, 134]
		) +
		fill('39,105 31,112* 26,121* 25,131.4* 28.6,126.4* 33,116.4* 40.6,109* 49,105.4*', SKIN.light) +
		fill('36.2,109.8 31,116* 28.2,123.2* 31,120* 35.4,113.4*', SKIN.hi) +
		crease('46.2,140 48.2,142.2* 51,141.8', SKIN.line, 1.4)
);
/** The same body from behind, for when he lies on his belly: then the light comes to this side. */
const back = inked(
	BODY,
	SKIN.base,
	SKIN.line,
	LINE,
	shade('14,84 34,100* 36,122* 34,142* 28,170 8,170 8,100', SKIN.shade, SKIN.base, [18, 126, 38, 128]) +
		fill('88,104 92.4,114* 94,126* 93,138* 88,146.6* 89.6,134* 88.4,119*', SKIN.light) +
		fill('90.6,117 92,126* 91.4,134* 90.4,126*', SKIN.hi)
);
/** The pieces of the portrait that reach below `y`. */
const below = (svg, y) =>
	svg.replace(/<path d="([^"]+)"[^>]*\/>/g, (all, d) =>
		Math.max(...[...d.matchAll(/-?[\d.]+[ -](-?[\d.]+)/g)].map(m => Math.abs(+m[1]))) < y ? '' : all
	);
// The folds of the neck of the portrait, without its shoulders: they are wider than the ones of this body.
const neck = melted(
	`<clipPath id="throat"><path d="M30 58H96V77L85 83.4L82 87V104H40L37 78Z"/></clipPath><g clip-path="url(#throat)">${below(HEAD.skull, 58)}</g>`,
	[0, 101, 0, 88]
);

// ── Legs: short and stuffed, without knee. The foot is another piece, so that it stays flat while the leg turns ──
const leg = m =>
	melted(
		inked(
			'-9,-13*:0 -15.4,-6*:.1 -17.8,3*:.9 -17.4,12* -16.6,20*:.95 -15.4,26*:.2 -11,33*:0 3,36*:0 15,32*:0 19,25*:.3 20.4,16*:.95 21.4,6* 20.6,-3*:.9 16.4,-10*:.1 4,-15*:0',
			m.base,
			m.line,
			LINE,
			shade('4,-22 11,-6* 10.6,10* 10.4,24* 11,38 30,38 30,-22', m.base, m.shade, [6, 4, 21, 8])
		),
		[0, 35, 0, 27]
	);
const foot = m =>
	inked(
		'-11,-10*:0 -15.6,-6.4*:.5 -21,-3.6* -28,.6* -31,6.6* -27,12.4* -14,13.6* 3,13.6* 14,12.6* 19.6,8* 20.6,1*:.95 18.6,-6*:.3 12,-11.6*:0 0,-14*:0',
		m.base,
		m.line,
		LINE,
		shade('11,-24 12,-6* 9,4* -4,8.4* -34,9.6 -34,20 30,20 30,-24', m.base, m.shade, [8, -4, 19, 9]) +
			fill('-27.4,4.6 -23.4,.4* -17.4,-2.8* -11.4,-3.6* -14.4,.2* -20.4,3.6*', m.light)
	) +
	crease('-18.6,.6 -17.2,4.4* -17.8,9', m.line, 1.6) +
	crease('-8.6,.4 -7.2,4.8* -7.8,10', m.line, 1.6) +
	claw(-26, 9.4, 0.84) +
	claw(-16.4, 10.6, 0.88) +
	claw(-6.2, 11, 0.88);

// ── Arms: short and stuffed like a teddy bear's, in a single piece without elbow. They go on from the neck ──
const arm = melted(
	inked(
		'83.6,89*:0 90,87*:0 96.2,91.4*:.6 101.8,98.8* 106.6,107.4* 110.6,117.6* 112.6,128.4* 111.2,138* 105.2,143.8* 97.2,143.2* 91.2,137.6* 88.8,128.8* 87.4,120*:.9 84.6,112*:.3 80,105.4*:0 78.4,97*:0',
		SKIN.base,
		SKIN.line,
		LINE,
		shade(
			'83,97 90,107.6* 93.8,118* 96.2,129* 100.4,135* 113,132 112,150 82,150 78,118',
			SKIN.base,
			SKIN.shade,
			[97, 114, 88, 128]
		) +
			fill('87,89 93,94.8* 98.4,103.4* 102.2,113.2* 104.2,124* 99.8,116.4* 94.8,105.4* 88.8,95.8*', SKIN.light) +
			fill('92.4,97 96.8,103.6* 100,111.6* 96.8,107.2* 93.2,100.6*', SKIN.hi)
	) +
		crease('105.6,133.8 104.8,137* 105.4,140.6', SKIN.line, 1.3) +
		crease('98.8,133.8 98.2,137.2* 98.8,140.8', SKIN.line, 1.3) +
		claw(109, 140, 0.6, -104) +
		claw(102, 142.6, 0.64, -90) +
		claw(94.8, 141, 0.6, -74),
	[82, 97, 2, 9],
	true
);
const farArm = melted(
	inked(
		'34,86.6*:0 28,85*:0 21.4,89*:.6 15.4,96.2* 10.2,105.4* 6,116.2* 3.8,127.2* 5.2,136.8* 11.4,142.6* 19.6,142* 25.6,136.4* 28,127.8* 29.4,119*:.9 32.4,110.8*:.3 37.6,104.2*:0 39.6,95*:0',
		FAR.base,
		FAR.line,
		LINE,
		shade(
			'35,95 27,105.6* 22.6,116* 19.6,127.4* 15,134* 3,131 5,149 33,149 38,118',
			FAR.base,
			FAR.shade,
			[20, 112, 29, 127]
		) +
			fill('30,87.6 23.8,93* 18.2,101.4* 14.4,111.2* 12.2,122.4* 16.8,115* 21.8,104* 27.6,94.2*', FAR.light) +
			fill('24,95.6 19.6,102.2* 16.4,110* 19.8,105.8* 23.4,99.2*', FAR.hi)
	) +
		crease('11.4,132.4 11.8,135.8* 11.2,139.4', FAR.line, 1.3) +
		crease('18.2,132.4 18.4,136* 17.8,139.6', FAR.line, 1.3) +
		claw(7.6, 138.6, 0.6, -104) +
		claw(14.6, 141.4, 0.64, -90) +
		claw(21.8, 139.8, 0.6, -74),
	[36, 95, 2, 9],
	true
);

/** The back of the head, down to where the neck of the trunk begins. */
const skull = `<clipPath id="nape"><path d="M0 -30H130V70C112 72 96 76 84 74C70 76 40 76 20 70Z"/></clipPath><g clip-path="url(#nape)">${HEAD.skull}</g>`;

/** Fight units per unit of the portrait: shorter than any other Dorogon. */
const SCALE = 0.32;
const NECK = [60, 82];

export const PISTACHE = {
	shadow: piece([-50, -9, 50, 9], [0, 0], SCALE, '<ellipse rx="48" ry="8.4" fill="#8a4a2a" fill-opacity=".3"/>'),
	tail: piece([80, 134, 130, 168], [89, 151], SCALE, tail),
	trunk: piece([14, 54, 102, 170], [57, 148], SCALE, belly + neck),
	back: piece([14, 54, 102, 170], [57, 148], SCALE, back + neck),
	leg: piece([-24, -24, 26, 38], [0, 0], SCALE, leg(SKIN)),
	foot: piece([-36, -28, 26, 18], [0, 0], SCALE, foot(SKIN)),
	farLeg: piece([-24, -24, 26, 38], [0, 0], SCALE * 0.96, leg(FAR)),
	farFoot: piece([-36, -28, 26, 18], [0, 0], SCALE * 0.96, foot(FAR)),
	arm: piece([74, 82, 118, 152], [90, 99], SCALE, arm),
	farArm: piece([0, 80, 44, 150], [28, 97], SCALE, farArm),
	skull: piece([24, 14, 106, 80], NECK, SCALE, skull),
	crown: piece([57, -2, 99, 38], [80, 33], SCALE, HEAD.crown),
	ear: piece([73, 35, 101, 63], [80, 50], SCALE, HEAD.ear),
	hair: piece([25, 3, 57, 26], [50, 20], SCALE, HEAD.hair),
	jawOpen: piece([18, 44, 75, 98], [66, 58], SCALE, HEAD.jawOpen),
	jawShut: piece([15, 38, 70, 83], [66, 58], SCALE, HEAD.jawShut),
	face: piece([8, 12, 74, 72], NECK, SCALE, HEAD.face),
	faceSad: piece([8, 12, 76, 72], NECK, SCALE, HEAD.faceSad),
	eyes: piece([23, 19, 68, 54], NECK, SCALE, HEAD.eyes),
	eyesHalf: piece([23, 19, 68, 50], NECK, SCALE, HEAD.eyesHalf),
	eyesShut: piece([23, 19, 68, 50], NECK, SCALE, HEAD.eyesShut)
};
