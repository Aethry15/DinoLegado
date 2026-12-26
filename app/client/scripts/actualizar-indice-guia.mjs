// Copia al juego el índice de la guía de fans (dinolegado.pages.dev): títulos, rutas y secciones.
// Se lee de lo que la guía publica a la vista; las páginas se siguen abriendo desde la web.
// Uso: pnpm --filter @dinorpg/client guia:indice
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { JSDOM } from 'jsdom';

import {
	parsePocketGuideSitemap,
	POCKET_GUIDE_ORIGIN,
	POCKET_GUIDE_SITEMAP,
	POCKET_GUIDE_UNLISTED,
	readPocketGuideIndex
} from '../src/components/pocketGuide/pocketGuideSource.ts';

const DESTINO = fileURLToPath(new URL('../src/components/pocketGuide/pocketGuideSnapshot.json', import.meta.url));

const leer = async ruta => {
	const respuesta = await fetch(new URL(ruta, POCKET_GUIDE_ORIGIN), {
		headers: { 'User-Agent': 'DinoLegado-indice-guia' }
	});
	if (!respuesta.ok) throw new Error(`La guía respondió ${respuesta.status} en «${ruta}»`);
	return respuesta.text();
};
const documento = async ruta => new JSDOM(await leer(ruta)).window.document;

const [mapa, { sections, pages }] = await Promise.all([leer(POCKET_GUIDE_SITEMAP), readPocketGuideIndex(documento)]);

// El título de una página que ninguna sección enlaza sale de la propia página.
const enlazadas = new Set(pages.map(({ path }) => path));
const sueltas = await Promise.all(
	parsePocketGuideSitemap(mapa)
		.filter(ruta => !ruta.startsWith('secciones/') && !enlazadas.has(ruta))
		.map(async path => {
			const title = (await documento(path)).querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim();
			if (!title) throw new Error(`Página sin título: ${path}`);
			return { title, path, section: POCKET_GUIDE_UNLISTED, sub: false };
		})
);

const total = enlazadas.size + sueltas.length;
if (sections.length < 10 || total < 150) {
	throw new Error(`Índice sospechoso: ${sections.length} secciones y ${total} páginas`);
}
await writeFile(DESTINO, `${JSON.stringify({ sections, pages: [...pages, ...sueltas] }, null, '\t')}\n`, 'utf8');
console.log(`Índice de la guía actualizado: ${sections.length} secciones y ${total} páginas`);
if (sueltas.length) console.log(`Sin sección: ${sueltas.map(({ title }) => title).join(' | ')}`);
