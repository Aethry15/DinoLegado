#!/usr/bin/env node
/**
 * Candado de las búsquedas terminadas (Nimbao y Caushemesh).
 *
 * Cada búsqueda guarda en su archivo de bloqueo la huella SHA-256 de sus archivos y de sus
 * textos, y este script avisa si algo cambia sin haberlo desbloqueado antes.
 *
 * Uso:
 *   node scripts/bloqueo-busquedas.mjs comprobar                 comprueba todas (lo usa la prueba de core)
 *   node scripts/bloqueo-busquedas.mjs comprobar --preparados    solo si el commit toca alguna (gancho pre-commit)
 *   node scripts/bloqueo-busquedas.mjs desbloquear <búsqueda>    acepta los cambios: confirmar DOS veces y el motivo
 *
 * Búsquedas: nimbao, caush. Ver BUSQUEDAS-BLOQUEADAS.md.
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

/** El propio candado: va en todas las búsquedas para que nadie lo quite sin desbloquear. */
const MECANISMO = [
	'scripts/bloqueo-busquedas.mjs',
	'.husky/pre-commit',
	'packages/core/test/unit/busquedasBloqueadas.test.ts',
	'BUSQUEDAS-BLOQUEADAS.md'
];

const IDIOMAS = ['ES', 'FR', 'EN', 'DE'];
const RUTA_IDIOMAS = 'app/client/src/i18n/locales';

export const BUSQUEDAS = {
	nimbao: {
		nombre: 'Nimbao',
		palabra: 'NIMBAO',
		archivo: 'nimbao.bloqueo.json',
		protegidos: [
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
			'app/server/test/integration/grizorg-second-phase.test.ts'
		],
		textos: ['npc.nimbao', 'npc.venerable', 'sneak', 'scenarios.nimbao', 'scenarios.nimba2']
	},
	caush: {
		nombre: 'Caushemesh',
		palabra: 'CAUSHEMESH',
		archivo: 'caush.bloqueo.json',
		protegidos: [
			// Historia, misiones de las amazonas, Coloso y Roca
			'packages/core/src/models/dialogs/data/caush.dialog.ts',
			'packages/core/src/models/missions/data/amazon.missions.ts',
			'packages/core/src/models/scenarios/data/caushScenario.ts',
			'packages/core/src/models/scenarios/data/caushColossus.ts',
			'packages/core/src/models/place/caushRock.ts',
			'app/server/src/Dinoz/Controller/caushUnion.controller.ts',
			'app/server/src/Scenario/Service/caushColossus.service.ts',
			// Retratos originales
			/^app\/client\/public\/swf\/(agathe|belius|boulo|cassandre|chrysanthe|lechton|mandragore|oldbot|sofia|taurus)\.swf$/,
			// Imágenes de lugares, mapa, logros, recompensas y objetos
			/^app\/client\/src\/assets\/place\/(cacrop|ccrane|cextra|cgrav|cporte|cpuits|cpyra1|cpyra2|ctecno|scaush)\.webp$/,
			/^app\/client\/src\/assets\/map\/map\/zone_caush[^/]*$/,
			/^app\/client\/src\/assets\/achievements\/(belius|caush|taurus)\.webp$/,
			/^app\/client\/src\/assets\/epicRewards\/collec_(belius|caush|taurus)\.webp$/,
			'app/client/src/assets/ingredients/spore_etheral.webp',
			'app/client/src/assets/item/item_amazon.webp',
			'app/client/src/assets/design/mandragore.webp',
			// Pruebas que protegen su comportamiento
			'packages/core/test/unit/caushBelius.test.ts',
			'packages/core/test/unit/caushColossus.test.ts',
			'packages/core/test/unit/caushemeshGathers.test.ts',
			'packages/core/test/unit/caushKingFogCondition.test.ts',
			'packages/core/test/unit/caushMandragore.test.ts',
			'packages/core/test/unit/caushRock.test.ts',
			'app/server/test/integration/caush-door-test-account.test.ts'
		],
		textos: [
			'npc.caush',
			'npc.amazon',
			'missions.amazon',
			'scenarios.caush',
			'notifications.sofiaEther',
			'toast.caushUnionStopped',
			'toast.caushDoorEntered',
			'items.name.amazon',
			'items.description.amazon',
			...['scaush', 'cacrop', 'ccrane', 'cextra', 'cgrav', 'cporte', 'cpuits', 'cpyra1', 'cpyra2', 'ctecno'].flatMap(
				p => [`place.name.${p}`, `place.description.${p}`]
			),
			...['taurus', 'belius', 'caush'].flatMap(r => [`rewards.name.${r}`, `rewards.description.${r}`]),
			...['taurus', 'mandra', 'sofia', 'belius'].map(m => `fight.monster.${m}`)
		]
	}
};

