// Lectura de la guía de fans a partir de lo que publica a la vista: su mapa del sitio, el menú de la
// portada y la lista de páginas de cada sección. Lo usan el juego y `scripts/actualizar-indice-guia.mjs`
// (por eso no importa nada del proyecto).

export const POCKET_GUIDE_ORIGIN = 'https://dinolegado.pages.dev/';
export const POCKET_GUIDE_SITEMAP = 'sitemap.xml';
/** Páginas publicadas que ninguna sección enlaza: solo salen al buscar. */
export const POCKET_GUIDE_UNLISTED = 'Otras páginas';

const VALID_PATH = /^(?:paginas|mapas|secciones)\/[a-z0-9][a-z0-9-]*\.html$/;

export interface PocketGuideSection {
	title: string;
	path: string;
}

export interface PocketGuideEntry {
	title: string;
	path: string;
	section: string;
	/** Subpágina de la anterior (en la guía empieza con «↳»). */
	sub: boolean;
}

const cleanText = (text: string | null | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim();

/** Ruta de una página de la guía, siempre con `.html`; `null` si el enlace lleva a otro sitio. */
export function pocketGuidePath(href: string, base = ''): string | null {
	let url: URL;
	try {
		url = new URL(href, new URL(base, POCKET_GUIDE_ORIGIN));
	} catch {
		return null;
	}
	if (`${url.origin}/` !== POCKET_GUIDE_ORIGIN) return null;
	const path = url.pathname.slice(1);
	const full = path.endsWith('.html') ? path : `${path}.html`;
	return VALID_PATH.test(full) ? full : null;
}

/** Rutas del mapa del sitio, sin la portada. */
export function parsePocketGuideSitemap(xml: string): string[] {
	const paths = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].flatMap(match => pocketGuidePath(match[1]) ?? []);
	return [...new Set(paths)];
}

/** Secciones del menú de la portada, en su orden. */
export function parsePocketGuideMenu(home: ParentNode): PocketGuideSection[] {
	return [...home.querySelectorAll('nav.menu-panel a[href]')].flatMap(link => {
		const path = pocketGuidePath(link.getAttribute('href') ?? '');
		const title = cleanText(link.textContent);
		return path && title ? [{ title, path }] : [];
	});
}

/**
 * Páginas de una sección. Una sección que es ella misma una página (como «Forma etérea») es su única
 * entrada; «Entrenamientos sugeridos» enlaza cada página solo con su nivel, una vez por raza.
 */
export function parsePocketGuideSection(page: ParentNode, section: PocketGuideSection): PocketGuideEntry[] {
	if (!section.path.startsWith('secciones/')) {
		return [{ title: section.title, path: section.path, section: section.title, sub: false }];
	}
	const listed = [...page.querySelectorAll('a.item[href]')];
	const links = listed.length
		? listed
		: [...page.querySelectorAll('a[href]')].filter(link => /^\d+$/.test(cleanText(link.textContent)));
	const seen = new Set<string>();
	return links.flatMap(link => {
		const path = pocketGuidePath(link.getAttribute('href') ?? '', section.path);
		const text = cleanText(link.textContent);
		const title = listed.length ? text.replace(/^>?\s*↳\s*/, '') : `${section.title} nivel ${text}`;
		if (!path || !title || seen.has(path)) return [];
		seen.add(path);
		return [{ title, path, section: section.title, sub: link.classList.contains('sub') }];
	});
}

/** Índice de la guía. Una página puede estar en varias secciones, igual que en la web. */
export interface PocketGuideIndex {
	sections: PocketGuideSection[];
	pages: PocketGuideEntry[];
}

/** Lee la portada y el índice de cada sección con `read`, que devuelve el documento de una ruta. */
export async function readPocketGuideIndex(read: (path: string) => Promise<ParentNode>): Promise<PocketGuideIndex> {
	const home = await read('');
	const lists = await Promise.all(
		parsePocketGuideMenu(home).map(async section => ({
			section,
			pages: parsePocketGuideSection(section.path.startsWith('secciones/') ? await read(section.path) : home, section)
		}))
	);
	const filled = lists.filter(({ pages }) => pages.length > 0);
	return { sections: filled.map(({ section }) => section), pages: filled.flatMap(({ pages }) => pages) };
}
