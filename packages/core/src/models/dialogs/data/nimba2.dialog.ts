import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { Ingredient, ingredientList } from '../../ingredients/ingredientList.js';
import { Item, itemList } from '../../items/itemList.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';
import type { DialogLinkDefinition, DialogPhaseDefinition, DialogPnj } from '../dialog.js';
import type { DialogEffect } from '../dialogEffect.js';

/**
 * Segunda búsqueda de Nimbao, «El descubrimiento de Quetzu» (escenario `nimba2`), pasos 0 a 52:
 * abrir el Diccionario con Don Fuego, el arresto, la prisión de Priranese y la Puerta del nivel superior;
 * después la ciudad Dorogón (puntos de sabiduría de Freze, Paum, Nox y Pistache), Grizorg, el despertar
 * en la clínica o en Dinovilla, el taller de Broc destruido y la Torre de Karinbao (acción de clan «tour»);
 * por último el observatorio, las alcantarillas del pilar, Morg, el palacio, la caída de Grizorg y el
 * Trofeo de los Quetzu en la villa de Mandrágora.
 * Freze, Paum, Nox, Mandrágora y Menthos vienen de sus propios XML (freze.xml, paum.xml, nox.xml,
 * mandragore.xml, menthos.xml).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/nimbao2.xml (WebGamesArchives 8b8e2f20).
 * Textos: npc.nimbao.n2_* generados desde ese XML por qa/prueba-0195-juego/nimbao/generar-textos-nimbao.mjs.
 *
 * Diferencias con el original:
 * - Los avances de escenario (y los pagos que van con ellos) van en la última fase de cada conversación,
 *   porque aquí la condición del diálogo se vuelve a comprobar en cada respuesta.
 * - Las 4 excavaciones que pide Don Fuego (pasos 10 a 13) están en digTreasures del servidor.
 * - La fuga de Priranese (paso 24) es la infiltración `sneaki` (nivel 9).
 * - Don Fuego (`serrurier`), Huachi (`bodygard`) y el prisionero Arboris (`pin`) usan sus SWF originales.
 * - El retrato fijo de Grizorg (`img/pnj/grizorg.webp`) sale del banner original de la gaceta, sin el nombre impreso.
 * - Sin los SWF de Morg y Grizorg, sus gestos «herido» y «muerto» son el retrato fijo con rastros de sangre pintados
 *   encima (`morg_hurt`, `grizorg_hurt`, `grizorg_dead`), a petición del usuario.
 * - Las infiltraciones de las alcantarillas (paso 45) y del palacio (paso 47) son `sneakj` y `sneakk` (niveles 10 y 11).
 * - La escolta de Mandrágora (friend="mandra") es un aliado dentro del combate contra Grizorg transmutado.
 */

const c = (source: string) => parseCondition(source);
const NAMES = 'npc.nimbao.names';
const scenario = (phase: number): DialogEffect => ({ type: 'scenario', scenario: 'nimba2', phase });
const ingredientId = (ingredient: Ingredient) => ingredientList[ingredient].ingredientId;

/** Horario del callejón de Dinoville: el original solo lo abre de noche. */
const NIGHT = '(admin()|(hour(17+)|hour(10-)))';
const LATE_NIGHT = '(admin()|(hour(18+)|hour(10-)))';

function phases(
	dialogKey: string,
	list: Array<[id: string, next: string[], extra?: Partial<DialogPhaseDefinition> & { textId?: string }]>
): Record<string, DialogPhaseDefinition> {
	const result: Record<string, DialogPhaseDefinition> = {};
	for (const [id, next, extra = {}] of list) {
		const { textId, ...rest } = extra;
		result[id] = { id, text: `npc.nimbao.n2_${dialogKey}.dialog.${textId ?? id}`, next, ...rest };
	}
	return result;
}

function links(
	dialogKey: string,
	list: Array<[id: string, target?: string, cond?: string, textId?: string]>
): Record<string, DialogLinkDefinition> {
	const result: Record<string, DialogLinkDefinition> = {};
	for (const [id, target, cond, textId] of list) {
		result[id] = {
			id,
			text: `npc.nimbao.n2_${dialogKey}.choice.${textId ?? id}`,
			target: target ?? id,
			...(cond ? { cond: c(cond) } : {})
		};
	}
	return result;
}

const MMEX: DialogPnj = { image: false, gfx: 'mmex', frame: 'speak', background: '1' };
const FILOU = (background = '1'): DialogPnj => ({ image: true, gfx: 'filou', frame: 'speak', background });
const FUEGO = (background = '1'): DialogPnj => ({ image: false, gfx: 'serrurier', frame: 'speak', background });
const HUACHI: DialogPnj = { image: false, gfx: 'bodygard', frame: 'speak', background: '1' };
const MANDRA = (frame = 'speak', background = '5'): DialogPnj => ({
	image: false,
	gfx: 'mandragore',
	frame,
	background
});
const PISTACHE: Partial<DialogPnj> = { image: false, gfx: 'pistache', frame: 'speak', background: '4' };
const FAST = { fast: true };
const madameXInject = (linkId: string) => [{ dialogId: 'madameX', phaseId: 'begin', linkIds: [linkId] }];

// 0 — Fuerzabruta: la Señora X recuerda el complot Ashpuk y a Don Fuego.
const DON_GUESSES = ['don1', 'don2', 'don3', 'don4', 'don5', 'don6', 'don7', 'don8', 'don9'];
export const nimba2MmexStartDialog = defineDialog({
	id: 'nimba2_mmex_start',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.madameX.name',
	cond: c('scenario(nimbao,42+)+scenario(nimba2,0)+mission(mmex5)+(admin()|active(nimba2))'),
	pnj: MMEX,
	phases: phases('mmexStart', [
		['fueg', DON_GUESSES],
		['exit', DON_GUESSES],
		['next', ['ok', 'ko']],
		['ko', [], FAST],
		['ok', [], { ...FAST, effects: [scenario(1)] }]
	]),
	links: links('mmexStart', [
		['fueg'],
		...DON_GUESSES.slice(0, 8).map((id): [string, string] => [id, 'exit']),
		['don9', 'next'],
		['ok'],
		['ko']
	]),
	inject: madameXInject('fueg')
});

// 1 — Mercado: el Hombre raro vende un falso diente del Venerable por 5000 monedas.
export const nimba2FilouToothDialog = defineDialog({
	id: 'nimba2_filou_tooth',
	place: PlaceEnum.PLACE_DU_MARCHE,
	name: `${NAMES}.shady`,
	cond: c('scenario(nimba2,1)'),
	first: 'begin',
	pnj: FILOU(),
	phases: phases('filouTooth', [
		['begin', ['ecoute', 'adios'], { text: 'npc.nimbao.filouBase.dialog.begin' }],
		['ecoute', ['yes', 'adios']],
		['adios', [], FAST],
		['yes', ['fo', 'achat']],
		['fo', []],
		['achat', ['pardon']],
		['pardon', [], { ...FAST, special: [{ type: 'useGold', amount: 5000 }], effects: [scenario(2)] }]
	]),
	links: links('filouTooth', [['ecoute'], ['adios'], ['yes'], ['fo'], ['achat'], ['pardon']])
});

// 2 — Fuerzabruta: la Señora X prepara la trampa.
export const nimba2MmexPlanDialog = defineDialog({
	id: 'nimba2_mmex_plan',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.madameX.name',
	cond: c('scenario(nimba2,2)'),
	pnj: MMEX,
	phases: phases('mmexPlan', [
		['fo', ['great']],
		['great', ['plan']],
		['plan', ['bon']],
		['bon', [], { ...FAST, effects: [scenario(3)] }]
	]),
	links: links('mmexPlan', [['fo'], ['great'], ['plan'], ['bon']]),
	inject: madameXInject('fo')
});

