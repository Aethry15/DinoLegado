#!/usr/bin/env node
/**
 * Candado de Nimbao.
 *
 * La búsqueda de Nimbao (nimbao + nimba2 + infiltraciones) está terminada y probada.
 * Este script guarda la huella SHA-256 de sus archivos y de sus textos en
 * `nimbao.bloqueo.json`, y avisa si algo cambia sin haberlo desbloqueado antes.
 *
 * Uso:
 *   node scripts/nimbao-bloqueo.mjs comprobar               comprueba todo (lo usa la prueba de core)
 *   node scripts/nimbao-bloqueo.mjs comprobar --preparados  solo si el commit toca Nimbao (gancho pre-commit)
 *   node scripts/nimbao-bloqueo.mjs desbloquear             acepta los cambios: pide confirmar DOS veces y el motivo
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ARCHIVO_BLOQUEO = 'nimbao.bloqueo.json';

/** Archivos y carpetas de Nimbao (rutas de Git, con «/»). */
const PROTEGIDOS = [
	// Historia y diálogos
	'packages/core/src/models/dialogs/data/nimbao.dialog.ts',
	'packages/core/src/models/dialogs/data/nimba2.dialog.ts',
	'packages/core/src/models/dialogs/data/venerable.dialog.ts',
	'packages/core/src/models/scenarios/data/nimbaoScenario.ts',
	// Infiltraciones (niveles 1–11)
	'packages/core/src/models/sneak/',
	'app/server/src/Sneak/',
	'app/client/src/pages/SneakPage.vue',
	'app/client/src/services/sneak.service.ts',
	// Imágenes
	'app/client/public/img/sneak/',
	/^app\/client\/public\/img\/pnj\/(grizorg|morg)[^/]*$/,
	/^app\/client\/src\/assets\/map\/map\/zone_nimbao[^/]*$/,
	// Pruebas que protegen su comportamiento
	'packages/core/test/unit/nimbaoMorgAmbush.test.ts',
	'packages/core/test/unit/nimbaoWildMonsters.test.ts',
	'packages/core/test/unit/sneak.test.ts',
	'app/server/test/unit/nimbaoMorgFight.test.ts',
	'app/server/test/unit/grizorgAllies.test.ts',
	'app/server/test/unit/sneakFightAtomicity.test.ts',
	'app/server/test/integration/grizorg-second-phase.test.ts',
	// El propio candado
	'scripts/nimbao-bloqueo.mjs',
	'.husky/pre-commit',
	'packages/core/test/unit/nimbaoBloqueo.test.ts',
	'NIMBAO-BLOQUEADO.md'
];

/** Textos de Nimbao dentro de los archivos de idioma (se compara el contenido, no el formato). */
const IDIOMAS = ['ES', 'FR', 'EN', 'DE'];
const RUTA_IDIOMAS = 'app/client/src/i18n/locales';
const TEXTOS = ['npc.nimbao', 'npc.venerable', 'sneak', 'scenarios.nimbao', 'scenarios.nimba2'];

const BINARIOS = /\.(png|webp|jpe?g|gif|swf|mp3|ogg|wav)$/i;

const protegido = ruta =>
	PROTEGIDOS.some(p => (typeof p === 'string' ? (p.endsWith('/') ? ruta.startsWith(p) : ruta === p) : p.test(ruta)));

const sha = datos => createHash('sha256').update(datos).digest('hex');

/** Huella estable entre Windows y Linux: en texto se ignoran los finales de línea y el BOM. */
const huellaArchivo = ruta => {
	const datos = readFileSync(resolve(RAIZ, ruta));
	if (BINARIOS.test(ruta)) return sha(datos);
	return sha(
		datos
			.toString('utf8')
			.replace(/^\uFEFF/, '')
			.replace(/\r\n/g, '\n')
	);
};

const git = args => execFileSync('git', args, { cwd: RAIZ, encoding: 'utf8' });

const archivosProtegidos = () =>
	git(['ls-files', '-z'])
		.split('\0')
		.filter(Boolean)
		.filter(protegido)
		.filter(ruta => existsSync(resolve(RAIZ, ruta)))
		.sort();

const subarbol = (objeto, ruta) =>
	ruta.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), objeto);

export const huellasActuales = () => {
	const archivos = {};
	for (const ruta of archivosProtegidos()) archivos[ruta] = huellaArchivo(ruta);
	const textos = {};
	for (const idioma of IDIOMAS) {
		const json = JSON.parse(readFileSync(resolve(RAIZ, RUTA_IDIOMAS, `${idioma}.json`), 'utf8').replace(/^\uFEFF/, ''));
		for (const clave of TEXTOS) {
			const valor = subarbol(json, clave);
			textos[`${idioma}:${clave}`] = valor === undefined ? null : sha(JSON.stringify(valor));
		}
	}
	return { archivos, textos };
};

const leerBloqueo = () => JSON.parse(readFileSync(resolve(RAIZ, ARCHIVO_BLOQUEO), 'utf8'));

