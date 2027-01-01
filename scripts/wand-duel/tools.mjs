// Small helpers to draw the pieces of the duel of the wands as SVG, the same way as Biosha's (scripts/biosha).
const round = v => Math.round(v * 10) / 10;

/** 'x,y x,y …' as a line. A point with * is smooth; the rest are corners. */
export const path = (text, open = false) => {
	const p = text
		.trim()
		.split(/\s+/)
		.map(t => {
			const [x, y] = t.replace('*', '').split(',').map(Number);
			return { x, y, smooth: t.endsWith('*') };
		});
	const n = p.length;
	const at = i => (open ? p[Math.max(0, Math.min(n - 1, i))] : p[(i + n) % n]);
	let out = `M${round(p[0].x)} ${round(p[0].y)}`;
	for (let i = 0; i < (open ? n - 1 : n); i++) {
		const [before, a, b, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		if (!a.smooth && !b.smooth) {
			out += `L${round(b.x)} ${round(b.y)}`;
			continue;
		}
		const c1 = a.smooth
			? [a.x + (b.x - before.x) / 6, a.y + (b.y - before.y) / 6]
			: [a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3];
		const c2 = b.smooth
			? [b.x - (after.x - a.x) / 6, b.y - (after.y - a.y) / 6]
			: [b.x - (b.x - a.x) / 3, b.y - (b.y - a.y) / 3];
		out += `C${[...c1, ...c2, b.x, b.y].map(round).join(' ')}`;
	}
	return out + (open ? '' : 'Z');
};

export const fill = (points, color) => `<path d="${path(points)}" fill="${color}"/>`;
export const edge = (points, color, line, w) =>
	`<path d="${path(points)}" fill="${color}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round"/>`;
export const stroke = (points, color, w) =>
	`<path d="${path(points, true)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const dot = (x, y, r, color, line, w = 0) =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"${line ? ` stroke="${line}" stroke-width="${w}"` : ''}/>`;
export const group = (x, y, turn, body, scale = 1) =>
	`<g transform="translate(${x} ${y}) rotate(${turn})${scale === 1 ? '' : ` scale(${scale})`}">${body}</g>`;

const parse = text =>
	text
		.trim()
		.split(/\s+/)
		.map(t => {
			const [point, weight = '1'] = t.split(':');
			const [x, y] = point.replace('*', '').split(',').map(Number);
			return { x, y, smooth: point.endsWith('*'), k: +weight };
		});

/** The points of a line of `path`, close enough together to measure and to widen it. */
const sample = (points, open, steps = 7) => {
	const n = points.length;
	const at = i => (open ? points[Math.max(0, Math.min(n - 1, i))] : points[(i + n) % n]);
	const out = [];
	for (let i = 0; i < (open ? n - 1 : n); i++) {
		const [o, a, b, z] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		const c1 = a.smooth
			? [a.x + (b.x - o.x) / 6, a.y + (b.y - o.y) / 6]
			: [a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3];
		const c2 = b.smooth
			? [b.x - (z.x - a.x) / 6, b.y - (z.y - a.y) / 6]
			: [b.x - (b.x - a.x) / 3, b.y - (b.y - a.y) / 3];
		for (let j = 0; j < steps; j++) {
			const t = j / steps;
			const u = 1 - t;
			const mix = (p, q, r, s) => u ** 3 * p + 3 * u * u * t * q + 3 * u * t * t * r + t ** 3 * s;
			out.push({ x: mix(a.x, c1[0], c2[0], b.x), y: mix(a.y, c1[1], c2[1], b.y), k: a.k + (b.k - a.k) * t });
		}
	}
	if (open) out.push(at(n - 1));
	return out;
};
const line = points => points.map((p, i) => `${i ? 'L' : 'M'}${round(p.x)} ${round(p.y)}`).join('');
const normals = (points, open) =>
	points.map((_, i) => {
		const n = points.length;
		const a = open ? points[Math.max(0, i - 1)] : points[(i - 1 + n) % n];
		const b = open ? points[Math.min(n - 1, i + 1)] : points[(i + 1) % n];
		const size = Math.hypot(b.x - a.x, b.y - a.y) || 1;
		return [(b.y - a.y) / size, -(b.x - a.x) / size];
	});

let clips = 0;
/**
 * A shape inked like the portrait: the line is thicker on the side away from the light, and it fades where a
 * point says so ('x,y*:0'), which is how a limb joins the body without a mark.
 */
export const inked = (text, color, ink, w, body = '') => {
	const points = sample(parse(text), false);
	const area = points.reduce((sum, p, i) => {
		const q = points[(i + 1) % points.length];
		return sum + p.x * q.y - q.x * p.y;
	}, 0);
	const out = normals(points, false).map(([x, y]) => (area > 0 ? [x, y] : [-x, -y]));
	const wide = (p, i) => w * p.k * (0.86 + 0.3 * (out[i][0] * 0.5 + out[i][1] * 0.85));
	const moved = side =>
		points.map((p, i) => ({ x: p.x + out[i][0] * wide(p, i) * side, y: p.y + out[i][1] * wide(p, i) * side }));
	const inner = line(moved(-0.5)) + 'Z';
	const id = `k${++clips}`;
	return (
		`<path d="${line(points)}Z" fill="${color}"/>` +
		(body && `<clipPath id="${id}"><path d="${line(points)}Z"/></clipPath><g clip-path="url(#${id})">${body}</g>`) +
		`<path d="${line(moved(0.5))}Z${inner}" fill="${ink}" fill-rule="evenodd"/>`
	);
};

/** A crease: a line that starts and ends in a point. */
export const crease = (text, color, w) => {
	const points = sample(parse(text), true);
	const n = normals(points, true);
	const wide = (p, i) => (w / 2) * p.k * Math.sin((i / (points.length - 1)) * Math.PI) ** 0.7;
	const side = way =>
		points.map((p, i) => ({ x: p.x + n[i][0] * wide(p, i) * way, y: p.y + n[i][1] * wide(p, i) * way }));
	return `<path d="${line([...side(1), ...side(-1).reverse()])}Z" fill="${color}"/>`;
};

/** A shadow that is born little by little, like the ones of the neck of the portrait. */
export const shade = (text, from, to, [x1, y1, x2, y2]) => {
	const id = `s${++clips}`;
	return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient><path d="${path(text)}" fill="url(#${id})"/>`;
};

/**
 * Makes a piece dissolve little by little, so that a joint is not seen when it turns: from one point (gone) to
 * another (whole), or around a centre with [x, y, radius where it is gone, radius where it is whole].
 */
export const melted = (body, [a, b, c, d], round = false) => {
	const id = `m${++clips}`;
	const stops = '<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/>';
	return (
		(round
			? `<radialGradient id="${id}g" gradientUnits="userSpaceOnUse" cx="${a}" cy="${b}" r="${d}">${stops.replace('offset="0"', `offset="${c / d}"`)}</radialGradient>`
			: `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="${a}" y1="${b}" x2="${c}" y2="${d}">${stops}</linearGradient>`) +
		`<mask id="${id}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="260" height="260"><path d="M-60 -60H200V200H-60Z" fill="url(#${id}g)"/></mask><g mask="url(#${id})">${body}</g>`
	);
};

/** Whatever goes past the outline is cut, so that the shadows follow the shape. */
export const inside = (points, body) => {
	const id = `c${++clips}`;
	return `<clipPath id="${id}"><path d="${path(points)}"/></clipPath><g clip-path="url(#${id})">${body}</g>`;
};

/**
 * A piece as the animation package wants it: the SVG and the point it turns around.
 * `box` is [left, top, right, bottom] in the coordinates of the drawing.
 */
export const piece = ([left, top, right, bottom], [px, py], scale, body) => {
	const w = right - left;
	const h = bottom - top;
	const size = v => +(v * scale).toFixed(2);
	return {
		svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${size(w)}" height="${size(h)}" viewBox="${left} ${top} ${w} ${h}">${body}</svg>`,
		offset: { x: size(px - left), y: size(py - top) }
	};
};