// 3 — Mercado: pedir ver al jefe de la red.
export const nimba2FilouDealDialog = defineDialog({
	id: 'nimba2_filou_deal',
	place: PlaceEnum.PLACE_DU_MARCHE,
	name: `${NAMES}.shady`,
	cond: c('scenario(nimba2,3)'),
	first: 'begin',
	pnj: FILOU(),
	phases: phases('filouDeal', [
		['begin', ['encore'], { text: 'npc.nimbao.filouBase.dialog.begin' }],
		['encore', ['oue']],
		['oue', ['fou', 'pj']],
		['pj', ['pig'], { special: [{ type: 'useGold', amount: 1000 }] }],
		['pig', [], { ...FAST, pnj: { frame: 'parti' } }],
		['fou', ['arf', 'arg']],
		['arg', ['arf'], FAST],
		['arf', ['lieu']],
		['lieu', ['deal']],
		['deal', [], { ...FAST, effects: [scenario(4)] }]
	]),
	links: links('filouDeal', [['encore'], ['oue'], ['fou'], ['pj'], ['pig'], ['arg'], ['arf'], ['lieu'], ['deal']])
});

// 4 — Fuerzabruta: la trampa está tendida.
export const nimba2MmexTrapDialog = defineDialog({
	id: 'nimba2_mmex_trap',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.madameX.name',
	cond: c('scenario(nimba2,4)'),
	pnj: MMEX,
	phases: phases('mmexTrap', [['fo', []]]),
	links: links('mmexTrap', [['fo']]),
	inject: madameXInject('fo')
});

// 4 — Dinoville, de noche: el Hombre raro explica el camino y la contraseña.
export const nimba2FilouNightDialog = defineDialog({
	id: 'nimba2_filou_night',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.shady`,
	cond: c(`scenario(nimba2,4)+${NIGHT}`),
	first: 'begin',
	pnj: FILOU('2'),
	phases: phases('filouNight', [
		['begin', ['oue']],
		['oue', ['move']],
		['move', ['on']],
		['on', ['ouf']],
		['ouf', ['go']],
		['go', [], { ...FAST, effects: [scenario(5)] }]
	]),
	links: links('filouNight', [['oue'], ['move'], ['on'], ['ouf'], ['go']])
});

// 5 — Callejón desierto: llamar a la puerta (3 golpes cortos y 2 largos).
const KNOCKS = ['toc1', 'toc2', 'toc3', 'toc4', 'yes', 'toc6'];
export const nimba2KnockDialog = defineDialog({
	id: 'nimba2_knock',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.alley`,
	cond: c(`scenario(nimba2,5)+${NIGHT}`),
	first: 'begin',
	pnj: { ...HUACHI, frame: 'out' },
	phases: phases('knock', [
		['begin', KNOCKS, FAST],
		['fail', KNOCKS],
		['yes', [], { effects: [scenario(6)] }]
	]),
	links: links('knock', [
		['toc1', 'fail'],
		['toc2', 'fail'],
		['toc3', 'fail'],
		['toc4', 'fail'],
		['yes'],
		['toc6', 'fail']
	])
});

// 6 — Huachi pide la contraseña.
const CODES = ['code1', 'code2', 'code3', 'yes'];
export const nimba2HuachiCodeDialog = defineDialog({
	id: 'nimba2_huachi_code',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.huachi`,
	cond: c(`scenario(nimba2,6)+${NIGHT}`),
	first: 'begin',
	pnj: HUACHI,
	phases: phases('huachiCode', [
		['begin', ['right']],
		['right', CODES],
		['wrong', CODES, FAST],
		['yes', [], { effects: [scenario(7)] }]
	]),
	links: links('huachiCode', [['right'], ['code1', 'wrong'], ['code2', 'wrong'], ['code3', 'wrong'], ['yes']])
});

// 7 — Don Fuego descubre la mentira: combate contra sus 3 guardaespaldas.
export const nimba2FuegoMeetDialog = defineDialog({
	id: 'nimba2_fuego_meet',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.fuego`,
	cond: c('scenario(nimba2,7)'),
	first: 'begin',
	pnj: FUEGO(),
	phases: phases('fuegoMeet', [
		['begin', ['don'], { ...FAST, pnj: { frame: 'stop' } }],
		['don', ['affaire', 'haa']],
		['haa', ['affaire']],
		['affaire', ['haha', 'yes']],
		['haha', ['ouch']],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['gang1', 'gang2', 'gang3'], friends: [] }] }],
		// El avance va en fight_win: se guarda al ganar aunque el Dino caiga o se cierre la conversación.
		['fight_win', ['battle'], { textId: 'ouch', effects: [scenario(8)] }],
		['battle', ['ok']],
		['ok', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('fuegoMeet', [
		['don'],
		['haa'],
		['affaire'],
		['haha'],
		['yes', 'haha'],
		['ouch', 'fight'],
		['battle'],
		['ok']
	])
});

// 8 — Huachi quiere una prueba de Nimbao: un brazo mecánico, un diente de Dorogón o una flaureola.
const PROOFS: Array<[link: string, ingredient: Ingredient]> = [
	['don1', Ingredient.BRAS_MECANIQUE],
	['don2', Ingredient.DENT_DE_DOROGON],
	['don3', Ingredient.FLAUREOLE]
];
export const nimba2HuachiProofDialog = defineDialog({
	id: 'nimba2_huachi_proof',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.huachi`,
	cond: c(`scenario(nimba2,8)+${LATE_NIGHT}`),
	first: 'begin',
	pnj: HUACHI,
	phases: {
		...phases('huachiProof', [
			['begin', ['don1', 'don2', 'don3', 'rien']],
			['rien', [], FAST]
		]),
		...Object.fromEntries(
			PROOFS.flatMap(([link, ingredient], index) => [
				[link, { id: link, text: `npc.nimbao.n2_huachiProof.dialog.${link}`, next: [`bien${index + 1}`] }],
				[
					`bien${index + 1}`,
					{
						id: `bien${index + 1}`,
						text: 'npc.nimbao.n2_huachiProof.dialog.bien',
						next: [],
						special: [{ type: 'useIngredient', ingredientId: ingredientId(ingredient), count: 1 }],
						effects: [scenario(9)]
					}
				]
			])
		)
	},
	links: links('huachiProof', [
		['don1', 'don1', 'hasingr(bras_mecanique)'],
		['don2', 'don2', 'hasingr(dent_de_dorogon)'],
		['don3', 'don3', 'hasingr(flaureole)'],
		['rien'],
		['bien1', 'bien1', undefined, 'bien'],
		['bien2', 'bien2', undefined, 'bien'],
		['bien3', 'bien3', undefined, 'bien']
	])
});

// 9 — Don Fuego pide arena, arcilla, sal de lava y hielo.
export const nimba2FuegoFavorsDialog = defineDialog({
	id: 'nimba2_fuego_favors',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.fuego`,
	cond: c(`scenario(nimba2,9)+${LATE_NIGHT}`),
	first: 'begin',
	pnj: FUEGO(),
	phases: phases('fuegoFavors', [
		['begin', ['serv']],
		['serv', ['pelle', 'why']],
		['pelle', ['why', 'parti']],
		['why', ['pelle', 'parti']],
		['parti', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(10)] }]
	]),
	links: links('fuegoFavors', [['serv'], ['pelle'], ['why'], ['parti']])
});

