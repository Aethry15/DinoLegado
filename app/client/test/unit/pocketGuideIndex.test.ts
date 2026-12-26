// @vitest-environment jsdom
import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	loadPocketGuideIndex,
	normalizeGuideText,
	POCKET_GUIDE_NEWS,
	POCKET_GUIDE_POPULAR,
	POCKET_GUIDE_SNAPSHOT,
	POCKET_GUIDE_START,
	pocketGuidePages,
	pocketGuidePagesForPlace,
	pocketGuideUrl,
	searchPocketGuide
} from '../../src/components/pocketGuide/pocketGuideIndex';
import {
	parsePocketGuideSection,
	parsePocketGuideSitemap,
	POCKET_GUIDE_ORIGIN,
	POCKET_GUIDE_UNLISTED,
	pocketGuidePath,
	readPocketGuideIndex
} from '../../src/components/pocketGuide/pocketGuideSource';
import de from '../../src/i18n/locales/DE.json';
import en from '../../src/i18n/locales/EN.json';
import es from '../../src/i18n/locales/ES.json';
import fr from '../../src/i18n/locales/FR.json';

const { pages, sections } = POCKET_GUIDE_SNAPSHOT;
const html = (body: string) => new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html');

/** La guía tal como publica su portada y sus secciones, con dos secciones y una página suelta. */
const SITE: Record<string, string> = {
	'': `<nav class="menu-panel">
			<a href="secciones/busquedas.html"> Búsquedas </a>
			<a href="secciones/entrenamientos-sugeridos.html">Entrenamientos sugeridos</a>
			<a href="paginas/140-forma-eterea.html">Forma etérea</a>
			<a href="https://www.dinolegado.com/">Jugar ↗</a>
		</nav>`,
	'secciones/busquedas.html': `<a href="../">Inicio</a>
		<a class="item item-dino" href="../paginas/080-clinica.html">Clínica</a>
		<a class="item sub" href="../paginas/084-diccionario.html"><b>↳</b>Diccionario</a>
		<a class="item" href="https://otro.sitio/x.html">Fuera</a>
		<a href="../paginas/183-registro-de-cambios.html">Registro de cambios</a>`,
	'secciones/entrenamientos-sugeridos.html': `
		<a href="../paginas/203-builds.html#build-feros">25</a><a href="../paginas/204-builds-30.html#build-feros">30</a>
		<a href="../paginas/203-builds.html#build-kabuki">25</a><a href="../">Volver</a>`
};

describe('Guía de bolsillo: lectura de la guía', () => {
	it('lee las secciones del menú y las páginas de cada una', async () => {
		const index = await readPocketGuideIndex(async path => html(SITE[path]));
		expect(index.sections.map(({ title }) => title)).toEqual(['Búsquedas', 'Entrenamientos sugeridos', 'Forma etérea']);
		expect(index.pages).toEqual([
			{ title: 'Clínica', path: 'paginas/080-clinica.html', section: 'Búsquedas', sub: false },
			{ title: 'Diccionario', path: 'paginas/084-diccionario.html', section: 'Búsquedas', sub: true },
			{
				title: 'Entrenamientos sugeridos nivel 25',
				path: 'paginas/203-builds.html',
				section: 'Entrenamientos sugeridos',
				sub: false
			},
			{
				title: 'Entrenamientos sugeridos nivel 30',
				path: 'paginas/204-builds-30.html',
				section: 'Entrenamientos sugeridos',
				sub: false
			},
			{ title: 'Forma etérea', path: 'paginas/140-forma-eterea.html', section: 'Forma etérea', sub: false }
		]);
	});

	it('descarta enlaces que podrían sacar al jugador de la guía', () => {
		for (const href of [
			'https://otro.sitio/paginas/x.html',
			'//otro.sitio/paginas/x.html',
			'javascript:alert(1)',
			'../secreto.html',
			'paginas/../../x.html',
			'assets/dl77-datos.js',
			''
		]) {
			expect(pocketGuidePath(href), href).toBeNull();
		}
		expect(pocketGuidePath('../mapas/07-dinovilla.html', 'secciones/mapas.html')).toBe('mapas/07-dinovilla.html');
		expect(pocketGuidePath('/paginas/080-clinica')).toBe('paginas/080-clinica.html');
		const section = { title: 'X', path: 'secciones/x.html' };
		expect(parsePocketGuideSection(html('<a class="item" href="javascript:alert(1)">Malo</a>'), section)).toEqual([]);
	});

	it('lee las rutas del mapa del sitio, sin la portada', () => {
		const xml = `<urlset><url><loc>${POCKET_GUIDE_ORIGIN}</loc></url>
			<url><loc>${POCKET_GUIDE_ORIGIN}mapas/07-dinovilla.html</loc></url>
			<url><loc>https://otro.sitio/mapas/x.html</loc></url></urlset>`;
		expect(parsePocketGuideSitemap(xml)).toEqual(['mapas/07-dinovilla.html']);
	});
});