/** Devuelve la lista de diferencias entre el bloqueo y el estado actual (vacía si todo está igual). */
export const comprobarBloqueo = () => {
	const bloqueo = leerBloqueo();
	const actual = huellasActuales();
	const cambios = [];
	for (const grupo of ['archivos', 'textos']) {
		const antes = bloqueo[grupo] ?? {};
		const ahora = actual[grupo];
		for (const clave of new Set([...Object.keys(antes), ...Object.keys(ahora)])) {
			if (!(clave in ahora)) cambios.push(`borrado:    ${clave}`);
			else if (!(clave in antes)) cambios.push(`nuevo:      ${clave}`);
			else if (antes[clave] !== ahora[clave]) cambios.push(`modificado: ${clave}`);
		}
	}
	return cambios.sort();
};

export const AVISO = [
	'',
	'  🔒 NIMBAO ESTÁ BLOQUEADO',
	'',
	'  La búsqueda de Nimbao está terminada y probada. Estos cambios la tocan:',
	''
];

const AYUDA = [
	'',
	'  Si el cambio es a propósito, desbloquéalo (pide confirmar dos veces y el motivo):',
	'',
	'      node scripts/nimbao-bloqueo.mjs desbloquear',
	'',
	'  y añade nimbao.bloqueo.json al mismo commit.',
	'  Si no querías tocar Nimbao, deshaz esos cambios.',
	'  Más información: NIMBAO-BLOQUEADO.md',
	''
];

const comprobar = soloPreparados => {
	if (soloPreparados) {
		const preparados = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);
		const tocaNimbao = preparados.some(r => protegido(r) || r.startsWith(`${RUTA_IDIOMAS}/`) || r === ARCHIVO_BLOQUEO);
		if (!tocaNimbao) return 0;
	}
	const cambios = comprobarBloqueo();
	if (!cambios.length) return 0;
	console.error([...AVISO, ...cambios.map(c => `    ${c}`), ...AYUDA].join('\n'));
	return 1;
};

const desbloquear = async () => {
	const cambios = comprobarBloqueo();
	if (!cambios.length) {
		console.log('Nimbao no tiene cambios: no hay nada que desbloquear.');
		return 0;
	}
	if (!process.stdin.isTTY) {
		console.error(
			'El desbloqueo de Nimbao lo tiene que hacer una persona en una terminal (no se acepta entrada automática).'
		);
		return 1;
	}
	console.log([...AVISO, ...cambios.map(c => `    ${c}`), ''].join('\n'));
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const uno = await rl.question('  1.ª confirmación: ¿Quieres modificar Nimbao? Escribe SI: ');
		if (uno.trim().toUpperCase() !== 'SI' && uno.trim().toUpperCase() !== 'SÍ') return cancelar();
		const dos = await rl.question('  2.ª confirmación: Escribe NIMBAO para aceptar estos cambios: ');
		if (dos.trim().toUpperCase() !== 'NIMBAO') return cancelar();
		const motivo = (await rl.question('  Motivo del cambio (obligatorio): ')).trim();
		if (!motivo) return cancelar();
		let autor = '';
		try {
			autor = git(['config', 'user.name']).trim();
		} catch {
			autor = '';
		}
		const bloqueo = leerBloqueo();
		const actual = huellasActuales();
		bloqueo.archivos = actual.archivos;
		bloqueo.textos = actual.textos;
		bloqueo.historial = [...(bloqueo.historial ?? []), { fecha: new Date().toISOString(), autor, motivo, cambios }];
		writeFileSync(resolve(RAIZ, ARCHIVO_BLOQUEO), `${JSON.stringify(bloqueo, null, '\t')}\n`);
		console.log('\n  ✔ Cambios aceptados. Añade nimbao.bloqueo.json al commit.\n');
		return 0;
	} finally {
		rl.close();
	}
};

const cancelar = () => {
	console.log('\n  Cancelado: Nimbao sigue bloqueado.\n');
	return 1;
};

/** Solo para crear el bloqueo la primera vez. */
const crear = () => {
	if (existsSync(resolve(RAIZ, ARCHIVO_BLOQUEO))) {
		console.error('El bloqueo ya existe. Para aceptar cambios usa «desbloquear».');
		return 1;
	}
	const actual = huellasActuales();
	const bloqueo = {
		aviso:
			'Nimbao está terminado y bloqueado. No edites este archivo a mano: usa «node scripts/nimbao-bloqueo.mjs desbloquear». Ver NIMBAO-BLOQUEADO.md.',
		...actual,
		historial: [
			{ fecha: new Date().toISOString(), autor: 'bloqueo inicial', motivo: 'Nimbao completo y probado', cambios: [] }
		]
	};
	writeFileSync(resolve(RAIZ, ARCHIVO_BLOQUEO), `${JSON.stringify(bloqueo, null, '\t')}\n`);
	console.log(
		`Bloqueo creado: ${Object.keys(actual.archivos).length} archivos y ${Object.keys(actual.textos).length} grupos de textos.`
	);
	return 0;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [orden, opcion] = process.argv.slice(2);
	const acciones = {
		comprobar: () => comprobar(opcion === '--preparados'),
		desbloquear,
		crear
	};
	if (!acciones[orden]) {
		console.error('Uso: node scripts/nimbao-bloqueo.mjs comprobar [--preparados] | desbloquear');
		process.exit(2);
	}
	process.exit(await acciones[orden]());
}
