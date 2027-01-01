// The five wands of the duel, the ones the Elemental Master lends and the ones the Korgons stole: a handle of the matter of
// each element, with the sphere of that element the game already has. They are drawn upright, held at (0, 0).
// After changing them, run scripts/render-wand-duel.mjs.
import { dot, edge, fill, inked, piece, stroke } from './tools.mjs';

const LINE = 2;

/** The sphere of an element: a dark edge, its own pattern and the hard shine of the ones of the bag. */
const sphere = (y, r, m, pattern) =>
	dot(0, y, r, m.dark) +
	dot(-0.3, y - 0.4, r - 1.5, m.base) +
	`<clipPath id="orb"><circle cx="-.3" cy="${y - 0.4}" r="${r - 1.5}"/></clipPath><g clip-path="url(#orb)"><g transform="translate(0 ${y})">${pattern}</g></g>` +
	`<ellipse cx="-3.6" cy="${y - 4.4}" rx="2.7" ry="1.9" transform="rotate(-35 -3.6 ${y - 4.4})" fill="${m.shine}"/>` +
	`<path d="M2.4 ${y + 6.6}Q7.4 ${y + 4.4} 7.6 ${y - 0.6}Q9.4 ${y + 5.4} 3.8 ${y + 8.2}Z" fill="${m.light}"/>`;

// ── Fire: a charred branch with embers in its cracks, and tongues of flame around the sphere ──
const CHAR = { line: '#230d0b', base: '#4a2822', light: '#75463a', shade: '#341a16' };
const fire =
	edge(
		'-9,-46 -13.5,-57* -11,-67* -14.5,-76* -6.5,-70* 0,-84* 5.4,-71* 13.6,-79* 11,-66* 13.8,-56* 9,-46',
		'#cf2f14',
		'#5c0f0a',
		LINE
	) +
	fill('-7.4,-47 -10.6,-57* -8,-66* -3.4,-66* .4,-77* 4.2,-66* 9,-69* 8.4,-58* 10.4,-54* 7.4,-47', '#f0791c') +
	inked(
		'-4.4,-45 -3.2,-30* -5,-14* -3.4,2* -5.6,16* -3.4,26* 1.4,27.4* 5.4,23* 4,12* 5.6,-3* 3.6,-18* 5.4,-32* 4.6,-45',
		CHAR.base,
		CHAR.line,
		LINE,
		fill('2,-46 1.6,-24* 3,-4* 1,14* 2,28 9,28 9,-46', CHAR.shade) +
			fill('-3,-42 -1.4,-26* -3,-10* -1.8,-18* -.6,-32*', CHAR.light)
	) +
	stroke('-1.6,-22 1.2,-16* -.6,-9* 1.6,-3', '#ff8a2a', 1.5) +
	stroke('-1.2,9 .8,13* -.8,18', '#ff8a2a', 1.4) +
	stroke('-1.2,-16 -.2,-13', '#ffd268', 1) +
	edge('-6.4,-46.4 0,-42.6* 6.4,-46.4 5,-39.6* 0,-37.4* -5,-39.6*', CHAR.light, CHAR.line, 1.6) +
	sphere(
		-56,
		9.6,
		{ dark: '#7c0d10', base: '#e8560f', light: '#ffb98a', shine: '#fff0dc' },
		'<path d="M-9 4C-4 9 6 8 7 1C8-6-1-8-4-3C-6 1 0 4 3 1C4-1 2-3 0-2" fill="none" stroke="#9c1410" stroke-width="2.3" stroke-linecap="round"/><path d="M-9-2Q-6-9 2-9" fill="none" stroke="#ff8f2e" stroke-width="2.4"/>'
	);