describe('Guía de bolsillo: copia del juego', () => {
	it('trae toda la guía y siempre apunta a ella', () => {
		expect(new Set(pages.map(entry => entry.path)).size).toBeGreaterThanOrEqual(200);
		expect(sections.length).toBeGreaterThanOrEqual(20);
		for (const { path } of [...pages, ...sections]) {
			expect(pocketGuidePath(path), path).toBe(path);
			expect(pocketGuideUrl(path).startsWith(POCKET_GUIDE_ORIGIN)).toBe(true);
		}
	});

	it('tiene páginas en todas sus secciones, y las destacadas existen', () => {
		for (const { title } of sections) {
			expect(searchPocketGuide(pages, '', title).length, title).toBeGreaterThan(0);
		}
		for (const paths of [POCKET_GUIDE_START, POCKET_GUIDE_POPULAR, [POCKET_GUIDE_NEWS]]) {
			expect(pocketGuidePages(pages, paths).map(entry => entry.path)).toEqual(paths);
		}
	});
});

describe('Guía de bolsillo: índice al día', () => {
	afterEach(() => vi.unstubAllGlobals());

	const sitemap = (paths: string[]) =>
		paths.map(path => `<url><loc>${POCKET_GUIDE_ORIGIN}${path}</loc></url>`).join('');
	const copyPaths = [...new Set(pages.map(entry => entry.path))];

	/** Responde como la guía y devuelve las rutas pedidas. */
	function serve(site: Record<string, string>) {
		const asked: string[] = [];
		vi.stubGlobal('fetch', async (url: string) => {
			const path = url.slice(POCKET_GUIDE_ORIGIN.length);
			asked.push(path);
			return path in site ? new Response(site[path]) : new Response('', { status: 404 });
		});
		return asked;
	}

	it('sin páginas nuevas, solo pide el mapa del sitio', async () => {
		const asked = serve({ 'sitemap.xml': sitemap([...copyPaths, 'secciones/laberintos.html']) });
		expect(await loadPocketGuideIndex()).toEqual({ ...POCKET_GUIDE_SNAPSHOT, live: true });
		expect(asked).toEqual(['sitemap.xml']);
	});

	it('con una página nueva, lee las secciones y la encuentra', async () => {
		const items = copyPaths
			.filter(path => path !== POCKET_GUIDE_NEWS)
			.map(path => `<a class="item" href="../${path}">${path}</a>`);
		serve({
			'sitemap.xml': sitemap([...copyPaths, 'paginas/300-torre-nueva.html']),
			'': '<nav class="menu-panel"><a href="secciones/zonas.html">Zonas</a></nav>',
			'secciones/zonas.html': `${items.join('')}<a class="item" href="../paginas/300-torre-nueva.html">Torre nueva</a>`
		});
		const index = await loadPocketGuideIndex();
		expect(index.live).toBe(true);
		expect(index.sections.map(({ title }) => title)).toEqual(['Zonas']);
		expect(searchPocketGuide(index.pages, 'torre nueva')[0]?.path).toBe('paginas/300-torre-nueva.html');
		// Lo que ninguna sección enlaza se conserva de la copia.
		expect(index.pages.find(entry => entry.path === POCKET_GUIDE_NEWS)?.section).toBe(POCKET_GUIDE_UNLISTED);
	});

	it('quita las páginas que la guía ya no tiene', async () => {
		const removed = 'paginas/080-clinica.html';
		serve({ 'sitemap.xml': sitemap(copyPaths.filter(path => path !== removed)) });
		const index = await loadPocketGuideIndex();
		expect(index.pages.some(entry => entry.path === removed)).toBe(false);
		expect(index.pages.length).toBeGreaterThan(200);
	});

	it('si la guía falla a medias o no responde, queda la copia', async () => {
		serve({ 'sitemap.xml': sitemap([...copyPaths, 'paginas/300-torre-nueva.html']) });
		expect(await loadPocketGuideIndex()).toEqual({ ...POCKET_GUIDE_SNAPSHOT, live: true });
		// Una página que no existe responde con la portada, no con un error.
		serve({ 'sitemap.xml': '<!DOCTYPE html><title>Portada</title>' });
		expect(await loadPocketGuideIndex()).toEqual({ ...POCKET_GUIDE_SNAPSHOT, live: false });
		vi.stubGlobal('fetch', async () => {
			throw new TypeError('bloqueado');
		});
		expect(await loadPocketGuideIndex()).toEqual({ ...POCKET_GUIDE_SNAPSHOT, live: false });
	});
});