// 10 a 13 — Don Fuego recuerda lo que falta (las excavaciones hacen avanzar el escenario).
const fuegoWait = (key: string, step: number) =>
	defineDialog({
		id: `nimba2_${key.toLowerCase()}`,
		place: PlaceEnum.DINOVILLE,
		name: `${NAMES}.fuego`,
		cond: c(`scenario(nimba2,${step})`),
		first: 'begin',
		pnj: FUEGO(),
		phases: phases(key, [
			['begin', ['serv']],
			['serv', [], { ...FAST, pnj: { frame: 'stop' } }]
		]),
		links: links(key, [['serv']])
	});
export const nimba2FuegoSandDialog = fuegoWait('fuegoSand', 10);
export const nimba2FuegoClayDialog = fuegoWait('fuegoClay', 11);
export const nimba2FuegoSaltDialog = fuegoWait('fuegoSalt', 12);
export const nimba2FuegoIceDialog = fuegoWait('fuegoIce', 13);

// 14 — Don Fuego se queda el Diccionario para abrirlo.
export const nimba2FuegoBookDialog = defineDialog({
	id: 'nimba2_fuego_book',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.fuego`,
	cond: c('scenario(nimba2,14)'),
	first: 'begin',
	pnj: FUEGO(),
	phases: phases('fuegoBook', [
		['begin', ['enfin']],
		['enfin', ['wait']],
		[
			'wait',
			[],
			{
				pnj: { frame: 'stop' },
				effects: [scenario(15), { type: 'removeCollection', collection: 'dico1' }]
			}
		]
	]),
	links: links('fuegoBook', [['enfin'], ['wait']])
});

// 15 — 5 horas después: Don Fuego ha huido con el libro.
export const nimba2FuegoGoneDialog = defineDialog({
	id: 'nimba2_fuego_gone',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.dots`,
	cond: c('scenario(nimba2,15)+swait(nimba2,5)'),
	first: 'begin',
	pnj: { ...FUEGO(), frame: 'out' },
	phases: phases('fuegoGone', [
		['begin', ['argh']],
		['argh', ['nan']],
		['nan', [], { effects: [scenario(16)] }]
	]),
	links: links('fuegoGone', [['argh'], ['nan']])
});

// 16 — Fuerzabruta: la Señora X sospecha de las Gargantas Profundas.
export const nimba2MmexChaseDialog = defineDialog({
	id: 'nimba2_mmex_chase',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.madameX.name',
	cond: c('scenario(nimba2,16)'),
	pnj: MMEX,
	phases: phases('mmexChase', [
		['rah', ['what', 'whut']],
		['what', ['whut']],
		['whut', ['ou']],
		['ou', ['ici']],
		['ici', [], { ...FAST, effects: [scenario(17)] }]
	]),
	links: links('mmexChase', [['rah'], ['what'], ['whut'], ['ou'], ['ici']]),
	inject: madameXInject('rah')
});

// 17 a 19 — Gargantas Profundas: llamar a Don Fuego en el túnel.
const tunnel = (key: string, step: number) =>
	defineDialog({
		id: `nimba2_${key.toLowerCase()}`,
		place: PlaceEnum.GORGES_PROFONDES,
		name: `${NAMES}.dots`,
		cond: c(`scenario(nimba2,${step})`),
		first: 'begin',
		pnj: { ...FUEGO('2'), frame: 'out' },
		phases: phases(key, [
			['begin', ['hm']],
			['hm', [], { ...FAST, effects: [scenario(step + 1)] }]
		]),
		links: links(key, [['hm']])
	});
export const nimba2Tunnel1Dialog = tunnel('tunnel1', 17);
export const nimba2Tunnel2Dialog = tunnel('tunnel2', 18);
export const nimba2Tunnel3Dialog = tunnel('tunnel3', 19);

// 20 — Don Fuego sale del túnel: combate y Diccionario abierto.
export const nimba2FuegoCaughtDialog = defineDialog({
	id: 'nimba2_fuego_caught',
	place: PlaceEnum.GORGES_PROFONDES,
	name: `${NAMES}.fuego`,
	cond: c('scenario(nimba2,20)'),
	first: 'begin',
	pnj: FUEGO('2'),
	phases: phases('fuegoCaught', [
		['begin', ['hm'], { ...FAST, pnj: { frame: 'stop' } }],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['gang4'], friends: [] }] }],
		// El avance va en fight_win: se guarda al ganar aunque el Dino caiga o se cierre la conversación.
		// El original también ponía uvar dicarb:1; los diálogos que lo miran (boulo, etre, saul, palmier, pin)
		// usarán la condición collec(dicarb), que dice lo mismo: ya sabes leer el arborisiano.
		['fight_win', ['livre'], { textId: 'hm', effects: [scenario(21), { type: 'collection', collection: 'dicarb' }] }],
		['livre', ['first']],
		['first', ['cool']],
		['cool', [], { ...FAST, pnj: { frame: 'out' } }]
	]),
	links: links('fuegoCaught', [['hm', 'fight'], ['livre'], ['first'], ['cool']])
});

// 21 — Fuerzabruta: la Señora X se alegra por el libro.
export const nimba2MmexEndDialog = defineDialog({
	id: 'nimba2_mmex_end',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.madameX.name',
	cond: c('scenario(nimba2,21)'),
	pnj: MMEX,
	phases: phases('mmexEnd', [
		['rah', ['tadoum']],
		['tadoum', ['nimb']],
		['nimb', [], FAST]
	]),
	links: links('mmexEnd', [['rah'], ['tadoum'], ['nimb']]),
	inject: madameXInject('rah')
});

// 21 — Ciudad Arboris, una hora después: los soldados de Grizorg arrestan al grupo.
export const nimba2ArrestDialog = defineDialog({
	id: 'nimba2_arrest',
	place: PlaceEnum.CITE_ARBORIS,
	name: `${NAMES}.soldier`,
	cond: c('scenario(nimba2,21)+swait(nimba2,1)'),
	first: 'begin',
	pnj: { image: false, gfx: 'boulo', frame: 'stop', background: '3' },
	phases: phases('arrest', [
		['begin', ['hein'], FAST],
		['hein', ['move'], { pnj: { frame: 'speak' } }],
		['move', [], { ...FAST, effects: [scenario(22), { type: 'moveRandom', places: [PlaceEnum.PRIRANESE], all: true }] }]
	]),
	links: links('arrest', [['hein'], ['move']])
});

// 22 — Priranese: un prisionero Arboris en la oscuridad.
export const nimba2CellDialog = defineDialog({
	id: 'nimba2_cell',
	place: PlaceEnum.PRIRANESE,
	name: `${NAMES}.dots`,
	cond: c('scenario(nimba2,22)+swait(nimba2,1)'),
	first: 'begin',
	pnj: { image: false, gfx: 'pin', frame: 'out', background: '1' },
	phases: phases('cell', [
		['begin', ['fiou']],
		['fiou', ['fantom', 'pasglop'], { pnj: { frame: 'blabla' } }],
		['pasglop', ['fantom', 'hope'], { pnj: { frame: 'blabla' } }],
		['fantom', ['pasglop', 'hope'], { pnj: { frame: 'blabla' } }],
		['hope', ['fin'], { pnj: { frame: 'blabla' } }],
		['fin', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(23)] }]
	]),
	links: links('cell', [['fiou'], ['pasglop'], ['fantom'], ['hope'], ['fin']])
});

