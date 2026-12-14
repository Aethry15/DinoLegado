import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';

import snapshot from './pocketGuideSnapshot.json';

/** Guía de fans en español. El juego solo guarda su índice; las páginas se leen desde aquí. */
export const POCKET_GUIDE_ORIGIN = 'https://dinolegado.pages.dev/';
const INDEX_FILE = 'assets/dl77-datos.js';
const VALID_PATH = /^[a-z0-9][a-z0-9\-/]*\.html$/;
const MIN_ENTRIES = 50;

export interface PocketGuideEntry {
	title: string;
	path: string;
	section: string;
	/** Subpágina de la anterior (en la guía empieza con «↳»). */
	sub: boolean;
}

interface RawEntry {
	t?: unknown;
	h?: unknown;
	s?: unknown;
}

/** Secciones que se ven de entrada; el resto aparece con «Más». */
export const POCKET_GUIDE_MAIN_SECTIONS = [
	'Mapas',
	'Búsquedas',
	'Misiones',
	'Competencias',
	'Entrenamientos',
	'Consejos'
];

export const POCKET_GUIDE_POPULAR = [
	'paginas/141-leveo.html',
	'paginas/176-crea-tu-propio-entrenamiento.html',
	'paginas/178-entrenamientos-de-fans.html'
];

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

function toEntries(raw: unknown): PocketGuideEntry[] {
	if (!Array.isArray(raw)) {
		return [];
	}
	return raw.flatMap((item: RawEntry) => {
		if (typeof item?.t !== 'string' || typeof item?.s !== 'string' || typeof item?.h !== 'string') {
			return [];
		}
		if (!VALID_PATH.test(item.h)) {
			return [];
		}
		const sub = /^\s*>?\s*↳/.test(item.t);
		const title = item.t.replace(/^\s*>?\s*↳\s*/, '').trim();
		return title ? [{ title, path: item.h, section: item.s.trim(), sub }] : [];
	});
}

/** Lee el índice publicado por la guía (`window.DL77_DATOS=[...]`) o un arreglo JSON. */
export function parsePocketGuideIndex(text: string): PocketGuideEntry[] {
	const start = text.indexOf('[');
	const end = text.lastIndexOf(']');
	if (start === -1 || end <= start) {
		return [];
	}
	try {
		return toEntries(JSON.parse(text.slice(start, end + 1)));
	} catch {
		return [];
	}
}

export const POCKET_GUIDE_SNAPSHOT: PocketGuideEntry[] = toEntries(snapshot);

export function normalizeGuideText(text: string): string {
	return text
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9ñ]+/g, ' ')
		.trim();
}

export function pocketGuideSections(entries: PocketGuideEntry[]): string[] {
	return [...new Set(entries.map(entry => entry.section))];
}

/** Busca por título (y sección) sin importar tildes ni mayúsculas. */
export function searchPocketGuide(
	entries: PocketGuideEntry[],
	query: string,
	section?: string,
	limit = 40
): PocketGuideEntry[] {
	const pool = section ? entries.filter(entry => entry.section === section) : entries;
	const terms = normalizeGuideText(query).split(' ').filter(Boolean);
	if (terms.length === 0) {
		return section ? pool.slice(0, limit) : [];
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
	return ranked.slice(0, limit).map(item => item.entry);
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

export function pocketGuidePopular(entries: PocketGuideEntry[]): PocketGuideEntry[] {
	return POCKET_GUIDE_POPULAR.flatMap(path => entries.filter(entry => entry.path === path));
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

/** Índice al día desde la guía; si no responde (por ejemplo, Cloudflare bloqueado), la copia del juego. */
export async function loadPocketGuideIndex(timeoutMs = 5000): Promise<{ entries: PocketGuideEntry[]; live: boolean }> {
	try {
		const response = await fetchWithTimeout(pocketGuideUrl(INDEX_FILE), { cache: 'no-cache' }, timeoutMs);
		if (response.ok) {
			const entries = parsePocketGuideIndex(await response.text());
			if (entries.length >= MIN_ENTRIES) {
				return { entries, live: true };
			}
		}
	} catch {
		// Sin conexión con la guía: se usa la copia.
	}
	return { entries: POCKET_GUIDE_SNAPSHOT, live: false };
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