// ── Water: driftwood wrapped in a ribbon, and a wave curling over the sphere ──
const DRIFT = { line: '#1f3a4c', base: '#b9d0cd', light: '#e8f4ef', shade: '#7f9ea4' };
const SEA = { line: '#0b2f63', base: '#2c8fd4', light: '#7fd4f4', foam: '#eafaff', shade: '#1b62ab' };
const water =
	inked(
		'-4,-44 -5.4,-30* -3.4,-14* -4.8,2* -3.4,16* -5,24* -1.6,28* 3.4,27* 5.4,21* 3.6,10* 5.2,-5* 3.4,-20* 4.8,-33* 4,-44',
		DRIFT.base,
		DRIFT.line,
		LINE,
		fill('1.6,-46 1.4,-26* 2.8,-6* .8,12* 2,29 9,29 9,-46', DRIFT.shade) +
			fill('-3,-42 -3.4,-30* -1.8,-16* -2.8,-2* -1,-14* -1.4,-32*', DRIFT.light)
	) +
	[
		[-24, 1],
		[-10, 1],
		[4, 1],
		[16, 0.9]
	]
		.map(
			([y, k]) =>
				`<path d="M${-5 * k} ${y + 3.4}Q0 ${y + 3} ${5 * k} ${y - 3.4}" fill="none" stroke="${SEA.line}" stroke-width="4.2" stroke-linecap="round"/><path d="M${-4.6 * k} ${y + 3.2}Q0 ${y + 2.8} ${4.6 * k} ${y - 3.2}" fill="none" stroke="${SEA.base}" stroke-width="2.2" stroke-linecap="round"/>`
		)
		.join('') +
	sphere(
		-57,
		9.6,
		{ dark: '#0a2a66', base: '#1a86d0', light: '#c2f4ff', shine: '#ffffff' },
		'<path d="M-3-10Q-8 0 0 10M2-10Q-2 0 6 8M7-8Q4-1 9 4" fill="none" stroke="#0c3d86" stroke-width="2"/><path d="M-6-9Q-10 0-4 9M-.4-10Q-5 0 3 9" fill="none" stroke="#3fd6f6" stroke-width="1.7"/>'
	) +
	edge(
		'-3,-39 -11.6,-45* -14.6,-56* -11.6,-67* -2.6,-75* 7.4,-75.6* 13.6,-70* 12.6,-63.4* 8,-63* 8.6,-67.4* 4,-70* -3.6,-68* -9,-60.6* -8.6,-51.6* -3,-46.4* 5,-46.6* 11,-51.4 10.4,-44.4* 3,-39',
		SEA.base,
		SEA.line,
		LINE
	) +
	fill('-4,-41 -11.4,-47* -12.8,-57* -9.8,-66.4* -2,-73* -9,-62* -10.6,-53* -6,-45.4*', SEA.light) +
	fill('1,-72.8 7.4,-73.6* 11.8,-69.6* 11.2,-65.4* 9.8,-65* 9.6,-69.4* 5.4,-71.8*', SEA.foam) +
	dot(15.6, -61.6, 1.5, SEA.foam, SEA.line, 0.9) +
	dot(12.4, -57.6, 1, SEA.foam, SEA.line, 0.8);