// 23 — Mandrágora abre la celda.
export const nimba2MandraCellDialog = defineDialog({
	id: 'nimba2_mandra_cell',
	place: PlaceEnum.PRIRANESE,
	name: `${NAMES}.dots`,
	cond: c('scenario(nimba2,23)+swait(nimba2,5)'),
	first: 'begin',
	pnj: MANDRA('parti'),
	phases: phases('mandraCell', [
		['begin', ['qui']],
		['qui', ['tour'], { name: `${NAMES}.mandragore`, pnj: { frame: 'rire' } }],
		['tour', ['evasion'], { name: `${NAMES}.mandragore`, pnj: { frame: 'bla' } }],
		['evasion', ['raison'], { name: `${NAMES}.mandragore`, pnj: { frame: 'bla' } }],
		['raison', ['et'], { name: `${NAMES}.mandragore`, pnj: { frame: 'rire' } }],
		['et', ['wego'], { name: `${NAMES}.mandragore`, pnj: { frame: 'bla' } }],
		['wego', [], { ...FAST, name: `${NAMES}.mandragore`, pnj: { frame: 'parti' }, effects: [scenario(24)] }]
	]),
	links: links('mandraCell', [['qui'], ['tour'], ['evasion'], ['raison'], ['et'], ['wego']])
});

// 25 — Tras la fuga (infiltración `sneaki`), Mandrágora espera a la salida.
export const nimba2MandraExitDialog = defineDialog({
	id: 'nimba2_mandra_exit',
	place: PlaceEnum.PRIRANESE,
	name: `${NAMES}.mandragore`,
	cond: c('scenario(nimba2,25)'),
	first: 'begin',
	pnj: MANDRA('glou'),
	phases: phases('mandraExit', [
		['begin', ['temps'], FAST],
		['temps', ['viens'], { pnj: { frame: 'bla' } }],
		['viens', [], { ...FAST, pnj: { frame: 'parti' }, effects: [scenario(26)] }]
	]),
	links: links('mandraExit', [['temps'], ['viens']])
});

// 26 — Puerta del nivel superior: Mandrágora presenta a Pistache, hijo de Grizorg.
export const nimba2MandraGateDialog = defineDialog({
	id: 'nimba2_mandra_gate',
	place: PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR,
	name: `${NAMES}.mandragore`,
	cond: c('scenario(nimba2,26)'),
	first: 'begin',
	pnj: MANDRA('glou', '6'),
	phases: phases('mandraGate', [
		['begin', ['pistache'], FAST],
		['pistache', ['meet'], { pnj: { frame: 'bla' } }],
		['meet', ['oufyou'], { name: `${NAMES}.pistache`, pnj: PISTACHE }],
		['oufyou', ['ouf'], { name: `${NAMES}.pistache`, pnj: PISTACHE }],
		['ouf', ['enavant'], { pnj: { frame: 'bla' } }],
		[
			'enavant',
			[],
			{ ...FAST, name: `${NAMES}.pistache`, pnj: { ...PISTACHE, frame: 'stop' }, effects: [scenario(27)] }
		]
	]),
	links: links('mandraGate', [['pistache'], ['meet'], ['oufyou'], ['ouf'], ['enavant']])
});

// ─── Segunda parte: la ciudad Dorogón, los puntos de sabiduría, Grizorg y la torre (pasos 27 a 43) ───

const SAGE_POINT = itemList[Item.SAGE_POINT].itemId;
const giveSagePoint: DialogEffect = { type: 'giveItem', itemId: SAGE_POINT, count: 1 };
const useIngredient = (ingredient: Ingredient, count = 1) => ({
	type: 'useIngredient' as const,
	ingredientId: ingredientId(ingredient),
	count
});
const PISTACHE_AT = (background: string): DialogPnj => ({ image: false, gfx: 'pistache', frame: 'speak', background });
const VENERABLE: DialogPnj = { image: false, gfx: 'vener', frame: 'speak', background: '1' };
const BROC = (background: string): DialogPnj => ({ image: false, gfx: 'broc', frame: 'speak', background });
const NURSE: DialogPnj = { image: false, gfx: 'infirmiere', frame: 'speak', background: '1' };
/** Grizorg no tiene animación: retrato fijo `img/pnj/grizorg.webp` (del banner original de la gaceta). */
const GRIZORG: DialogPnj = { image: true, gfx: 'grizorg', frame: 'speak', background: '1' };
/** Grizorg herido: el mismo retrato con rastros de sangre en la cara (pintados a petición del usuario). */
const GRIZORG_HURT: DialogPnj = { ...GRIZORG, frame: 'hurt', gfx: 'grizorg_hurt' };
/** El original curaba por completo (heal="-1"); aquí la curación se limita a la vida máxima. */
const FULL_HEAL: DialogEffect = { type: 'heal', amount: 100_000 };

// 27 — Barrio Lujurioso: Pistache explica que hacen falta puntos de sabiduría para ver a Grizorg.
export const nimba2PistacheCityDialog = defineDialog({
	id: 'nimba2_pistache_city',
	place: PlaceEnum.QUARTIER_LUXURIANT,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,27)'),
	first: 'begin',
	pnj: PISTACHE_AT('1'),
	phases: phases('pistacheCity', [
		['begin', ['regles'], { ...FAST, pnj: { frame: 'stop' } }],
		['regles', ['point']],
		['point', ['boulot']],
		['boulot', ['service']],
		['service', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(28)] }]
	]),
	links: links('pistacheCity', [['regles'], ['point'], ['boulot'], ['service']])
});

// 28 — Barrio Exuberante: hacen falta 5 puntos.
export const nimba2PistacheRulesDialog = defineDialog({
	id: 'nimba2_pistache_rules',
	place: PlaceEnum.QUARTIER_EXUBERANT,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,28)'),
	first: 'begin',
	pnj: PISTACHE_AT('2'),
	phases: phases('pistacheRules', [
		['begin', ['alors']],
		['alors', ['fioup']],
		['fioup', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(29)] }]
	]),
	links: links('pistacheRules', [['alors'], ['fioup']])
});

