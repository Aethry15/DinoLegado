import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { describe, expect, it } from 'vitest';

import {
	normalizeGuideText,
	parsePocketGuideIndex,
	POCKET_GUIDE_ORIGIN,
	POCKET_GUIDE_POPULAR,
	POCKET_GUIDE_SNAPSHOT,
	pocketGuidePagesForPlace,
	pocketGuidePopular,
	pocketGuideUrl,
	searchPocketGuide
} from '../../src/components/pocketGuide/pocketGuideIndex';
import de from '../../src/i18n/locales/DE.json';
import en from '../../src/i18n/locales/EN.json';
import es from '../../src/i18n/locales/ES.json';
import fr from '../../src/i18n/locales/FR.json';

describe('Guía de bolsillo: índice', () => {
	it('lee el índice tal como lo publica la guía', () => {
		const text =
			'/* comentario */\nwindow.DL77_DATOS=[{"t": "Clínica", "h": "paginas/080-clinica.html", "s": "Búsquedas"},' +
			'{"t": ">↳ Diccionario", "h": "paginas/084-diccionario.html", "s": "Búsquedas"}];';
		expect(parsePocketGuideIndex(text)).toEqual([
			{ title: 'Clínica', path: 'paginas/080-clinica.html', section: 'Búsquedas', sub: false },
			{ title: 'Diccionario', path: 'paginas/084-diccionario.html', section: 'Búsquedas', sub: true }
		]);
	});

	it('descarta rutas que podrían sacar al jugador de la guía', () => {
		const text = JSON.stringify([
			{ t: 'Malo', h: 'https://otro.sitio/x.html', s: 'X' },
			{ t: 'Script', h: 'javascript:alert(1)', s: 'X' },
			{ t: 'Subir', h: '../secreto.html', s: 'X' },
			{ t: 'Bueno', h: 'mapas/07-dinovilla.html', s: 'Mapas' }
		]);
		expect(parsePocketGuideIndex(text).map(entry => entry.title)).toEqual(['Bueno']);
		expect(parsePocketGuideIndex('esto no es un índice')).toEqual([]);
	});

	it('la copia del juego trae toda la guía y siempre apunta a la guía', () => {
		expect(POCKET_GUIDE_SNAPSHOT.length).toBeGreaterThanOrEqual(150);
		for (const entry of POCKET_GUIDE_SNAPSHOT) {
			expect(pocketGuideUrl(entry.path).startsWith(POCKET_GUIDE_ORIGIN)).toBe(true);
		}
		expect(pocketGuidePopular(POCKET_GUIDE_SNAPSHOT).map(entry => entry.path)).toEqual(POCKET_GUIDE_POPULAR);
	});
});

describe('Guía de bolsillo: búsqueda', () => {
	it('encuentra sin tildes ni mayúsculas y pone primero el título exacto', () => {
		expect(normalizeGuideText('  Clínica ¿Qué?  ')).toBe('clinica que');
		const results = searchPocketGuide(POCKET_GUIDE_SNAPSHOT, 'CLINICA');
		expect(results[0]?.title).toBe('Clínica');
	});

	it('combina palabras y filtra por sección', () => {
		const results = searchPocketGuide(POCKET_GUIDE_SNAPSHOT, 'entrenamiento wanwan');
		expect(results.map(entry => entry.title)).toContain('Entrenamiento de Wanwan a nivel 50');
		const maps = searchPocketGuide(POCKET_GUIDE_SNAPSHOT, '', 'Mapas');
		expect(maps.length).toBeGreaterThan(5);
		expect(maps.every(entry => entry.section === 'Mapas')).toBe(true);
		expect(searchPocketGuide(POCKET_GUIDE_SNAPSHOT, '   ')).toEqual([]);
	});
});

describe('Guía de bolsillo: tu Dino está aquí', () => {
	it('sugiere la página del lugar y el mapa de su zona', () => {
		const pages = pocketGuidePagesForPlace(POCKET_GUIDE_SNAPSHOT, 'clinik', MapZone.DINOWEST);
		expect(pages.map(entry => entry.path)).toEqual(['paginas/080-clinica.html', 'mapas/08-oeste-de-dinovilla.html']);
	});

	it('sin página propia, solo el mapa; sin lugar, nada', () => {
		const pages = pocketGuidePagesForPlace(POCKET_GUIDE_SNAPSHOT, 'scross', MapZone.STEPPE);
		expect(pages.map(entry => entry.path)).toEqual(['mapas/13-estepas.html']);
		expect(pocketGuidePagesForPlace(POCKET_GUIDE_SNAPSHOT, undefined, undefined)).toEqual([]);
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