describe('Guía de bolsillo: búsqueda', () => {
	it('encuentra sin tildes ni mayúsculas y pone primero el título exacto', () => {
		expect(normalizeGuideText('  Clínica ¿Qué?  ')).toBe('clinica que');
		expect(searchPocketGuide(pages, 'CLINICA')[0]?.title).toBe('Clínica');
	});

	it('encuentra páginas que la copia anterior no tenía', () => {
		for (const [query, path] of [
			['torre sombra', 'paginas/213-mundo-sombra-torre.html'],
			['huevo kabuki', 'paginas/220-yakuzi-huevo-kabuki.html'],
			['sugeridos nivel 60', 'paginas/209-builds-sugeridas-titi-60.html']
		]) {
			expect(searchPocketGuide(pages, query)[0]?.path, query).toBe(path);
		}
	});

	it('no repite una página que está en varias secciones, y cada sección la conserva', () => {
		const found = searchPocketGuide(pages, 'gulom').map(entry => entry.path);
		expect(new Set(found).size).toBe(found.length);
		for (const section of ['Personajes', 'Misiones']) {
			expect(searchPocketGuide(pages, 'gulom', section).length, section).toBe(1);
		}
		expect(searchPocketGuide(pages, '   ')).toEqual([]);
	});
});

describe('Guía de bolsillo: tu Dino está aquí', () => {
	it('sugiere la página del lugar y el mapa de su zona', () => {
		const found = pocketGuidePagesForPlace(pages, 'clinik', MapZone.DINOWEST);
		expect(found.map(entry => entry.path)).toEqual(['paginas/080-clinica.html', 'mapas/08-oeste-de-dinovilla.html']);
	});

	it('sin página propia, solo el mapa; sin lugar, nada', () => {
		const found = pocketGuidePagesForPlace(pages, 'scross', MapZone.STEPPE);
		expect(found.map(entry => entry.path)).toEqual(['mapas/13-estepas.html']);
		expect(pocketGuidePagesForPlace(pages, undefined, undefined)).toEqual([]);
	});
});

describe('Guía de bolsillo: textos', () => {
	it('tiene los mismos textos en los cuatro idiomas', () => {
		const keys = Object.keys(es.pocketGuide).sort();
		for (const locale of [fr, en, de]) {
			expect(Object.keys(locale.pocketGuide).sort()).toEqual(keys);
		}
	});
});
