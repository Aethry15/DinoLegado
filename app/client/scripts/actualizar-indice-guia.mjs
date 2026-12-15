// Copia el índice del buscador de la guía de fans (dinolegado.pages.dev) al juego.
// Solo títulos, rutas y secciones: las páginas se siguen leyendo desde la web.
// Uso: pnpm --filter @dinorpg/client guia:indice
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ORIGEN = 'https://dinolegado.pages.dev/';
const DESTINO = fileURLToPath(new URL('../src/components/pocketGuide/pocketGuideSnapshot.json', import.meta.url));
const RUTA_VALIDA = /^[a-z0-9][a-z0-9\-/]*\.html$/;

const respuesta = await fetch(new URL('assets/dl77-datos.js', ORIGEN), {
	headers: { 'User-Agent': 'DinoLegado-indice-guia' }
});
if (!respuesta.ok) {
	throw new Error(`La guía respondió ${respuesta.status}`);
}
const texto = await respuesta.text();
const inicio = texto.indexOf('[');
const fin = texto.lastIndexOf(']');
const datos = JSON.parse(texto.slice(inicio, fin + 1));
const entradas = datos
	.filter(d => typeof d?.t === 'string' && typeof d?.s === 'string' && RUTA_VALIDA.test(d?.h ?? ''))
	.map(d => ({ t: d.t, h: d.h, s: d.s }));
if (entradas.length < 50) {
	throw new Error(`Índice sospechoso: solo ${entradas.length} páginas`);
}
await writeFile(DESTINO, `${JSON.stringify(entradas, null, '\t')}\n`, 'utf8');
console.log(`Índice de la guía actualizado: ${entradas.length} páginas`);