// ── Lightning: a rod of bronze broken like a bolt, and two prongs holding the sphere ──
const BRONZE = { line: '#4a2c08', base: '#cd9423', light: '#f8d765', shade: '#8d5c12' };
const lightning =
	edge(
		'-3.6,-42 5.4,-42 1,-20 7,-20 -1.6,4 4.6,4 -1,28 -4,27.4 -1.6,10 -7.8,10 .2,-14 -6.4,-14',
		BRONZE.base,
		BRONZE.line,
		LINE
	) +
	fill('2,-41 4.2,-41 -.4,-19 5.4,-19 -3.2,5 3.4,5 -1.4,24 .8,7 -5.2,7 3,-17 -2.4,-17', BRONZE.shade) +
	fill('-2.8,-41 -.8,-41 -4.6,-15 -5.4,-15', BRONZE.light) +
	fill('-.6,-13 .8,-13 -6,9 -6.8,9', BRONZE.light) +
	edge('-6,-38.6 7,-38.6 5.4,-44 -4.6,-44', BRONZE.light, BRONZE.line, 1.6) +
	edge(
		'-2,-43 -12.6,-49* -14.6,-59* -9.6,-68 -13,-78 -4.4,-68.4 -8.8,-66 -10.4,-57* -7.6,-49.6* 0,-46.4',
		BRONZE.base,
		BRONZE.line,
		LINE
	) +
	edge(
		'2.6,-43 13.2,-49* 15.2,-59* 10.2,-68 13.6,-78 5,-68.4 9.4,-66 11,-57* 8.2,-49.6* .6,-46.4',
		BRONZE.base,
		BRONZE.line,
		LINE
	) +
	fill('-3,-44.4 -11.4,-50* -13,-59* -8.6,-67.6 -11,-73.6 -10.6,-66.6 -12,-58* -9.6,-50.4*', BRONZE.light) +
	fill('11.8,-51.4 13.8,-59* 9.6,-66.6 12,-73.4 7.4,-68.6 10.6,-65.6 12,-57.6*', BRONZE.shade) +
	sphere(
		-57.4,
		9.2,
		{ dark: '#a87804', base: '#ffe02e', light: '#fffbd0', shine: '#ffffff' },
		'<path d="M-9 2L-3-1L-5-4L3-8M-4 9L-1 3L-3 1L7-3" fill="none" stroke="#c99a08" stroke-width="1.7" stroke-linejoin="round"/>'
	) +
	stroke('-3.4,-69.4 -1,-72.6 0,-69 2.6,-73 4,-69.4', '#fff6a8', 1.6);

// ── Wood: a living branch that closes its twigs around the sphere ──
const BARK = { line: '#35200e', base: '#8f5f2f', light: '#c08a4b', shade: '#61401d' };
const LEAF = { line: '#2c5212', base: '#7fb53a', light: '#bfe066' };
const leaf = (x, y, turn, size = 1) =>
	`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${edge('0,0 -5.4,-5* -5,-12.4* 0,-18 5,-12.4* 5.4,-5*', LEAF.base, LEAF.line, 1.7)}${fill('-.4,-2 -4,-6* -3.6,-12* -.4,-16', LEAF.light)}${stroke('0,-1 0,-14', LEAF.line, 1)}</g>`;
const wood =
	leaf(-10.6, -61, -48, 0.86) +
	leaf(11.4, -66, 38, 0.8) +
	inked(
		'-4.6,-44 -3.4,-31* -6,-22* -3.6,-10* -5.4,3* -3.2,14* -6.6,25* -2,24* -.4,29.4* 2.4,24* 6.6,25.6* 4,14* 5.6,1* 3.4,-12* 5.6,-25* 4.6,-44',
		BARK.base,
		BARK.line,
		LINE,
		fill('1.4,-46 2,-26* .6,-10* 2.6,4* 1,18* 2.4,30 10,30 10,-46', BARK.shade) +
			fill('-3,-42 -1.8,-31* -3.8,-21* -1.8,-9* -3.4,2* -.8,-8* -2,-20* -.4,-32*', BARK.light)
	) +
	dot(-0.6, -2, 2.1, BARK.light, BARK.line, 1.1) +
	edge('4.4,-18 10.4,-24* 13.6,-23.4 12,-20* 5,-12.6', BARK.base, BARK.line, 1.6) +
	leaf(13, -23, 56, 0.62) +
	sphere(
		-57,
		9.4,
		{ dark: '#5a3507', base: '#dd9415', light: '#ffe6a4', shine: '#fff8e2' },
		'<path d="M-9 1C-5-2-5-7 0-8C5-9 6-3 2-2C-1-1-2-5 1-5M-7 7Q-1 1 4 4Q8 6 9 2M2 9Q3 5 1 3" fill="none" stroke="#7c4a08" stroke-width="1.8" stroke-linecap="round"/>'
	) +
	edge(
		'-4.4,-43 -11.6,-48* -13,-57* -10,-65.4* -5,-69.6 -7.4,-63* -9.2,-56.6* -7.8,-50* 0,-45.6',
		BARK.base,
		BARK.line,
		LINE
	) +
	edge('4.4,-43 11.8,-48.6* 12.6,-57.4* 8.6,-65 13.4,-61.4* 15.4,-55* 13.4,-46.4* 5.4,-39', BARK.base, BARK.line, 1.6) +
	fill('-5,-44.4 -10.6,-49* -11.6,-57* -9.2,-64* -10,-56.6* -8.8,-49.6*', BARK.light);