const BINARIOS = /\.(png|webp|jpe?g|gif|swf|mp3|ogg|wav)$/i;

const protegidosDe = id => [...BUSQUEDAS[id].protegidos, ...MECANISMO];
const coincide = (patron, ruta) =>
	typeof patron === 'string' ? (patron.endsWith('/') ? ruta.startsWith(patron) : ruta === patron) : patron.test(ruta);
const protegidoEn = (id, ruta) => protegidosDe(id).some(p => coincide(p, ruta));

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

const subarbol = (objeto, ruta) =>
	ruta.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), objeto);

let idiomasCache;
const idiomas = () =>
	(idiomasCache ??= Object.fromEntries(
		IDIOMAS.map(l => [
			l,
			JSON.parse(readFileSync(resolve(RAIZ, RUTA_IDIOMAS, `${l}.json`), 'utf8').replace(/^\uFEFF/, ''))
		])
	));

export const huellasActuales = id => {
	const rutas = git(['ls-files', '-z'])
		.split('\0')
		.filter(Boolean)
		.filter(ruta => protegidoEn(id, ruta) && existsSync(resolve(RAIZ, ruta)))
		.sort();
	const archivos = Object.fromEntries(rutas.map(ruta => [ruta, huellaArchivo(ruta)]));
	const textos = {};
	for (const idioma of IDIOMAS) {
		for (const clave of BUSQUEDAS[id].textos) {
			const valor = subarbol(idiomas()[idioma], clave);
			textos[`${idioma}:${clave}`] = valor === undefined ? null : sha(JSON.stringify(valor));
		}
	}
	return { archivos, textos };
};

const leerBloqueo = id => JSON.parse(readFileSync(resolve(RAIZ, BUSQUEDAS[id].archivo), 'utf8'));

/** Diferencias entre el bloqueo de una búsqueda y el estado actual (vacía si todo está igual). */
export const comprobarBloqueo = id => {
	const bloqueo = leerBloqueo(id);
	const actual = huellasActuales(id);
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

const aviso = (id, cambios) => {
	const { nombre } = BUSQUEDAS[id];
	return [
		'',
		`  🔒 ${nombre.toUpperCase()} ESTÁ BLOQUEADO`,
		'',
		`  La búsqueda de ${nombre} está terminada y probada. Estos cambios la tocan:`,
		'',
		...cambios.map(c => `    ${c}`)
	];
};

const ayuda = id => [
	'',
	'  Si el cambio es a propósito, desbloquéalo (pide confirmar dos veces y el motivo):',
	'',
	`      node scripts/bloqueo-busquedas.mjs desbloquear ${id}`,
	'',
	`  y añade ${BUSQUEDAS[id].archivo} al mismo commit.`,
	'  Si no querías tocar esta búsqueda, deshaz esos cambios.',
	'  Más información: BUSQUEDAS-BLOQUEADAS.md',
	''
];

const comprobar = soloPreparados => {
	const ids = Object.keys(BUSQUEDAS);
	let revisar = ids;
	if (soloPreparados) {
		const preparados = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);
		const tocaIdiomas = preparados.some(r => r.startsWith(`${RUTA_IDIOMAS}/`));
		revisar = ids.filter(id => tocaIdiomas || preparados.some(r => protegidoEn(id, r) || r === BUSQUEDAS[id].archivo));
	}
	let fallo = 0;
	for (const id of revisar) {
		const cambios = comprobarBloqueo(id);
		if (!cambios.length) continue;
		console.error([...aviso(id, cambios), ...ayuda(id)].join('\n'));
		fallo = 1;
	}
	return fallo;
};

