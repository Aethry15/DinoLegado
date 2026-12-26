import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';

import snapshot from './pocketGuideSnapshot.json';
import {
	parsePocketGuideSitemap,
	POCKET_GUIDE_ORIGIN,
	POCKET_GUIDE_SITEMAP,
	POCKET_GUIDE_UNLISTED,
	type PocketGuideEntry,
	type PocketGuideIndex,
	readPocketGuideIndex
} from './pocketGuideSource';

const MIN_PAGES = 50;

/** Copia del índice que trae el juego (`pnpm --filter @dinorpg/client guia:indice` la renueva). */
export const POCKET_GUIDE_SNAPSHOT: PocketGuideIndex = snapshot;

/** Primeros pasos, como en la portada de la guía. */
export const POCKET_GUIDE_START = [
	'paginas/130-soy-nuevo.html',
	'paginas/131-estructurar-cuenta.html',
	'paginas/132-que-compro.html',
	'paginas/184-ruta-por-etapas.html'
];

export const POCKET_GUIDE_POPULAR = [
	'paginas/141-leveo.html',
	'paginas/135-mejor-recoleccion.html',
	'paginas/181-dojos.html',
	'paginas/176-crea-tu-propio-entrenamiento.html',
	'paginas/220-yakuzi-huevo-kabuki.html'
];

export const POCKET_GUIDE_NEWS = 'paginas/183-registro-de-cambios.html';

/** Lugares con página propia en la guía. */
const PLACE_PAGES: Record<string, string> = {
	clinik: 'paginas/080-clinica.html',
	clinik2: 'paginas/080-clinica.html',
	forcebrut: 'paginas/107-fuerzabruta.html',
	market: 'paginas/109-mercado.html',
	marais: 'paginas/110-pantano-pegajoso.html',
	marais_flood: 'paginas/110-pantano-pegajoso.html',
	marais_fog: 'paginas/110-pantano-pegajoso.html',
	dome: 'paginas/111-domo-sulaflota.html',
	vener: 'paginas/113-venerable.html',
	dcine: 'paginas/115-cineparadino.html',
	papy: 'paginas/036-papy-jose.html',
	baobob: 'paginas/042-bao-bob.html',
	broc: 'paginas/050-broc.html',
	chbroc: 'paginas/050-broc.html'
};

/** Mapa de cada zona del juego. */
const ZONE_PAGES: Partial<Record<MapZone, string>> = {
	[MapZone.DINOLAND]: 'mapas/07-dinovilla.html',
	[MapZone.DINOWEST]: 'mapas/08-oeste-de-dinovilla.html',
	[MapZone.JUNGLE]: 'mapas/12-jungla-grumhel.html',
	[MapZone.ILES]: 'mapas/09-islas-atlanteidas.html',
	[MapZone.GTOUTCHAUD]: 'mapas/11-volcan.html',
	[MapZone.STEPPE]: 'mapas/13-estepas.html',
	[MapZone.NIMBAO]: 'mapas/15-nimbao.html',
	[MapZone.ILEMONSTRE]: 'mapas/14-isla-monstruos.html',
	[MapZone.CAUSHEMESH]: 'mapas/16-caushemesh.html',
	[MapZone.DARKWORLD]: 'mapas/10-mundo-sombra.html'
};

export function normalizeGuideText(text: string): string {
	return text
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9ñ]+/g, ' ')
		.trim();
}

/** Una página por ruta: en el índice puede estar en varias secciones. */
function withoutRepeats(entries: PocketGuideEntry[]): PocketGuideEntry[] {
	const seen = new Set<string>();
	return entries.filter(entry => !seen.has(entry.path) && seen.add(entry.path));
}

