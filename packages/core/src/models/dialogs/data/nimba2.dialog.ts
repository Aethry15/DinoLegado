import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { Ingredient, ingredientList } from '../../ingredients/ingredientList.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';
import type { DialogLinkDefinition, DialogPhaseDefinition, DialogPnj } from '../dialog.js';
import type { DialogEffect } from '../dialogEffect.js';

/**
 * Segunda búsqueda de Nimbao, «El descubrimiento de Quetzu» (escenario `nimba2`), pasos 0 a 27:
 * abrir el Diccionario con Don Fuego, el arresto, la prisión de Priranese y la Puerta del nivel superior.
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/nimbao2.xml (WebGamesArchives 8b8e2f20).
 * Textos: npc.nimbao.n2_* generados desde ese XML por qa/prueba-0195-juego/nimbao/generar-textos-nimbao.mjs.
 *
 * Diferencias con el original:
 * - Los avances de escenario (y los pagos que van con ellos) van en la última fase de cada conversación,
 *   porque aquí la condición del diálogo se vuelve a comprobar en cada respuesta.
 * - Las 4 excavaciones que pide Don Fuego (pasos 10 a 13) están en digTreasures del servidor.
 * - La fuga de Priranese (paso 24) es la infiltración `sneaki` (nivel 9).
 * - Don Fuego (`serrurier`), Huachi (`bodygard`) y el prisionero Arboris (`pin`) no tienen dibujo en
 *   ninguna fuente disponible: usan retrato fijo `img/pnj/<gfx>.webp`, que hoy no existe y no muestra nada.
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
const FUEGO = (background = '1'): DialogPnj => ({ image: true, gfx: 'serrurier', frame: 'speak', background });
const HUACHI: DialogPnj = { image: true, gfx: 'bodygard', frame: 'speak', background: '1' };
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
		['fight_win', ['battle'], { textId: 'ouch' }],
		['battle', ['ok']],
		['ok', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(8)] }]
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
		['fight_win', ['livre'], { textId: 'hm' }],
		['livre', ['first']],
		['first', ['cool']],
		[
			'cool',
			[],
			{
				...FAST,
				pnj: { frame: 'out' },
				// El original también ponía uvar dicarb:1; los diálogos que lo miran (boulo, etre, saul, palmier, pin)
				// usarán la condición collection(dicarb), que dice lo mismo: ya sabes leer el arborisiano.
				effects: [scenario(21), { type: 'collection', collection: 'dicarb' }]
			}
		]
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
	pnj: { image: true, gfx: 'pin', frame: 'out', background: '1' },
	phases: phases('cell', [
		['begin', ['fiou']],
		['fiou', ['fantom', 'pasglop']],
		['pasglop', ['fantom', 'hope']],
		['fantom', ['pasglop', 'hope']],
		['hope', ['fin']],
		['fin', [], { ...FAST, effects: [scenario(23)] }]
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
	nimba2MandraGateDialog
];