// 29 y 32 — Freze: una corne de chocolate (1.er punto) y una energía agua (4.º punto).
export const nimba2FrezeDialog = defineDialog({
	id: 'nimba2_freze',
	place: PlaceEnum.QUARTIER_LUXURIANT,
	name: `${NAMES}.freze`,
	cond: c('scenario(nimba2,27+)+scenario(nimba2,50-)'),
	first: 'begin',
	pnj: { image: false, gfx: 'freze', frame: 'speak', background: '1' },
	phases: phases('freze', [
		['begin', ['mlle', 'mlle2'], { ...FAST, pnj: { frame: 'stop' } }],
		['mlle', ['ouech', 'gift']],
		['mlle2', ['ouech', 'gift2']],
		['ouech', [], { ...FAST, pnj: { frame: 'stop' } }],
		['gift', ['nogot', 'got']],
		['nogot', [], { ...FAST, pnj: { frame: 'stop' } }],
		[
			'got',
			['tx'],
			{
				special: [useIngredient(Ingredient.CORNE_EN_CHOCOLAT)],
				effects: [scenario(30), giveSagePoint]
			}
		],
		['tx', [], { ...FAST, pnj: { frame: 'stop' } }],
		['gift2', ['parfum']],
		['parfum', ['noget2', 'get2']],
		['noget2', [], { ...FAST, pnj: { frame: 'stop' } }],
		['get2', ['tx2'], { special: [useIngredient(Ingredient.ENERGIE_EAU)], effects: [scenario(33), giveSagePoint] }],
		['tx2', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('freze', [
		['mlle', 'mlle', 'scenario(nimba2,30-)'],
		['mlle2', 'mlle2', 'scenario(nimba2,32+)'],
		['ouech'],
		['gift', 'gift', 'scenario(nimba2,29)'],
		['gift2', 'gift2', 'scenario(nimba2,32)'],
		['nogot', 'nogot', '!hasingr(corne_en_chocolat)'],
		['got', 'got', 'hasingr(corne_en_chocolat)'],
		['tx'],
		['parfum'],
		['noget2', 'noget2', '!hasingr(energie_eau)'],
		['get2', 'get2', 'hasingr(energie_eau)'],
		['tx2']
	])
});

// 30 — Paum: un ramo con 3 orquídeas fantasque y 3 sadiquae mordicus (2.º punto).
export const nimba2PaumDialog = defineDialog({
	id: 'nimba2_paum',
	place: PlaceEnum.QUARTIER_LUXURIANT,
	name: `${NAMES}.paum`,
	cond: c('scenario(nimba2,27+)+scenario(nimba2,50-)'),
	first: 'begin',
	pnj: { image: false, gfx: 'paum', frame: 'speak', background: '1' },
	phases: phases('paum', [
		['begin', ['salut'], { ...FAST, pnj: { frame: 'stop' } }],
		['salut', ['derien', 'service']],
		['derien', [], { ...FAST, pnj: { frame: 'stop' } }],
		['service', ['nodon', 'don', 'fdon']],
		['fdon', []],
		[
			'don',
			['trente'],
			{
				special: [useIngredient(Ingredient.ORCHIDEE_FANTASQUE, 3), useIngredient(Ingredient.SADIQUAE_MORDICUS, 3)],
				effects: [scenario(31), giveSagePoint]
			}
		],
		['trente', ['job']],
		['nodon', [], { ...FAST, pnj: { frame: 'stop' } }],
		['job', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('paum', [
		['salut'],
		['derien'],
		['service', 'service', 'scenario(nimba2,30)'],
		[
			'fdon',
			'fdon',
			'(hasingr(orchidee_fantasque,1+)|hasingr(sadiquae_mordicus,1+))+!(hasingr(orchidee_fantasque,3+)+hasingr(sadiquae_mordicus,3+))'
		],
		['don', 'don', 'hasingr(orchidee_fantasque,3+)+hasingr(sadiquae_mordicus,3+)'],
		['nodon', 'nodon', '!(hasingr(orchidee_fantasque,3+)+hasingr(sadiquae_mordicus,3+))'],
		['trente'],
		['job']
	])
});

// 31 — Nox: hay que vencer al Jefe Dorogón (3.er punto).
export const nimba2NoxDialog = defineDialog({
	id: 'nimba2_nox',
	place: PlaceEnum.QUARTIER_EXUBERANT,
	name: `${NAMES}.nox`,
	cond: c('scenario(nimba2,27+)+scenario(nimba2,50-)'),
	first: 'begin',
	pnj: { image: false, gfx: 'nox', frame: 'speak', background: '1' },
	phases: phases('nox', [
		['begin', ['ramolo'], { ...FAST, pnj: { frame: 'stop' } }],
		['ramolo', ['ok', 'baston']],
		['ok', [], { ...FAST, pnj: { frame: 'stop' } }],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['dorou'], friends: [] }] }],
		['fight_win', ['bravo'], { textId: 'baston', effects: [scenario(32), giveSagePoint] }],
		['bravo', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('nox', [['ramolo'], ['ok'], ['baston', 'fight', 'scenario(nimba2,31)'], ['bravo']])
});

// 33 — Pistache tiene el último punto: quiere ver al Venerable.
export const nimba2PistacheLastDialog = defineDialog({
	id: 'nimba2_pistache_last',
	place: PlaceEnum.QUARTIER_EXUBERANT,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,33)'),
	first: 'begin',
	pnj: PISTACHE_AT('2'),
	phases: phases('pistacheLast', [
		['begin', ['amoi']],
		['amoi', ['mer']],
		['mer', ['tg']],
		['tg', ['tantpis']],
		['tantpis', ['sigh']],
		['sigh', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(34)] }]
	]),
	links: links('pistacheLast', [['amoi'], ['mer'], ['tg'], ['tantpis'], ['sigh']])
});

// 34 — Guarida del Venerable: Pistache y el Venerable; Pistache da el 5.º punto.
const pistacheHere = { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('3') };
const venerableHere = { name: `${NAMES}.venerable`, pnj: VENERABLE };
export const nimba2VenerPistacheDialog = defineDialog({
	id: 'nimba2_vener_pistache',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: `${NAMES}.venerable`,
	cond: c('scenario(nimba2,34)'),
	pnj: VENERABLE,
	phases: phases('venerPistache', [
		['tiens', ['ouep']],
		['ouep', ['pfff'], pistacheHere],
		['pfff', ['grizou'], venerableHere],
		['grizou', ['away'], venerableHere],
		['away', ['autre'], pistacheHere],
		['autre', ['haoue'], venerableHere],
		['haoue', ['salut'], pistacheHere],
		['salut', ['bientot'], pistacheHere],
		['bientot', ['fin'], venerableHere],
		['fin', ['finish'], pistacheHere],
		['finish', [], { ...FAST, ...venerableHere, effects: [scenario(35), giveSagePoint] }]
	]),
	links: links('venerPistache', [
		['tiens'],
		['ouep'],
		['pfff'],
		['grizou'],
		['away'],
		['autre'],
		['haoue'],
		['salut'],
		['bientot'],
		['fin'],
		['finish']
	]),
	inject: [{ dialogId: 'venerable', phaseId: 'begin', linkIds: ['tiens'] }]
});

// 35 — Camino al palacio: se entregan los 5 puntos de sabiduría a los guardias.
export const nimba2SummitDialog = defineDialog({
	id: 'nimba2_summit',
	place: PlaceEnum.CHEMIN_VERS_PALAIS,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,35)'),
	first: 'begin',
	pnj: PISTACHE_AT('5'),
	phases: phases('summit', [
		['begin', ['palais']],
		[
			'palais',
			[],
			{
				...FAST,
				pnj: { frame: 'stop' },
				special: [{ type: 'useItem', itemId: SAGE_POINT, count: 5 }],
				effects: [scenario(37)]
			}
		]
	]),
	// Como en el original, no se comprueba la cantidad: en este punto la historia ya dio los 5 puntos.
	links: links('summit', [['palais']])
});

// 37 — Palacio: Grizorg no quiere oír hablar de Mandrágora y expulsa al Dino de la isla.
// El combate está guionizado (SCRIPTED_OUTCOME_FIGHTS del servidor): se sigue aunque se pierda.
export const nimba2GrizorgDialog = defineDialog({
	id: 'nimba2_grizorg',
	place: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
	name: `${NAMES}.grizorg`,
	cond: c('scenario(nimba2,37)|scenario(nimba2,38)'),
	first: 'begin',
	pnj: GRIZORG,
	phases: phases('grizorg', [
		['begin', ['yo1', 'yo2'], { ...FAST, pnj: { frame: 'stop' } }],
		['yo1', ['yo2'], { ...FAST, pnj: { frame: 'stop' } }],
		['yo2', ['pistache']],
		['pistache', ['stop'], { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('6') }],
		['stop', ['non']],
		['non', ['fight']],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['grizou'], friends: [] }] }],
		['fight_win', ['ouille', 'ouille2'], { textId: 'fight', effects: [scenario(38)] }],
		['ouille', [], { ...FAST, effects: [{ type: 'moveRandom', places: [PlaceEnum.CLINIQUE], all: true }] }],
		[
			'ouille2',
			[],
			{ ...FAST, textId: 'ouille', effects: [{ type: 'moveRandom', places: [PlaceEnum.DINOVILLE], all: true }] }
		]
	]),
	links: links('grizorg', [
		['yo1'],
		['yo2'],
		['pistache'],
		['stop'],
		['non'],
		['fight'],
		['ouille', 'ouille', 'clanact(hopita)'],
		['ouille2', 'ouille2', '!clanact(hopita)', 'ouille']
	])
});