/** Busca por título (y sección) sin importar tildes ni mayúsculas. Sin texto, da la sección entera. */
export function searchPocketGuide(
	entries: PocketGuideEntry[],
	query: string,
	section?: string,
	limit = 40
): PocketGuideEntry[] {
	const pool = section ? entries.filter(entry => entry.section === section) : entries;
	const terms = normalizeGuideText(query).split(' ').filter(Boolean);
	if (terms.length === 0) {
		return section ? pool : [];
	}
	const ranked = pool.flatMap((entry, order) => {
		const title = normalizeGuideText(entry.title);
		const haystack = `${title} ${normalizeGuideText(entry.section)}`;
		if (!terms.every(term => haystack.includes(term))) {
			return [];
		}
		const first = terms[0];
		let score = 3;
		if (title === terms.join(' ')) score = 0;
		else if (title.startsWith(first)) score = 1;
		else if (title.split(' ').some(word => word.startsWith(first))) score = 2;
		return [{ entry, score, order }];
	});
	ranked.sort((a, b) => a.score - b.score || a.order - b.order);
	return withoutRepeats(ranked.map(item => item.entry)).slice(0, limit);
}

export function pocketGuideUrl(path: string): string {
	return new URL(path, POCKET_GUIDE_ORIGIN).href;
}

/** Páginas que hablan del lugar donde está el Dino: primero el lugar, luego el mapa de su zona. */
export function pocketGuidePagesForPlace(
	entries: PocketGuideEntry[],
	placeName: string | undefined,
	zone: MapZone | undefined
): PocketGuideEntry[] {
	const paths = [placeName ? PLACE_PAGES[placeName] : undefined, zone ? ZONE_PAGES[zone] : undefined];
	return paths.flatMap(path => {
		const entry = path ? entries.find(item => item.path === path) : undefined;
		return entry ? [entry] : [];
	});
}

/** Las páginas de estas rutas que siguen en la guía, en el mismo orden. */
export function pocketGuidePages(entries: PocketGuideEntry[], paths: string[]): PocketGuideEntry[] {
	return paths.flatMap(path => entries.find(entry => entry.path === path) ?? []);
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, { ...init, signal: controller.signal });
	} finally {
		clearTimeout(timer);
	}
}

async function fetchText(path: string, timeoutMs: number): Promise<string> {
	const response = await fetchWithTimeout(pocketGuideUrl(path), { cache: 'no-cache' }, timeoutMs);
	if (!response.ok) throw new Error(`La guía respondió ${response.status}`);
	return response.text();
}

/**
 * Índice al día. El mapa del sitio dice qué páginas hay: si son las de la copia, basta con ella; si hay
 * alguna nueva, se leen las secciones de la guía. Si la guía no responde (por ejemplo, Cloudflare
 * bloqueado), queda la copia del juego.
 */
export async function loadPocketGuideIndex(timeoutMs = 5000): Promise<PocketGuideIndex & { live: boolean }> {
	let published: Set<string>;
	try {
		published = new Set(parsePocketGuideSitemap(await fetchText(POCKET_GUIDE_SITEMAP, timeoutMs)));
		if (published.size < MIN_PAGES) throw new Error('Mapa del sitio incompleto');
	} catch {
		return { ...POCKET_GUIDE_SNAPSHOT, live: false };
	}
	const pages = POCKET_GUIDE_SNAPSHOT.pages.filter(entry => published.has(entry.path));
	const copy = {
		sections: POCKET_GUIDE_SNAPSHOT.sections.filter(({ title }) => pages.some(({ section }) => section === title)),
		pages,
		live: true
	};
	const known = new Set(pages.map(entry => entry.path));
	if ([...published].every(path => path.startsWith('secciones/') || known.has(path))) return copy;
	try {
		const parser = new DOMParser();
		const index = await readPocketGuideIndex(async path =>
			parser.parseFromString(await fetchText(path, timeoutMs), 'text/html')
		);
		if (index.pages.length < MIN_PAGES) return copy;
		const listed = new Set(index.pages.map(entry => entry.path));
		const unlisted = pages.filter(entry => entry.section === POCKET_GUIDE_UNLISTED && !listed.has(entry.path));
		return { sections: index.sections, pages: [...index.pages, ...unlisted], live: true };
	} catch {
		return copy;
	}
}

/** Comprueba que la guía se pueda abrir antes de mostrarla dentro del juego. */
export async function isPocketGuideReachable(path: string, timeoutMs = 6000): Promise<boolean> {
	try {
		const response = await fetchWithTimeout(pocketGuideUrl(path), { method: 'HEAD', cache: 'no-cache' }, timeoutMs);
		return response.ok;
	} catch {
		return false;
	}
}