const desbloquear = async id => {
	if (!BUSQUEDAS[id]) {
		console.error(`Indica la búsqueda: ${Object.keys(BUSQUEDAS).join(', ')}`);
		return 2;
	}
	const { nombre, palabra, archivo } = BUSQUEDAS[id];
	const cambios = comprobarBloqueo(id);
	if (!cambios.length) {
		console.log(`${nombre} no tiene cambios: no hay nada que desbloquear.`);
		return 0;
	}
	if (!process.stdin.isTTY) {
		console.error(
			`El desbloqueo de ${nombre} lo tiene que hacer una persona en una terminal (no se acepta entrada automática).`
		);
		return 1;
	}
	console.log([...aviso(id, cambios), ''].join('\n'));
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const uno = (await rl.question(`  1.ª confirmación: ¿Quieres modificar ${nombre}? Escribe SI: `))
			.trim()
			.toUpperCase();
		if (uno !== 'SI' && uno !== 'SÍ') return cancelar(nombre);
		const dos = (await rl.question(`  2.ª confirmación: Escribe ${palabra} para aceptar estos cambios: `))
			.trim()
			.toUpperCase();
		if (dos !== palabra) return cancelar(nombre);
		const motivo = (await rl.question('  Motivo del cambio (obligatorio): ')).trim();
		if (!motivo) return cancelar(nombre);
		let autor = '';
		try {
			autor = git(['config', 'user.name']).trim();
		} catch {
			autor = '';
		}
		const bloqueo = leerBloqueo(id);
		const actual = huellasActuales(id);
		bloqueo.archivos = actual.archivos;
		bloqueo.textos = actual.textos;
		bloqueo.historial = [...(bloqueo.historial ?? []), { fecha: new Date().toISOString(), autor, motivo, cambios }];
		writeFileSync(resolve(RAIZ, archivo), `${JSON.stringify(bloqueo, null, '\t')}\n`);
		console.log(`\n  ✔ Cambios aceptados. Añade ${archivo} al commit.\n`);
		return 0;
	} finally {
		rl.close();
	}
};

const cancelar = nombre => {
	console.log(`\n  Cancelado: ${nombre} sigue bloqueado.\n`);
	return 1;
};

/** Solo para crear el bloqueo de una búsqueda la primera vez. */
const crear = id => {
	if (!BUSQUEDAS[id]) {
		console.error(`Indica la búsqueda: ${Object.keys(BUSQUEDAS).join(', ')}`);
		return 2;
	}
	const { nombre, archivo } = BUSQUEDAS[id];
	if (existsSync(resolve(RAIZ, archivo))) {
		console.error(`El bloqueo de ${nombre} ya existe. Para aceptar cambios usa «desbloquear ${id}».`);
		return 1;
	}
	const actual = huellasActuales(id);
	const bloqueo = {
		aviso: `${nombre} está terminado y bloqueado. No edites este archivo a mano: usa «node scripts/bloqueo-busquedas.mjs desbloquear ${id}». Ver BUSQUEDAS-BLOQUEADAS.md.`,
		...actual,
		historial: [
			{ fecha: new Date().toISOString(), autor: 'bloqueo inicial', motivo: `${nombre} completo y probado`, cambios: [] }
		]
	};
	writeFileSync(resolve(RAIZ, archivo), `${JSON.stringify(bloqueo, null, '\t')}\n`);
	console.log(
		`Bloqueo de ${nombre} creado: ${Object.keys(actual.archivos).length} archivos y ${Object.keys(actual.textos).length} textos.`
	);
	return 0;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [orden, opcion] = process.argv.slice(2);
	const acciones = {
		comprobar: () => comprobar(opcion === '--preparados'),
		desbloquear: () => desbloquear(opcion),
		crear: () => crear(opcion)
	};
	if (!acciones[orden]) {
		console.error('Uso: node scripts/bloqueo-busquedas.mjs comprobar [--preparados] | desbloquear <nimbao|caush>');
		process.exit(2);
	}
	process.exit(await acciones[orden]());
}