// 38 — Despertar en la clínica (si el clan la construyó): Pistache y Ana Tomía.
export const nimba2ClinicWakeDialog = defineDialog({
	id: 'nimba2_clinic_wake',
	place: PlaceEnum.CLINIQUE,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,38)+clanact(hopita)'),
	first: 'begin',
	pnj: PISTACHE_AT('7'),
	phases: {
		begin: { id: 'begin', text: 'npc.nimbao.n2_clinicPistache.dialog.begin', next: ['ouch'] },
		...phases('clinicNurse', [
			['ouch', ['blabla'], { name: `${NAMES}.annaTomie`, pnj: NURSE }],
			['blabla', ['quoi'], { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('7') }],
			['quoi', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(39), FULL_HEAL] }]
		])
	},
	links: links('clinicNurse', [['ouch'], ['blabla'], ['quoi']])
});

// 38 — Despertar en Dinovilla (sin clínica): Ana Tomía y Pistache.
export const nimba2DnvPistacheDialog = defineDialog({
	id: 'nimba2_dnv_pistache',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,38)+!clanact(hopita)'),
	first: 'begin',
	pnj: PISTACHE_AT('10'),
	phases: phases('dnvPistache', [['begin', []]]),
	links: {}
});
export const nimba2DnvNurseDialog = defineDialog({
	id: 'nimba2_dnv_nurse',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.annaTomie`,
	cond: c('scenario(nimba2,38)+!clanact(hopita)'),
	first: 'begin',
	pnj: NURSE,
	phases: phases('dnvNurse', [
		['begin', ['ouch'], { ...FAST, pnj: { frame: 'stop' } }],
		['ouch', ['blabla']],
		['blabla', ['quoi'], { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('10') }],
		['quoi', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(39), FULL_HEAL] }]
	]),
	links: links('dnvNurse', [['ouch'], ['blabla'], ['quoi']])
});

// 39 — Taller de Broc destruido.
export const nimba2BrocRuinsDialog = defineDialog({
	id: 'nimba2_broc_ruins',
	place: PlaceEnum.CHBRO2,
	name: `${NAMES}.broc`,
	cond: c('scenario(nimba2,39)'),
	first: 'begin',
	pnj: BROC('7'),
	phases: phases('brocRuins', [
		['begin', ['flying'], { ...FAST, pnj: { frame: 'stop' } }],
		['flying', ['qui']],
		['qui', ['griz']],
		['griz', ['cho']],
		['cho', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(40)] }]
	]),
	links: links('brocRuins', [['flying'], ['qui'], ['griz'], ['cho']])
});

// 40 — Bao Bob: Mandrágora está en el observatorio; hay que construir una torre.
export const nimba2BobTowerDialog = defineDialog({
	id: 'nimba2_bob_tower',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c('scenario(nimba2,40)'),
	pnj: { image: false, gfx: 'bob', frame: 'speak', background: '1' },
	phases: phases('bobTower', [
		['mandra', ['tour']],
		['tour', ['oui']],
		['oui', ['impo']],
		['impo', ['go']],
		['go', [], { ...FAST, effects: [scenario(41)] }]
	]),
	links: links('bobTower', [['mandra'], ['tour'], ['oui'], ['impo'], ['go']]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['mandra'] }]
});

// 41 — Broc acepta dirigir la construcción de la torre.
export const nimba2BrocTowerDialog = defineDialog({
	id: 'nimba2_broc_tower',
	place: PlaceEnum.CHBRO2,
	name: `${NAMES}.broc`,
	cond: c('scenario(nimba2,41)'),
	first: 'begin',
	pnj: BROC('7'),
	phases: phases('brocTower', [
		['begin', ['tour'], { ...FAST, pnj: { frame: 'stop' } }],
		['tour', [], { effects: [scenario(42)] }]
	]),
	links: links('brocTower', [['tour']])
});

// 42 — Obra de la Torre de Karinbao: hace falta la acción de clan «tour», como en el original.
export const nimba2TowerSiteDialog = defineDialog({
	id: 'nimba2_tower_site',
	place: PlaceEnum.GO_TO_KARINBAO_TOWER,
	name: `${NAMES}.broc`,
	cond: c('scenario(nimba2,42)+!clanact(tour)'),
	first: 'begin',
	pnj: BROC('6'),
	phases: phases('towerSite', [
		['begin', ['tour']],
		['tour', ['pist']],
		['pist', ['here'], { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('8') }],
		['here', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('towerSite', [['tour'], ['pist'], ['here']])
});

// 42 — La torre está construida: camino al observatorio (paso 43).
export const nimba2TowerDoneDialog = defineDialog({
	id: 'nimba2_tower_done',
	place: PlaceEnum.GO_TO_KARINBAO_TOWER,
	name: `${NAMES}.broc`,
	cond: c('scenario(nimba2,42)+clanact(tour)'),
	first: 'begin',
	pnj: BROC('6'),
	phases: phases('towerDone', [
		['begin', ['bravo']],
		['bravo', ['merci']],
		['merci', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(43)] }]
	]),
	links: links('towerDone', [['bravo'], ['merci']])
});

// ─── Tercera parte: el observatorio, el pilar, el palacio y el final (pasos 43 a 52) ───

const MENTHOS = (background = '1'): DialogPnj => ({ image: false, gfx: 'sage_mentos', frame: 'speak', background });
/** Morg no tiene animación: retrato fijo `img/pnj/morg.webp`, como en la 1.ª búsqueda. */
const MORG: DialogPnj = { image: true, gfx: 'morg', frame: 'speak', background: '3' };
const QUESTIONS = ['ques1', 'ques2', 'ques3', 'ques4', 'ques5', 'plan'];

// 43 — Observatorio de los Antiguos Dorogones: Mandrágora presenta al sabio Menthos.
export const nimba2ObservatoryDialog = defineDialog({
	id: 'nimba2_observatory',
	place: PlaceEnum.OBSERVATOIRE,
	name: `${NAMES}.mandragore`,
	cond: c('scenario(nimba2,43)'),
	first: 'begin',
	pnj: MANDRA('serieux', '7'),
	phases: phases('observatory', [
		['begin', ['pista'], { ...FAST, pnj: { frame: 'serieux' } }],
		['pista', ['mand'], { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('9') }],
		['mand', ['sage'], { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '7') }],
		['sage', QUESTIONS, { name: `${NAMES}.menthos`, pnj: MENTHOS() }],
		['ques1', QUESTIONS, { name: `${NAMES}.menthos`, pnj: MENTHOS() }],
		['ques2', ['manda'], { name: `${NAMES}.menthos`, pnj: MENTHOS() }],
		['manda', QUESTIONS, { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '7') }],
		['ques3', QUESTIONS, { name: `${NAMES}.menthos`, pnj: MENTHOS() }],
		['ques4', QUESTIONS, { name: `${NAMES}.menthos`, pnj: MENTHOS() }],
		['ques5', QUESTIONS, { name: `${NAMES}.menthos`, pnj: MENTHOS(), effects: [{ type: 'tag', name: 'ques5' }] }],
		['plan', ['motive'], { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '7') }],
		['motive', ['assaut'], { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('9') }],
		['assaut', ['go'], { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '7') }],
		['go', ['ouf'], { name: `${NAMES}.menthos`, pnj: MENTHOS() }],
		[
			'ouf',
			[],
			{ ...FAST, name: `${NAMES}.pistache`, pnj: { ...PISTACHE_AT('9'), frame: 'stop' }, effects: [scenario(44)] }
		]
	]),
	links: links('observatory', [
		['pista'],
		['mand'],
		['sage'],
		['ques1'],
		['ques2'],
		['ques3'],
		['ques4'],
		['ques5'],
		['plan', 'plan', 'tag(ques5)'],
		['manda'],
		['motive'],
		['assaut'],
		['go'],
		['ouf']
	])
});

// 44 — Barrio Lujurioso: Pistache abre la trampilla del pilar que sostiene el palacio.
export const nimba2SewerPistacheDialog = defineDialog({
	id: 'nimba2_sewer_pistache',
	place: PlaceEnum.QUARTIER_LUXURIANT,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,44)'),
	first: 'begin',
	pnj: PISTACHE_AT('1'),
	phases: phases('sewerPistache', [
		['begin', ['egout']],
		[
			'egout',
			[],
			{
				...FAST,
				pnj: { frame: 'stop' },
				effects: [scenario(45), { type: 'moveRandom', places: [PlaceEnum.EGOUTS_DU_PALAIS], all: true }]
			}
		]
	]),
	links: links('sewerPistache', [['egout']])
});

// 45 — Infiltración de las alcantarillas del pilar (`sneakj`, nivel 10): lleva al camino del palacio (paso 46).

// 46 — Camino del palacio: Morg, transformado en dragón, pide un último duelo.
export const nimba2MorgSummitDialog = defineDialog({
	id: 'nimba2_morg_summit',
	place: PlaceEnum.CHEMIN_VERS_PALAIS,
	name: `${NAMES}.dots`,
	cond: c('scenario(nimba2,46)'),
	first: 'begin',
	pnj: MORG,
	phases: phases('morgSummit', [
		['begin', ['last'], { pnj: { frame: 'parti' } }],
		['last', ['fight']],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['morg2'], friends: [] }] }],
		// El avance va en fight_win: se guarda al ganar aunque el Dino caiga o se cierre la conversación.
		[
			'fight_win',
			['adieu'],
			{
				textId: 'garde',
				name: `${NAMES}.morg`,
				pnj: { frame: 'hurt', gfx: 'morg_hurt' },
				effects: [scenario(47)]
			}
		],
		['adieu', [], { ...FAST, pnj: { frame: 'parti' } }]
	]),
	links: links('morgSummit', [['last'], ['fight', 'fight', undefined, 'garde'], ['adieu']])
});

// 47 — Infiltración del palacio (`sneakk`, nivel 11): lleva ante Grizorg (paso 48).

// 48 — Grizorg, y luego Grizorg transmutado con Mandrágora como aliado.
// Los dos combates van en la misma conversación y el paso 49 llega al ganar el segundo. Para no repetir
// el primero si el Dino cae en el segundo, la victoria queda en la etiqueta de la cuenta `grizor1` y,
// al volver a hablarle, Grizorg pasa directo a la llegada de Mandrágora.
export const GRIZORG_FIRST_WIN_TAG = 'grizor1';
export const nimba2GrizorgFinalDialog = defineDialog({
	id: 'nimba2_grizorg_final',
	place: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
	name: `${NAMES}.grizorgName`,
	cond: c('scenario(nimba2,48)'),
	first: 'begin',
	pnj: GRIZORG,
	phases: phases('grizorgFinal', [
		['begin', ['mandra', 'duel2']],
		['mandra', ['fight'], { name: `${NAMES}.pistache`, pnj: PISTACHE_AT('6') }],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['grizor'], friends: [] }] }],
		['fight_win', ['duel2'], { textId: 'battle', effects: [{ type: 'tag', name: GRIZORG_FIRST_WIN_TAG }] }],
		['duel2', ['combat'], { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '8') }],
		// En el original, Mandrágora se une como escolta (friend="mandra") solo durante este combate.
		['combat', [], { text: '', special: [{ type: 'fightGroup', monsters: ['grizo2'], friends: ['mandra'] }] }],
		[
			'combat_win',
			[],
			{
				...FAST,
				textId: 'duel3',
				name: `${NAMES}.grizorg`,
				pnj: { frame: 'hurt', gfx: 'grizorg_hurt' },
				effects: [{ type: 'removeTag', name: GRIZORG_FIRST_WIN_TAG }, scenario(49)]
			}
		]
	]),
	links: links('grizorgFinal', [
		['mandra', 'mandra', `!tag(${GRIZORG_FIRST_WIN_TAG})`],
		['fight', 'fight', undefined, 'battle'],
		['duel2', 'duel2', `tag(${GRIZORG_FIRST_WIN_TAG})`],
		['combat', 'combat', undefined, 'duel3']
	])
});

// 49 — La forma suprema de Grizorg.
export const nimba2GrizorgHurtDialog = defineDialog({
	id: 'nimba2_grizorg_hurt',
	place: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
	name: `${NAMES}.grizorgName`,
	cond: c('scenario(nimba2,49)'),
	first: 'begin',
	pnj: GRIZORG_HURT,
	phases: phases('grizorgHurt', [
		['begin', ['lucet']],
		['lucet', ['fight'], { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '8') }],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['grizo3'], friends: ['mandra', 'lucet'] }] }],
		['fight_win', [], { ...FAST, textId: 'battu', effects: [scenario(50)] }]
	]),
	links: links('grizorgHurt', [['lucet'], ['fight', 'fight', undefined, 'battu']])
});

// 50 — Epílogo: el fin del reinado de Grizorg.
export const nimba2EpilogueDialog = defineDialog({
	id: 'nimba2_epilogue',
	place: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
	name: `${NAMES}.mandragore`,
	cond: c('scenario(nimba2,50)'),
	first: 'begin',
	pnj: MANDRA('serieuxbla', '8'),
	phases: phases('epilogue', [
		['begin', ['clair']],
		['clair', ['sayo'], { name: `${NAMES}.grizorgName`, pnj: GRIZORG_HURT }],
		['sayo', ['sad'], { name: `${NAMES}.pistache`, pnj: { ...PISTACHE_AT('6'), frame: 'sad' } }],
		['sad', ['end'], { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '8') }],
		['end', ['pis'], { name: `${NAMES}.grizorgName`, pnj: { ...GRIZORG, frame: 'dead', gfx: 'grizorg_dead' } }],
		['pis', [], { ...FAST, name: `${NAMES}.mandragore`, pnj: MANDRA('serieux', '8'), effects: [scenario(51)] }]
	]),
	links: links('epilogue', [['clair'], ['sayo'], ['sad'], ['end'], ['pis']])
});

// 51 — Villa de Mandrágora: el Trofeo de los Quetzu (abre la compra de Quetzus en la tienda).
// Como en el original, Mandrágora no está en casa durante los pasos 33 a 42 de Caushemesh. En el paso 32
// tampoco: ahí habla de Sofía en su propia conversación (caush_mandra_villa, que trae un combate). Además
// habla del renacimiento a los Dinos con el límite de nivel 3 roto, de los trozos de Orbe Oscuro a quien lo
// lleva y, desde el paso 43 de Caushemesh, de su vida con Sofía.
const VILLA_TOPICS = ['forme', 'orbe', 'caush', 'gardien', 'merci', 'quetza', 'sofia', 'rebirth'];
export const nimba2MandraVillaDialog = defineDialog({
	id: 'nimba2_mandra_villa',
	place: PlaceEnum.VILLA,
	name: `${NAMES}.mandragore`,
	cond: c('scenario(nimba2,51+)+!(scenario(caush,32+)+scenario(caush,42-))'),
	first: 'begin',
	pnj: MANDRA('glou', '5'),
	phases: phases('mandraVilla', [
		['begin', VILLA_TOPICS, { ...FAST, pnj: { frame: 'glou' } }],
		['forme', ['orbe', 'caush', 'gardien', 'merci'], { pnj: { frame: 'bla' } }],
		['orbe', ['morceaux', 'forme', 'caush', 'gardien', 'merci'], { pnj: { frame: 'bla' } }],
		['morceaux', ['forme', 'caush', 'gardien', 'merci'], { pnj: { frame: 'bla' } }],
		['rebirth', ['rebirth2'], { pnj: { frame: 'bla' } }],
		['rebirth2', ['rebirth3']],
		['rebirth3', ['rebirth4']],
		['rebirth4', ['rebirth5']],
		['rebirth5', [], { ...FAST, pnj: { frame: 'glou' } }],
		['sofia', ['vie']],
		[
			'vie',
			['parti'],
			{ name: `${NAMES}.sofia`, pnj: { image: false, gfx: 'sofia', frame: 'plage', background: '2' } }
		],
		['parti', [], FAST],
		['caush', ['forme', 'caush', 'gardien', 'merci'], { pnj: { frame: 'bla' } }],
		['gardien', ['sombre'], { pnj: { frame: 'bla' } }],
		['sombre', ['super'], { pnj: { frame: 'bla' } }],
		['super', ['vous'], { pnj: { frame: 'bla' } }],
		['vous', ['autre'], { pnj: { frame: 'bla' } }],
		['autre', ['forme', 'caush', 'orbe', 'merci'], { pnj: { frame: 'bla' } }],
		['merci', ['go'], { pnj: { frame: 'bla' }, effects: [{ type: 'collection', collection: 'quetzu' }, scenario(52)] }],
		['go', [], { ...FAST, pnj: { frame: 'glou' } }],
		['quetza', ['comp'], { pnj: { frame: 'bla' } }],
		['comp', ['trouve'], { pnj: { frame: 'bla' } }],
		['trouve', [], { ...FAST, pnj: { frame: 'glou' } }]
	]),
	links: links('mandraVilla', [
		['forme'],
		['orbe'],
		['caush'],
		['gardien'],
		['sombre'],
		['super'],
		['vous'],
		['autre'],
		['merci', 'merci', 'scenario(nimba2,51)'],
		['go'],
		['quetza', 'quetza', 'collec(quetzu)'],
		['comp'],
		['trouve'],
		['morceaux', 'morceaux', 'fx(morsso)'],
		['rebirth', 'rebirth', 'fx(lvlup3)'],
		['rebirth2'],
		['rebirth3'],
		['rebirth4'],
		['rebirth5'],
		['sofia', 'sofia', 'scenario(caush,43+)'],
		['vie'],
		['parti']
	])
});

// 51+ — Menthos en el observatorio y en el palacio.
export const nimba2MenthosObsDialog = defineDialog({
	id: 'nimba2_menthos_obs',
	place: PlaceEnum.OBSERVATOIRE,
	name: `${NAMES}.menthos`,
	cond: c('scenario(nimba2,51+)'),
	first: 'begin',
	pnj: MENTHOS(),
	phases: phases('menthosObs', [
		['begin', ['sage']],
		['sage', ['ques3', 'ques4']],
		['ques3', ['ques3', 'ques4', 'merc']],
		['ques4', ['ques3', 'ques4', 'merc']],
		['merc', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('menthosObs', [['sage'], ['ques3'], ['ques4'], ['merc']])
});
export const nimba2MenthosPalaceDialog = defineDialog({
	id: 'nimba2_menthos_palace',
	place: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
	name: `${NAMES}.menthos`,
	cond: c('scenario(nimba2,51+)'),
	first: 'begin',
	pnj: MENTHOS('2'),
	phases: phases('menthosPalace', [['begin', []]]),
	links: {}
});

// 51+ — Freze, Paum y Nox, ya libres de las normas de Grizorg.
const afterQuest = (id: string, key: string, place: PlaceEnum, gfx: string) =>
	defineDialog({
		id,
		place,
		name: `${NAMES}.${gfx}`,
		cond: c('scenario(nimba2,51+)'),
		first: 'begin',
		pnj: { image: false, gfx, frame: 'speak', background: '1' },
		phases: phases(key, [['begin', [], { ...FAST, pnj: { frame: 'stop' } }]]),
		links: {}
	});
export const nimba2FrezeAfterDialog = afterQuest(
	'nimba2_freze_after',
	'frezeAfter',
	PlaceEnum.QUARTIER_LUXURIANT,
	'freze'
);
export const nimba2PaumAfterDialog = afterQuest('nimba2_paum_after', 'paumAfter', PlaceEnum.QUARTIER_LUXURIANT, 'paum');
export const nimba2NoxAfterDialog = afterQuest('nimba2_nox_after', 'noxAfter', PlaceEnum.QUARTIER_EXUBERANT, 'nox');

export const nimba2Dialogs = [
	nimba2MmexStartDialog,
	nimba2FilouToothDialog,
	nimba2MmexPlanDialog,
	nimba2FilouDealDialog,
	nimba2MmexTrapDialog,
	nimba2FilouNightDialog,
	nimba2KnockDialog,
	nimba2HuachiCodeDialog,
	nimba2FuegoMeetDialog,
	nimba2HuachiProofDialog,
	nimba2FuegoFavorsDialog,
	nimba2FuegoSandDialog,
	nimba2FuegoClayDialog,
	nimba2FuegoSaltDialog,
	nimba2FuegoIceDialog,
	nimba2FuegoBookDialog,
	nimba2FuegoGoneDialog,
	nimba2MmexChaseDialog,
	nimba2Tunnel1Dialog,
	nimba2Tunnel2Dialog,
	nimba2Tunnel3Dialog,
	nimba2FuegoCaughtDialog,
	nimba2MmexEndDialog,
	nimba2ArrestDialog,
	nimba2CellDialog,
	nimba2MandraCellDialog,
	nimba2MandraExitDialog,
	nimba2MandraGateDialog,
	nimba2PistacheCityDialog,
	nimba2PistacheRulesDialog,
	nimba2FrezeDialog,
	nimba2PaumDialog,
	nimba2NoxDialog,
	nimba2PistacheLastDialog,
	nimba2VenerPistacheDialog,
	nimba2SummitDialog,
	nimba2GrizorgDialog,
	nimba2ClinicWakeDialog,
	nimba2DnvPistacheDialog,
	nimba2DnvNurseDialog,
	nimba2BrocRuinsDialog,
	nimba2BobTowerDialog,
	nimba2BrocTowerDialog,
	nimba2TowerSiteDialog,
	nimba2TowerDoneDialog,
	nimba2ObservatoryDialog,
	nimba2SewerPistacheDialog,
	nimba2MorgSummitDialog,
	nimba2GrizorgFinalDialog,
	nimba2GrizorgHurtDialog,
	nimba2EpilogueDialog,
	nimba2MandraVillaDialog,
	nimba2MenthosObsDialog,
	nimba2MenthosPalaceDialog,
	nimba2FrezeAfterDialog,
	nimba2PaumAfterDialog,
	nimba2NoxAfterDialog
];