// ── Air: a pale handle turned by the wind, and two wings that hold the sphere ──
const IVORY = { line: '#4a4470', base: '#cfcbe9', light: '#f7f6ff', shade: '#9790c4' };
const PLUME = { line: '#4a4470', base: '#eceafa', light: '#ffffff', shade: '#b5aedb' };
/** One wing, the one of the left: three feathers, from the long one behind to the short one in front. */
const wing =
	edge(
		'-3,-43 -11,-47.6* -16,-56* -17.8,-66* -16.4,-78 -10.6,-69* -7.6,-60 -8,-52* -2,-46',
		PLUME.base,
		PLUME.line,
		LINE
	) +
	fill('-5,-44.6 -11.6,-49.4* -15.4,-57* -16.8,-66* -16,-74 -13.4,-66* -11.6,-57* -8.4,-50*', PLUME.shade) +
	edge('-3,-43 -13,-43.6* -20,-49* -23.4,-58.6 -15.6,-55.6* -8.6,-49.6* -3,-46.6', PLUME.base, PLUME.line, LINE) +
	fill('-5,-44 -13,-45* -18.6,-49.6* -21.6,-55.6 -15.4,-51.6* -9.6,-47.4*', PLUME.shade) +
	edge('-2.4,-41 -10.6,-39.4* -17,-41.4* -20.4,-46.4 -12,-46* -3,-45', PLUME.light, PLUME.line, 1.7);
const air =
	`<g transform="scale(-1 1)">${wing}</g>` +
	wing +
	inked(
		'-3.4,-42 -4.6,-30* -3,-16* -4,-2* -3,12* -4.4,22* -2.4,27.6* 2.4,27.6* 4.4,22* 3,12* 4,-2* 3,-16* 4.6,-30* 3.4,-42',
		IVORY.base,
		IVORY.line,
		LINE,
		fill('1,-44 1.8,-28* .6,-12* 1.8,4* .8,18* 2,30 8,30 8,-44', IVORY.shade) +
			fill('-2.6,-40 -3.2,-29* -1.8,-15* -2.8,-2* -1.4,-14* -1.6,-30*', IVORY.light)
	) +
	[-32, -21, -10, 1, 12]
		.map(
			y =>
				`<path d="M-4.6 ${y + 3}Q-1 ${y + 4} 4.4 ${y - 2.4}" fill="none" stroke="${IVORY.line}" stroke-width="1.5" stroke-linecap="round"/>`
		)
		.join('') +
	dot(0, 28.4, 3.4, PLUME.light, IVORY.line, 1.7) +
	edge('-5.4,-45.6 0,-42.6* 5.4,-45.6 4.4,-38.4* 0,-36.8* -4.4,-38.4*', PLUME.light, IVORY.line, 1.6) +
	sphere(
		-57,
		9.6,
		{ dark: '#4f4982', base: '#a9a3dc', light: '#ffffff', shine: '#ffffff' },
		'<path d="M-9 3C-5 8 5 8 7 1C8-5 0-8-4-4C-7 0-2 4 2 2C4 0 3-3 0-2" fill="none" stroke="#f3f1ff" stroke-width="2.6" stroke-linecap="round"/><path d="M-9-2Q-6-9 2-9M3 9Q8 7 9 2" fill="none" stroke="#7d76bd" stroke-width="1.8"/>'
	);

/** The box of the drawings, for the page: the wand is held at (0, 0). */
const BOX = [-27, -90, 27, 34];
/** Fight units per unit of the drawing. */
const SCALE = 0.3;
const wand = body => piece(BOX, [0, 0], SCALE, body);

export const WANDS = {
	fire: wand(fire),
	water: wand(water),
	lightning: wand(lightning),
	wood: wand(wood),
	air: wand(air)
};
