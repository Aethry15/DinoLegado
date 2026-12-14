import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';
import type { DialogLinkDefinition, DialogPhaseDefinition, DialogPnj } from '../dialog.js';
import type { DialogEffect } from '../dialogEffect.js';

/**
 * Búsqueda de Caushemesh, «L'ère de Caushemesh» (escenario `caush`), parte 1: pasos 0 a 20.
 * La bruma de las estepas, la bomba de Broc (acción de clan `pompe`), el Merodeador Extraño y la
 * esquirla de magnetita, los pilones, la puerta que se derriba entre 14 Dinos y la acrópolis
 * (Gégé Lechton y su nieta Agathe).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/caushemesh.xml y caushville.xml (WebGamesArchives 8b8e2f20).
 * Textos: npc.caush.* generados desde esos XML por qa/prueba-0195-juego/caush/generar-textos-caush.mjs.
 *
 * Diferencias con el original:
 * - Los avances de escenario van en la última fase de cada conversación, porque aquí la condición
 *   del diálogo se vuelve a comprobar en cada respuesta. Excepción: tras un combate el avance va en
 *   `fight_win`, que el servidor guarda al ganar y que sirve de prueba para seguir la conversación.
 * - El Rey da las gracias en los pasos 6 a 8: el original pedía los tres pasos a la vez
 *   (`scenario(caush,6)+scenario(caush,7)+scenario(caush,8)`) y nunca se mostraba.
 * - La puerta (paso 16, `/act/union` en el original) es el efecto `caushUnion`: el Dino se pone en
 *   formación frente a la puerta y, con 14 Dinos, puede atravesarla (ver caushUnion del servidor).
 * - Bao Bob usa su retrato de siempre (`bob`, idéntico al `baobob` del original).
 */

const c = (source: string) => parseCondition(source);
const NAMES = 'npc.caush.names';
const scenario = (phase: number): DialogEffect => ({ type: 'scenario', scenario: 'caush', phase });
const MAGNET = 'magnet';

function phases(
	dialogKey: string,
	list: Array<[id: string, next: string[], extra?: Partial<DialogPhaseDefinition> & { textId?: string }]>
): Record<string, DialogPhaseDefinition> {
	const result: Record<string, DialogPhaseDefinition> = {};
	for (const [id, next, extra = {}] of list) {
		const { textId, ...rest } = extra;
		result[id] = { id, text: `npc.caush.${dialogKey}.dialog.${textId ?? id}`, next, ...rest };
	}
	return result;
}

function links(
	dialogKey: string,
	list: Array<[id: string, target?: string, cond?: string, textId?: string, confirm?: boolean]>
): Record<string, DialogLinkDefinition> {
	const result: Record<string, DialogLinkDefinition> = {};
	for (const [id, target, cond, textId, confirm] of list) {
		result[id] = {
			id,
			text: `npc.caush.${dialogKey}.choice.${textId ?? id}`,
			target: target ?? id,
			...(cond ? { cond: c(cond) } : {}),
			...(confirm ? { confirm: true } : {})
		};
	}
	return result;
}

const pnj = (gfx: string, background = '1', frame = 'speak'): DialogPnj => ({ image: false, gfx, frame, background });
const KING = pnj('rocking');
const KING_NAME = 'npc.rockyKing.name';
const NOBODY = (place: string = '1') => pnj('rodeur3', place, 'gone');
const FAST = { fast: true };
const fight = (monsters: string[]): Partial<DialogPhaseDefinition> => ({
	text: '',
	special: [{ type: 'fightGroup', monsters, friends: [] }]
});

// 0 — Ciudadela: el Rey de los Rokkys se preocupa por la bruma de los confines.
// El original pide `scenario(intro,6)`, el último paso de su introducción. Aquí la introducción sigue
// hasta el paso 7 (COMPLETED) en la misma conversación con Taurus, así que se acepta el 6 o más.
export const caushKingFogDialog = defineDialog({
	id: 'caush_king_fog',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: KING_NAME,
	cond: c('scenario(magnet,13)+scenario(caush,0)+scenario(intro,6+)+(admin()|active(caush))'),
	first: 'begin',
	pnj: KING,
	phases: phases('kingFog', [
		['begin', ['quest', 'noquest']],
		['noquest', [], FAST],
		['quest', [], { ...FAST, effects: [scenario(1)] }]
	]),
	links: links('kingFog', [['quest'], ['noquest']])
});

// 1 — Confines de las estepas: la bruma opaca.
export const caushSteppesFogDialog = defineDialog({
	id: 'caush_steppes_fog',
	place: PlaceEnum.CONFINS_DES_STEPPES,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,1)'),
	first: 'begin',
	pnj: NOBODY('6'),
	phases: phases('steppesFog', [
		['begin', ['zarbe']],
		['zarbe', [], { ...FAST, effects: [scenario(2)] }]
	]),
	links: links('steppesFog', [['zarbe']])
});

// 2 — Guarida del Equipo W: el Capitán anuncia el fin de Dinoland.
export const caushCaptainDialog = defineDialog({
	id: 'caush_captain',
	place: PlaceEnum.REPAIRE_DE_LA_TEAM_W,
	name: 'npc.teamWCaptain.name',
	cond: c('scenario(caush,2)'),
	first: 'begin',
	pnj: pnj('wteamc'),
	phases: phases('captain', [
		['begin', ['info'], FAST],
		['info', ['plus']],
		['plus', ['retour']],
		['retour', [], { effects: [scenario(3)] }]
	]),
	links: links('captain', [['info'], ['plus'], ['retour']])
});

// 3 — El Rey no sabe qué hacer: hace falta un inventor.
export const caushKingInventorDialog = defineDialog({
	id: 'caush_king_inventor',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: KING_NAME,
	cond: c('scenario(caush,3)'),
	first: 'begin',
	pnj: KING,
	phases: phases('kingInventor', [
		['begin', ['joke'], FAST],
		['joke', ['action']],
		['action', ['broc']],
		['broc', [], { ...FAST, effects: [scenario(4)] }]
	]),
	links: links('kingInventor', [['joke'], ['action'], ['broc']])
});

// 4 — Bao Bob no puede luchar contra la bruma.
export const caushBobDialog = defineDialog({
	id: 'caush_bob',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c('scenario(caush,4)'),
	pnj: pnj('bob'),
	phases: phases('bob', [
		['rien', ['qui']],
		['qui', []]
	]),
	links: links('bob', [['rien'], ['qui']]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['rien'] }]
});

// 4 — Papy Joe y su reumatismo.
export const caushPapyDialog = defineDialog({
	id: 'caush_papy',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c('scenario(caush,4)'),
	pnj: pnj('papy'),
	phases: phases('papy', [['rien', []]]),
	links: links('papy', [['rien']]),
	inject: [{ dialogId: 'papy_joe', phaseId: 'begin', linkIds: ['rien'] }]
});

// 4 — Taller de Broc (no siempre está): su máquina de nubes.
export const caushBrocDialog = defineDialog({
	id: 'caush_broc',
	place: PlaceEnum.ATELIER_BROC,
	name: 'npc.broc.name',
	cond: c('scenario(caush,4)+hourrand(24,4+)'),
	pnj: pnj('broc', '5'),
	phases: phases('broc', [
		['id', ['mais']],
		['mais', ['doute']],
		['doute', ['engin']],
		['engin', ['fin']],
		['fin', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(5)] }]
	]),
	links: links('broc', [['id'], ['mais'], ['doute'], ['engin'], ['fin']]),
	inject: [{ dialogId: 'broc', phaseId: 'begin', linkIds: ['id'] }]
});

// 5 — Confines: Broc instala la bomba; el clan tiene que accionarla (acción de clan «pompe»).
export const caushBrocPumpDialog = defineDialog({
	id: 'caush_broc_pump',
	place: PlaceEnum.CONFINS_DES_STEPPES,
	name: 'npc.broc.name',
	cond: c('scenario(caush,5)+!clanact(pompe)'),
	first: 'begin',
	pnj: pnj('broc', '8'),
	phases: phases('brocPump', [['begin', []]]),
	links: {}
});

// 5 — La bruma se disipa: una sombra se escapa por las dunas.
export const caushBrocDoneDialog = defineDialog({
	id: 'caush_broc_done',
	place: PlaceEnum.CONFINS_DES_STEPPES,
	name: 'npc.broc.name',
	cond: c('scenario(caush,5)+clanact(pompe)'),
	first: 'begin',
	pnj: pnj('broc', '8'),
	phases: phases('brocDone', [
		['begin', ['ombre']],
		['ombre', [], { ...FAST, pnj: { frame: 'stop' }, effects: [scenario(6)] }]
	]),
	links: links('brocDone', [['ombre']])
});

// 6 a 8 — El Rey da las gracias.
export const caushKingThanksDialog = defineDialog({
	id: 'caush_king_thanks',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: KING_NAME,
	cond: c('scenario(caush,6)|scenario(caush,7)|scenario(caush,8)'),
	first: 'begin',
	pnj: KING,
	phases: phases('kingThanks', [['begin', []]]),
	links: {}
});

// 6 — Puertas de Caushemesh: el Merodeador Extraño y sus amigos oscuros.
export const caushProwlerFightDialog = defineDialog({
	id: 'caush_prowler_fight',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: 'npc.rodeur.name',
	cond: c('scenario(caush,6)'),
	first: 'begin',
	pnj: pnj('rodeur3', '1', 'wrap'),
	phases: phases('prowlerFight', [
		['begin', ['rod', 'ouch'], FAST],
		['rod', ['infos']],
		['infos', ['but']],
		['but', ['eclat', 'noeclat']],
		['noeclat', []],
		['eclat', ['close']],
		['close', ['baston']],
		['fight', [], fight(['rodeur', 'darki1', 'darki4'])],
		['fight_win', ['ouch'], { textId: 'baston', effects: [{ type: 'tag', name: 'baston' }] }],
		['ouch', [], { effects: [scenario(7)] }]
	]),
	links: links('prowlerFight', [
		['rod', 'rod', '!tag(baston)'],
		['infos'],
		['but'],
		['eclat'],
		['noeclat'],
		['close'],
		['baston', 'fight'],
		['ouch', 'ouch', 'tag(baston)']
	])
});

// 7 — El Merodeador quiere la esquirla: el falso brazalete de Tik.
export const caushProwlerBraceletDialog = defineDialog({
	id: 'caush_prowler_bracelet',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: 'npc.rodeur.name',
	cond: c('scenario(caush,7)'),
	first: 'begin',
	pnj: pnj('rodeur3', '1', 'wrap'),
	phases: phases('prowlerBracelet', [
		['begin', ['open', 'nopen']],
		['open', ['hum']],
		['nopen', ['mefie']],
		['tik', ['creuse']],
		['creuse', ['vol', 'novol']],
		['novol', []],
		['vol', [], { ...FAST, effects: [{ type: 'removeCollection', collection: MAGNET }, scenario(8)] }]
	]),
	links: links('prowlerBracelet', [
		['open'],
		['nopen'],
		['mefie', 'tik'],
		['hum', 'tik'],
		['creuse'],
		['vol'],
		['novol']
	])
});

// 8 — Una hora después: el Merodeador y la esquirla han desaparecido.
export const caushProwlerGoneDialog = defineDialog({
	id: 'caush_prowler_gone',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,8)+(swait(caush,1)|admin())'),
	first: 'begin',
	pnj: NOBODY(),
	phases: phases('prowlerGone', [
		['begin', ['pigeon'], FAST],
		['pigeon', ['note']],
		['note', [], { ...FAST, effects: [scenario(9)] }]
	]),
	links: links('prowlerGone', [['pigeon'], ['note']])
});

// 9 — La puerta se cerró: la nota del Merodeador y la esquirla apagada.
export const caushProwlerNoteDialog = defineDialog({
	id: 'caush_prowler_note',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,9)'),
	first: 'begin',
	pnj: NOBODY(),
	phases: phases('prowlerNote', [
		['begin', ['eclat'], FAST],
		['eclat', ['note'], { effects: [{ type: 'collection', collection: MAGNET }] }],
		['note', [], { ...FAST, effects: [scenario(10)] }]
	]),
	links: links('prowlerNote', [['eclat'], ['note']])
});

// 10 — El Rey pone a prueba al Dino contra un Rokky oscuro.
export const caushKingRechargeDialog = defineDialog({
	id: 'caush_king_recharge',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: KING_NAME,
	cond: c('scenario(caush,10)'),
	first: 'begin',
	pnj: KING,
	phases: phases('kingRecharge', [
		['begin', ['recharge']],
		['recharge', ['else']],
		['else', ['ben']],
		['ben', ['action']],
		['action', ['baston']],
		['baston', ['go', 'nogo']],
		['nogo', []],
		['fight', [], fight(['darkia'])],
		// El avance va en fight_win: se guarda al ganar aunque el Dino caiga o se cierre la conversación.
		['fight_win', ['ouep'], { textId: 'go', effects: [scenario(11)] }],
		['ouep', []]
	]),
	links: links('kingRecharge', [
		['recharge'],
		['else'],
		['ben'],
		['action'],
		['baston'],
		['go', 'fight'],
		['nogo'],
		['ouep']
	])
});

// 11 — Hay que recargar la esquirla en los Pilones de Magnetita.
export const caushKingPylonsDialog = defineDialog({
	id: 'caush_king_pylons',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: KING_NAME,
	cond: c('scenario(caush,11)'),
	first: 'begin',
	pnj: KING,
	phases: phases('kingPylons', [
		['begin', ['how']],
		['how', ['pylone']],
		['pylone', [], { effects: [scenario(12)] }]
	]),
	links: links('kingPylons', [['how'], ['pylone']])
});

// 12 — Pilones: la esquirla se queda sobre el zócalo (sin ella, mejor evitar el sifón).
export const caushPylonsDialog = defineDialog({
	id: 'caush_pylons',
	place: PlaceEnum.PYLONES_DE_MAGNETITES,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,12)'),
	first: 'begin',
	pnj: NOBODY('2'),
	phases: phases('pylons', [
		['begin', ['syph'], FAST],
		['syph', [], { effects: [{ type: 'removeCollection', collection: MAGNET }, scenario(13)] }]
	]),
	links: links('pylons', [['syph']])
});

// 13 — Un día después: la esquirla vuelve a brillar.
export const caushPylonsWaitDialog = defineDialog({
	id: 'caush_pylons_wait',
	place: PlaceEnum.PYLONES_DE_MAGNETITES,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,13)+(swait(caush,24)|admin())'),
	first: 'begin',
	pnj: NOBODY('2'),
	phases: phases('pylonsWait', [
		['begin', ['porte'], FAST],
		['porte', [], { effects: [{ type: 'collection', collection: MAGNET }, scenario(14)] }]
	]),
	links: links('pylonsWait', [['porte']])
});

// 14 — La esquirla entreabre la puerta... y se apaga otra vez.
export const caushGateDialog = defineDialog({
	id: 'caush_gate',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,14)'),
	first: 'begin',
	pnj: NOBODY(),
	phases: phases('gate', [
		['begin', ['ouvre', 'nouvre'], FAST],
		['nouvre', [], FAST],
		['ouvre', ['clan'], FAST],
		['clan', ['force'], FAST],
		['force', [], { ...FAST, effects: [scenario(15)] }]
	]),
	links: links('gate', [['ouvre'], ['nouvre'], ['clan'], ['force']])
});

// 15 — La fuerza bruta: hay que reunir 14 Dinos.
export const caushKingForceDialog = defineDialog({
	id: 'caush_king_force',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: KING_NAME,
	cond: c('scenario(caush,15)'),
	first: 'begin',
	pnj: KING,
	phases: phases('kingForce', [
		['begin', ['soluce']],
		['soluce', ['brute']],
		['brute', [], { effects: [scenario(16)] }]
	]),
	links: links('kingForce', [['soluce'], ['brute']])
});

// 16 — La unión hace la fuerza: el Dino se pone en formación frente a la puerta.
export const caushUnionDialog = defineDialog({
	id: 'caush_union',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,16)'),
	first: 'begin',
	pnj: NOBODY(),
	phases: phases('union', [
		['begin', ['ok', 'ko']],
		['ko', [], FAST],
		['ok', [], { ...FAST, effects: [{ type: 'caushUnion' }] }]
	]),
	links: links('union', [['ko'], ['ok']])
});

// 17+ — La puerta cayó.
export const caushGateOpenDialog = defineDialog({
	id: 'caush_gate_open',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,17+)'),
	first: 'begin',
	pnj: NOBODY(),
	phases: phases('gateOpen', [['begin', [], FAST]]),
	links: {}
});

// Acrópolis: Gégé Lechton y su nieta (caushville.xml). Las conversaciones de la búsqueda se inyectan aquí.
const LECHTON_NAME = `${NAMES}.lechton`;
const AGATHE_NAME = `${NAMES}.agathe`;
export const caushVilleLechtonDialog = defineDialog({
	id: 'caush_ville_lechton',
	place: PlaceEnum.CACROP,
	name: LECHTON_NAME,
	cond: c('scenario(caush,42-)'),
	first: 'begin',
	pnj: pnj('lechton'),
	phases: phases('villeLechton', [['begin', [], FAST]]),
	links: {}
});

export const caushVilleAgatheDialog = defineDialog({
	id: 'caush_ville_agathe',
	place: PlaceEnum.CACROP,
	name: AGATHE_NAME,
	cond: c('scenario(caush,19+)+scenario(caush,42-)'),
	first: 'begin',
	pnj: pnj('agathe'),
	phases: phases('villeAgathe', [['begin', [], FAST]]),
	links: {}
});

export const caushVilleLechtonAfterDialog = defineDialog({
	id: 'caush_ville_lechton_after',
	place: PlaceEnum.CACROP,
	name: LECHTON_NAME,
	cond: c('scenario(caush,43+)'),
	first: 'begin',
	pnj: pnj('lechton', '1', 'sour'),
	phases: phases('villeLechtonAfter', [
		['begin', ['salut'], FAST],
		['salut', []]
	]),
	links: links('villeLechtonAfter', [['salut']])
});

export const caushVilleAgatheAfterDialog = defineDialog({
	id: 'caush_ville_agathe_after',
	place: PlaceEnum.CACROP,
	name: AGATHE_NAME,
	cond: c('scenario(caush,43+)'),
	first: 'begin',
	pnj: pnj('agathe', '1', 'normal'),
	phases: phases('villeAgatheAfter', [['begin', [], FAST]]),
	links: {}
});

const lechtonInject = (linkId: string) => [{ dialogId: 'caush_ville_lechton', phaseId: 'begin', linkIds: [linkId] }];

// 16 — Gégé Lechton cuenta la historia de los Colosos y pide buscar a su nieta.
export const caushLechtonDialog = defineDialog({
	id: 'caush_lechton',
	place: PlaceEnum.CACROP,
	name: LECHTON_NAME,
	cond: c('scenario(caush,16)'),
	pnj: pnj('lechton'),
	phases: phases('lechton', [
		['ville', ['titan']],
		['titan', ['peur']],
		['peur', ['heros']],
		['heros', ['door']],
		['door', ['tache', 'notache']],
		['notache', []],
		['tache', ['count']],
		['count', [], { ...FAST, effects: [scenario(17)] }]
	]),
	links: links('lechton', [['ville'], ['titan'], ['peur'], ['heros'], ['door'], ['tache'], ['notache'], ['count']]),
	inject: lechtonInject('ville')
});

// 17 — Buscar a la niña por la ciudad: el Pozo es el único sitio que hace avanzar.
const AGATHE_SEARCH: Array<[id: string, key: string, place: PlaceEnum, background: string]> = [
	['caush_agathe_cporte', 'agatheCporte', PlaceEnum.CPORTE, '4'],
	['caush_agathe_ctecno', 'agatheCtecno', PlaceEnum.CTECNO, '5'],
	['caush_agathe_ccrane', 'agatheCcrane', PlaceEnum.CCRANE, '3']
];
export const caushAgatheSearchDialogs = AGATHE_SEARCH.map(([id, key, place, background]) =>
	defineDialog({
		id,
		place,
		name: `${NAMES}.dots`,
		cond: c('scenario(caush,17)'),
		first: 'begin',
		pnj: pnj('agathe', background, 'hide'),
		phases: phases(key, [
			['begin', ['plus'], FAST],
			['plus', [], FAST]
		]),
		links: links(key, [['plus']])
	})
);

export const caushAgatheCpuitsDialog = defineDialog({
	id: 'caush_agathe_cpuits',
	place: PlaceEnum.CPUITS,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,17)'),
	first: 'begin',
	pnj: pnj('agathe', '2', 'hide'),
	phases: phases('agatheCpuits', [
		['begin', ['plus'], FAST],
		['plus', [], { ...FAST, effects: [scenario(18)] }]
	]),
	links: links('agatheCpuits', [['plus']])
});

// 18 — Un Coloso (Serpether) ataca en el Pozo; la niña aparece.
export const caushAgatheFoundDialog = defineDialog({
	id: 'caush_agathe_found',
	place: PlaceEnum.CPUITS,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,18)'),
	first: 'begin',
	pnj: pnj('agathe', '2', 'hide'),
	phases: phases('agatheFound', [
		['begin', ['voila'], FAST],
		['voila', ['gaaah']],
		['fight', [], fight(['serpe2'])],
		// El avance va en fight_win: se guarda al terminar el combate aunque el Dino caiga o se cierre la conversación.
		['fight_win', ['alors'], { ...FAST, textId: 'gaaah', effects: [scenario(19)] }],
		['alors', ['fille'], { name: AGATHE_NAME, pnj: { frame: 'peur' } }],
		['fille', [], { ...FAST, pnj: { frame: 'peur' } }]
	]),
	links: links('agatheFound', [['voila'], ['gaaah', 'fight'], ['alors'], ['fille']])
});

// 19 — Lechton recupera a su nieta.
export const caushLechtonThanksDialog = defineDialog({
	id: 'caush_lechton_thanks',
	place: PlaceEnum.CACROP,
	name: LECHTON_NAME,
	cond: c('scenario(caush,19)'),
	pnj: pnj('lechton'),
	phases: phases('lechtonThanks', [
		['merci', ['chut']],
		['chut', [], { ...FAST, effects: [scenario(20)] }]
	]),
	links: links('lechtonThanks', [['merci'], ['chut']]),
	inject: lechtonInject('merci')
});

/*
 * Parte 2: pasos 20 a 26. Las amazonas de la Pirámide (amazones.xml), Sofía (sofia.xml) y las
 * respuestas de Sofía cuando las seis misiones de las amazonas están hechas (caushemesh.xml).
 * - «No tienes nada que la satisfaga» se muestra si no se tiene ninguna de las tres joyas: el
 *   original solo miraba el anillo (`!hasingr(art1)`).
 */
const CASSANDRE_NAME = `${NAMES}.cassandre`;
const CHRYSANTHE_NAME = `${NAMES}.chrysanthe`;
const SOFIA_NAME = `${NAMES}.sofia`;
const MISSIONS: Partial<DialogPhaseDefinition> = { text: '', special: [{ type: 'missions', group: 'amazon' }] };
/** Joyas que acepta Cassandra (MT art1, art2, art3), con su id de ingrediente. */
const JEWELS: Array<[link: string, ingredient: string, ingredientId: number]> = [
	['got1', 'vieil_anneau_precieux', 20],
	['got2', 'calice_cisele', 21],
	['got3', 'collier_karat', 22]
];

// 21 → 22 — Crisantina deja entrar en el palacio cuando Cassandra ya tiene su joya.
export const caushChrysantheDialog = defineDialog({
	id: 'caush_chrysanthe',
	place: PlaceEnum.CPYRA1,
	name: CHRYSANTHE_NAME,
	cond: c('scenario(caush,42-)'),
	first: 'begin',
	pnj: pnj('chrysanthe'),
	phases: phases('chrysanthe', [
		['begin', ['hein', 'mission', 'comin']],
		['hein', ['sieste']],
		['sieste', ['bon', 'nobon', 'mission']],
		['nobon', [], FAST],
		['bon', [], { effects: [scenario(22)] }],
		['comin', []],
		['mission', [], MISSIONS]
	]),
	links: links('chrysanthe', [
		['hein', undefined, 'scenario(caush,25-)'],
		['sieste'],
		['bon', undefined, 'scenario(caush,21)'],
		['nobon', undefined, '!scenario(caush,21)'],
		['mission', undefined, 'scenario(caush,25+)'],
		['comin', undefined, 'scenario(caush,25+)']
	])
});

// 20 → 21 — Cassandra quiere una joya; 24 → 25 — da la lista de misiones de las amazonas.
export const caushCassandreDialog = defineDialog({
	id: 'caush_cassandre',
	place: PlaceEnum.CPYRA1,
	name: CASSANDRE_NAME,
	cond: c('scenario(caush,42-)'),
	first: 'begin',
	pnj: pnj('cassandre'),
	phases: phases('cassandre', [
		['begin', ['quoi']],
		['quoi', ['chic', 'mission', 'comin']],
		['chic', ['dodo']],
		['dodo', ['bribe', 'nobribe', 'cadeau', 'mission']],
		['bribe', ['got1', 'got2', 'got3', 'nogot']],
		['nogot', []],
		['nobribe', ['nan']],
		['nan', []],
		...JEWELS.map(([id, , ingredientId]): [string, string[], Partial<DialogPhaseDefinition> & { textId?: string }] => [
			id,
			[],
			{ ...FAST, special: [{ type: 'useIngredient', ingredientId, count: 1 }], effects: [scenario(21)] }
		]),
		['cadeau', ['easy']],
		['easy', ['mission'], { effects: [scenario(25)] }],
		['comin', []],
		['mission', [], MISSIONS]
	]),
	links: links('cassandre', [
		['quoi'],
		['chic', undefined, 'scenario(caush,25-)'],
		['dodo'],
		['bribe', undefined, 'scenario(caush,20)'],
		['nobribe', undefined, '!scenario(caush,20)'],
		['cadeau', undefined, 'scenario(caush,24)'],
		...JEWELS.map(([id, ingredient]): [string, string, string] => [id, id, `hasingr(${ingredient})`]),
		['nogot', undefined, JEWELS.map(([, ingredient]) => `!hasingr(${ingredient})`).join('+')],
		['nan'],
		['easy'],
		['mission', undefined, 'scenario(caush,25+)'],
		['comin', undefined, 'scenario(caush,25+)']
	])
});

// 43+ — Las amazonas se quedan solas en la Pirámide y siguen dando misiones.
export const caushChrysantheAfterDialog = defineDialog({
	id: 'caush_chrysanthe_after',
	place: PlaceEnum.CPYRA1,
	name: CHRYSANTHE_NAME,
	cond: c('scenario(caush,43+)'),
	first: 'begin',
	pnj: pnj('chrysanthe'),
	phases: phases('chrysantheAfter', [
		['begin', ['mission']],
		['mission', [], MISSIONS]
	]),
	links: links('chrysantheAfter', [['mission']])
});

export const caushCassandreAfterDialog = defineDialog({
	id: 'caush_cassandre_after',
	place: PlaceEnum.CPYRA1,
	name: CASSANDRE_NAME,
	cond: c('scenario(caush,43+)'),
	first: 'begin',
	pnj: pnj('cassandre'),
	phases: phases('cassandreAfter', [
		['begin', ['mission']],
		['mission', [], MISSIONS]
	]),
	links: links('cassandreAfter', [['mission']])
});

// 22 → 24 — Sofía, la guardiana, despierta; el Merodeador vuelve y ella lo echa a golpes.
const SOFIA = (frame: string): Partial<DialogPnj> => ({ gfx: 'sofia', frame, background: '1' });
const PROWLER = (frame: string): Partial<DialogPnj> => ({ gfx: 'rodeur3', frame, background: '3' });
export const caushSofiaDialog = defineDialog({
	id: 'caush_sofia',
	place: PlaceEnum.CPYRA2,
	name: SOFIA_NAME,
	cond: c('!scenario(caush,36)+!scenario(caush,37)+!scenario(caush,38)+scenario(caush,42-)'),
	first: 'begin',
	pnj: pnj('sofia', '1', 'nocare'),
	phases: phases('sofia', [
		['begin', ['rah', 'niveau', 'ether'], FAST],
		['rah', ['dsl']],
		['dsl', ['pardon'], { pnj: SOFIA('silence') }],
		['pardon', ['rod', 'norod', 'ouille']],
		['norod', [], FAST],
		['rod', ['tg'], FAST],
		['tg', ['oups'], { name: 'npc.rodeur.name', pnj: PROWLER('wrap') }],
		['oups', ['degage'], { pnj: SOFIA('silence') }],
		['degage', ['mais'], { name: 'npc.rodeur.name', pnj: PROWLER('unwrap') }],
		// Sofía pelea al lado del Dino contra el Merodeador (MT: fight="rodeur|sofia").
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['rodeur'], friends: ['sofia'] }] }],
		['fight_win', ['ouille'], { textId: 'mais', effects: [scenario(23)] }],
		['ouille', ['pouf'], { name: 'npc.rodeur.name', pnj: PROWLER('stun') }],
		['pouf', [], { effects: [scenario(24)] }],
		// 28+ — Sofía rompe el límite del nivel 50 (fx lvlup1) y, después, baña al Dino en éter (fx newski).
		['niveau', ['yes', 'no'], { pnj: SOFIA('fixe') }],
		['yes', ['ether'], { pnj: SOFIA('fixe'), effects: [{ type: 'effect', effect: 'lvlup1' }] }],
		['ether', ['newskill', 'no2'], { pnj: SOFIA('fixe') }],
		['newskill', [], { pnj: SOFIA('fixe'), effects: [{ type: 'effect', effect: 'newski' }] }],
		['no', [], { pnj: SOFIA('fixe') }],
		['no2', [], { pnj: SOFIA('fixe') }]
	]),
	links: links('sofia', [
		['rah'],
		['niveau', undefined, `!fx(lvlup1)+level(50)+scenario(caush,28+)`],
		['ether', undefined, `fx(lvlup1)+!fx(newski)+level(50)+scenario(caush,28+)`],
		['yes', undefined, undefined, undefined, true],
		['no', undefined, undefined, undefined, true],
		['newskill', undefined, undefined, undefined, true],
		['no2', undefined, undefined, undefined, true],
		['dsl'],
		['pardon'],
		['rod', undefined, 'scenario(caush,22)'],
		['norod', undefined, '!scenario(caush,22)'],
		['tg'],
		['oups'],
		['degage'],
		['mais', 'fight'],
		['ouille', undefined, 'scenario(caush,23)'],
		['pouf']
	])
});

// 25 → 26 — Con las seis misiones hechas, Sofía responde a las preguntas sobre Caushemesh.
export const caushSofiaAnswersDialog = defineDialog({
	id: 'caush_sofia_answers',
	place: PlaceEnum.CPYRA2,
	name: SOFIA_NAME,
	cond: c('scenario(caush,25)+mission(gifta)'),
	pnj: pnj('sofia', '1', 'fixe'),
	phases: phases('sofiaAnswers', [
		['mdone', ['story']],
		['story', ['cata', 'colosse', 'sofia', 'brume', 'maitre', 'fin']],
		['cata', ['ether']],
		['ether', ['cata', 'colosse', 'sofia', 'brume', 'maitre', 'fin']],
		['colosse', ['cata', 'colosse', 'sofia', 'brume', 'maitre', 'fin']],
		['sofia', ['palais']],
		['palais', ['cata', 'colosse', 'sofia', 'brume', 'maitre', 'fin']],
		['brume', ['cata', 'colosse', 'sofia', 'brume', 'maitre', 'fin']],
		['maitre', ['cata', 'colosse', 'sofia', 'brume', 'maitre', 'fin'], { effects: [{ type: 'tag', name: 'qte5' }] }],
		['fin', ['avant'], { pnj: { frame: 'nocare' } }],
		['avant', [], { ...FAST, pnj: { frame: 'nocare' }, effects: [scenario(26)] }]
	]),
	links: links('sofiaAnswers', [
		['mdone'],
		['story'],
		['cata'],
		['ether'],
		['colosse'],
		['sofia'],
		['palais'],
		['brume'],
		['maitre'],
		['fin', undefined, 'tag(qte5)'],
		['avant']
	]),
	inject: [{ dialogId: 'caush_sofia', phaseId: 'begin', linkIds: ['mdone'] }]
});

/*
 * Parte 3: pasos 26 a 32. El último maestro de Caushemesh en el Complejo de Extracción, el
 * Behemotin que lo aplasta, la caza de los tres Colosos y la confesión de Sofía (caushemesh.xml).
 * - El maestro (`gfx="master"`) no tiene SWF en el original: es un retrato fijo (img/pnj/master.webp),
 *   así que sus `frame` no cambian la imagen.
 * - Los pasos 29, 30 y 31 no son diálogo: cada Coloso eliminado suma uno (ver caushColossus.ts).
 * - El Rey felicita a cualquier Dino: el original lo escondía a los Rocky (`!race(rocky)`), una
 *   condición que el servidor todavía no evalúa.
 * - El baño de éter solo pone el estado `newski`: aquí el árbol de habilidades depende de ese
 *   estado, no de la habilidad marcadora `lvlup` del original.
 */
const MASTER: DialogPnj = { image: true, gfx: 'master', frame: '', background: '' };
const PROWLER_LAB = (frame: string): Partial<DialogPnj> => ({ image: false, gfx: 'rodeur3', frame, background: '4' });
const PROWLER_TALKS = (frame: string): Partial<DialogPhaseDefinition> => ({
	name: 'npc.rodeur.name',
	pnj: PROWLER_LAB(frame)
});

// 26 → 27 — El Viejo Égard, empapado de éter; el Merodeador descubre que ya no tiene amos.
export const caushEgardDialog = defineDialog({
	id: 'caush_egard',
	place: PlaceEnum.CEXTRA,
	name: `${NAMES}.egard`,
	cond: c('scenario(caush,26)'),
	first: 'begin',
	pnj: MASTER,
	phases: phases('egard', [
		['begin', ['brume'], FAST],
		['brume', ['bah']],
		['bah', ['rodeur']],
		['rodeur', ['arf'], PROWLER_TALKS('fixe')],
		['arf', ['fou']],
		['fou', ['ether'], PROWLER_TALKS('susp')],
		['ether', ['ben']],
		['ben', ['war'], PROWLER_TALKS('stun')],
		['war', ['machine'], PROWLER_TALKS('stun')],
		// En el original esta fase se llama «fight», pero es solo texto: el combate es el del paso 27.
		['machine', [], { ...FAST, textId: 'fight', effects: [scenario(27)] }]
	]),
	links: links('egard', [
		['brume'],
		['bah'],
		['rodeur'],
		['arf'],
		['fou'],
		['ether'],
		['ben'],
		['war'],
		['machine', 'machine', undefined, 'fight']
	])
});

// 27 → 28 — El Maestro caído sube el caudal; un Behemotin (behem2, «nodead») lo aplasta todo.
export const caushFallenMasterDialog = defineDialog({
	id: 'caush_fallen_master',
	place: PlaceEnum.CEXTRA,
	name: `${NAMES}.master`,
	cond: c('scenario(caush,27)'),
	first: 'begin',
	pnj: MASTER,
	phases: phases('fallenMaster', [
		['begin', ['stop']],
		['fight', [], fight(['behem2'])],
		['fight_win', [], { ...FAST, textId: 'stop', effects: [scenario(28)] }]
	]),
	links: links('fallenMaster', [['stop', 'fight']])
});

// 28 a 31 — Sofía manda cazar a los tres Colosos y dice dónde están.
export const caushSofiaColossiDialog = defineDialog({
	id: 'caush_sofia_colossi',
	place: PlaceEnum.CPYRA2,
	name: SOFIA_NAME,
	cond: c('scenario(caush,28+)+scenario(caush,31-)'),
	pnj: pnj('sofia', '1', 'fixe'),
	// Las fases inyectadas no heredan el retrato de este diálogo: cada una lleva el suyo.
	phases: phases('sofiaColossi', [
		['master', ['tout'], { pnj: SOFIA('fixe') }],
		['tout', ['colosse'], { pnj: SOFIA('silence'), effects: [{ type: 'tag', name: 'jump' }] }],
		['colosse', ['autaf'], { pnj: SOFIA('fixe') }],
		['autaf', [], { ...FAST, pnj: SOFIA('fixe') }]
	]),
	links: links('sofiaColossi', [['master'], ['tout'], ['colosse', undefined, 'tag(jump)'], ['autaf']]),
	inject: [{ dialogId: 'caush_sofia', phaseId: 'begin', linkIds: ['master', 'colosse'] }]
});

// 31+ — El Rey de los Rokkys felicita al Dino (y, con Caushemesh a salvo, otra vez).
export const caushKingPeaceDialog = defineDialog({
	id: 'caush_king_peace',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: KING_NAME,
	cond: c('scenario(caush,31+)'),
	first: 'begin',
	pnj: KING,
	phases: phases('kingPeace', [
		['begin', ['gg', 'caushdone'], FAST],
		['gg', ['paix']],
		['paix', [], FAST],
		['caushdone', []]
	]),
	links: links('kingPeace', [
		['gg', undefined, 'scenario(caush,42-)'],
		['caushdone', undefined, 'scenario(caush,43+)'],
		['paix']
	])
});

// 31 → 32 — Sin Colosos, Sofía confiesa que busca a su marido: Mandrágora (hace falta la colección `quetzu`).
export const caushSofiaDoneDialog = defineDialog({
	id: 'caush_sofia_done',
	place: PlaceEnum.CPYRA2,
	name: SOFIA_NAME,
	cond: c('scenario(caush,31)'),
	pnj: pnj('sofia', '1', 'fixe'),
	phases: phases('sofiaDone', [
		['done', ['chien'], { pnj: SOFIA('fixe') }],
		['chien', ['job', 'end'], { pnj: SOFIA('fixe') }],
		['end', [], { ...FAST, pnj: SOFIA('fixe') }],
		['job', ['mandra'], { pnj: SOFIA('fixe') }],
		['mandra', ['choc'], { pnj: SOFIA('fixe') }],
		['choc', ['obvious'], { pnj: SOFIA('fixe') }],
		['obvious', ['ouch'], { pnj: SOFIA('fixe') }],
		['ouch', [], { ...FAST, pnj: SOFIA('fixe'), effects: [scenario(32)] }]
	]),
	links: links('sofiaDone', [
		['done'],
		['chien'],
		['job', undefined, 'collec(quetzu)'],
		['end'],
		['mandra'],
		['choc'],
		['obvious'],
		['ouch']
	]),
	inject: [{ dialogId: 'caush_sofia', phaseId: 'begin', linkIds: ['done'] }]
});

/*
 * Parte 4: pasos 32 a 37. Mandrágora, la flaureola y el reencuentro con Sofía (caushemesh.xml,
 * «Partie 4 Mandragore et la gardienne de Caushemesh Sofia»).
 * - En la villa, el original inyectaba la conversación en el diálogo de siempre de Mandrágora. Aquí
 *   un combate no puede vivir en un diálogo inyectado (no habría vuelta a `fight_win`), así que en los
 *   pasos 32 y 33 Mandrágora tiene una conversación propia y la de siempre se esconde (ver
 *   nimba2_mandra_villa). Empieza con la misma frase de bienvenida.
 * - `fruit4` del original es la flaureola.
 */
const MANDRAGORE_NAME = `${NAMES}.mandragore`;
const MANDRAGORE = (frame: string, background: string): DialogPnj => pnj('mandragore', background, frame);
const FLAUREOLE_INGREDIENT_ID = 31;

// 32 → 33 — Villa: Mandrágora no quiere ver a Sofía... hasta que pierde el combate.
export const caushMandraVillaDialog = defineDialog({
	id: 'caush_mandra_villa',
	place: PlaceEnum.VILLA,
	name: MANDRAGORE_NAME,
	cond: c('scenario(caush,32)|scenario(caush,33)'),
	first: 'begin',
	pnj: MANDRAGORE('glou', '5'),
	phases: phases('mandraVilla', [
		['begin', ['caush', 'fond'], { ...FAST, text: 'npc.nimbao.n2_mandraVilla.dialog.begin' }],
		['caush', ['gloup'], { pnj: { frame: 'bla' } }],
		['gloup', ['letsgo'], { pnj: { frame: 'bla' } }],
		['letsgo', ['bienvu'], { pnj: { frame: 'bla' } }],
		['bienvu', ['fight'], { pnj: { frame: 'bla' } }],
		['fight', [], fight(['mandr3'])],
		['fight_win', ['fond'], { textId: 'fight', pnj: { frame: 'bla' }, effects: [scenario(33)] }],
		['fond', ['go'], { pnj: { frame: 'rire' } }],
		['go', [], FAST]
	]),
	links: links('mandraVilla', [
		['caush', undefined, 'scenario(caush,32)'],
		['gloup'],
		['letsgo'],
		['bienvu'],
		['fight'],
		['fond', undefined, 'scenario(caush,33)'],
		['go']
	])
});

// 33 → 34 — Puertas de Caushemesh: Mandrágora ve la puerta derribada.
export const caushMandraGateDialog = defineDialog({
	id: 'caush_mandra_gate',
	place: PlaceEnum.PORTES_DE_CAUSHEMESH,
	name: MANDRAGORE_NAME,
	cond: c('scenario(caush,33)'),
	first: 'begin',
	pnj: MANDRAGORE('glou', '11'),
	phases: phases('mandraGate', [
		['begin', ['paf']],
		['paf', [], { effects: [scenario(34)] }]
	]),
	links: links('mandraGate', [['paf']])
});

// 34 → 35 — Ante la pirámide: hace falta un regalo, una flor de Nimbao.
export const caushMandraGiftDialog = defineDialog({
	id: 'caush_mandra_gift',
	place: PlaceEnum.CPYRA1,
	name: MANDRAGORE_NAME,
	cond: c('scenario(caush,34)'),
	first: 'begin',
	pnj: MANDRAGORE('serieuxbla', '10'),
	phases: phases('mandraGift', [
		['begin', ['cadeau']],
		['cadeau', ['idee']],
		['idee', [], { ...FAST, pnj: { frame: 'glou' }, effects: [scenario(35)] }]
	]),
	links: links('mandraGift', [['cadeau'], ['idee']])
});

// 35 → 36 — Mandrágora presume ante las amazonas; con la flaureola entra al palacio.
export const caushMandraFlowerDialog = defineDialog({
	id: 'caush_mandra_flower',
	place: PlaceEnum.CPYRA1,
	name: MANDRAGORE_NAME,
	cond: c('scenario(caush,35)'),
	first: 'begin',
	pnj: MANDRAGORE('rire', '10'),
	phases: phases('mandraFlower', [
		['begin', ['nofound', 'found'], FAST],
		['nofound', ['moue'], { pnj: { frame: 'bla' } }],
		['moue', ['resigne'], { pnj: { frame: 'bla' } }],
		['resigne', ['snif'], { pnj: { frame: 'bla' } }],
		['snif', ['tss'], { pnj: { frame: 'bla' } }],
		['tss', [], { ...FAST, pnj: { frame: 'glou' } }],
		['found', ['motiv'], { pnj: { frame: 'serieuxbla' } }],
		// La flor se entrega en la última fase, junto con el avance (el original lo hacía en `found`).
		[
			'motiv',
			[],
			{
				...FAST,
				pnj: { frame: 'glou' },
				special: [{ type: 'useIngredient', ingredientId: FLAUREOLE_INGREDIENT_ID, count: 1 }],
				effects: [scenario(36)]
			}
		]
	]),
	links: links('mandraFlower', [
		['nofound', undefined, '!hasingr(flaureole)'],
		['found', undefined, 'hasingr(flaureole)'],
		['moue'],
		['resigne'],
		['snif'],
		['tss'],
		['motiv', undefined, 'hasingr(flaureole)']
	])
});

// 36 → 37 — Sala del trono: «¿Poupougnette?»... «¿Mandrachou?». Sofía y Mandrágora, juntos otra vez.
const MANDRAGORE_THRONE = (frame: string): Partial<DialogPhaseDefinition> => ({
	name: MANDRAGORE_NAME,
	pnj: MANDRAGORE(frame, '9')
});
export const caushSofiaReunionDialog = defineDialog({
	id: 'caush_sofia_reunion',
	place: PlaceEnum.CPYRA2,
	name: SOFIA_NAME,
	cond: c('scenario(caush,36)'),
	first: 'begin',
	pnj: pnj('sofia', '1', 'fixe'),
	phases: phases('sofiaReunion', [
		['begin', ['pouf']],
		['pouf', ['joke'], { name: `${NAMES}.dots`, pnj: MANDRAGORE('parti', '9') }],
		['joke', ['la']],
		['la', ['poupougne'], MANDRAGORE_THRONE('serieuxbla')],
		['poupougne', ['raison'], { pnj: SOFIA('happy') }],
		['raison', ['heure']],
		['heure', ['dsl'], { pnj: SOFIA('silence') }],
		['dsl', ['menteur'], MANDRAGORE_THRONE('serieuxbla')],
		['menteur', ['voyage']],
		['voyage', ['bon'], MANDRAGORE_THRONE('serieuxbla')],
		['bon', ['good'], { pnj: SOFIA('happy') }],
		['good', [], { ...FAST, effects: [scenario(37)] }]
	]),
	links: links('sofiaReunion', [
		['pouf'],
		['joke'],
		['la'],
		['poupougne'],
		['raison'],
		['heure'],
		['dsl'],
		['menteur'],
		['voyage'],
		['bon'],
		['good']
	])
});

/*
 * Parte 5: pasos 37 a 44. La reconciliación, Belius y Taurus en el Complejo de Extracción y el final
 * (caushemesh.xml, «Partie 5 La réconciliation» y «Fin de la quête»; sofia.xml, Sofía en la Villa).
 * - Como en el original, cada combate sube de paso al vencer (`fight_win`): así la victoria no se pierde
 *   si el Dino cae o se cierra la conversación antes de terminarla.
 * - La recompensa final (`collec(caush)`) es la colección `caush`, el Muñeco Mandrágora.
 * - Belius no tenía retrato en el juego: es el SWF original (public/swf/belius.swf).
 * - Taurus usa los nombres que ya tenía en la introducción (npc.intro.names.taurus y .unknown).
 */
const BELIUS_NAME = `${NAMES}.belius`;
const TAURUS_NAME = 'npc.intro.names.taurus';
const BELIUS = (frame: string): DialogPnj => pnj('belius', '1', frame);
const TAURUS = (frame: string): Partial<DialogPnj> => ({ gfx: 'taurus', frame, background: '1' });

// 37 → 38 — Al día siguiente, las amazonas cuentan la noche de jaleo en el palacio.
const NIGHT_COND = '(scenario(caush,37)|scenario(caush,38))+(swait(caush,24)|admin())';
export const caushCassandreNightDialog = defineDialog({
	id: 'caush_cassandre_night',
	place: PlaceEnum.CPYRA1,
	name: CASSANDRE_NAME,
	cond: c(NIGHT_COND),
	pnj: pnj('cassandre'),
	phases: phases('cassandreNight', [
		['super', [], { pnj: { gfx: 'cassandre', frame: 'speak', background: '1' }, effects: [scenario(38)] }]
	]),
	links: links('cassandreNight', [['super']]),
	inject: [{ dialogId: 'caush_cassandre', phaseId: 'begin', linkIds: ['super'] }]
});

export const caushChrysantheNightDialog = defineDialog({
	id: 'caush_chrysanthe_night',
	place: PlaceEnum.CPYRA1,
	name: CHRYSANTHE_NAME,
	cond: c(NIGHT_COND),
	pnj: pnj('chrysanthe'),
	phases: phases('chrysantheNight', [
		['super', [], { pnj: { gfx: 'chrysanthe', frame: 'speak', background: '1' }, effects: [scenario(38)] }]
	]),
	links: links('chrysantheNight', [['super']]),
	inject: [{ dialogId: 'caush_chrysanthe', phaseId: 'begin', linkIds: ['super'] }]
});

// 38 → 39 — Sala del trono: la resaca de los enamorados; Sofía le pone un collar a Mandrágora.
export const caushMandraHangoverDialog = defineDialog({
	id: 'caush_mandra_hangover',
	place: PlaceEnum.CPYRA2,
	name: MANDRAGORE_NAME,
	cond: c('scenario(caush,38)'),
	first: 'begin',
	pnj: MANDRAGORE('glou', '9'),
	phases: phases('mandraHangover', [
		['begin', ['love'], FAST],
		['love', ['oeil']],
		['oeil', ['hep']],
		['hep', ['collier'], { name: SOFIA_NAME, pnj: SOFIA('fixe') }],
		['collier', ['chien']],
		['chien', [], { ...FAST, effects: [scenario(39)] }]
	]),
	links: links('mandraHangover', [['love'], ['oeil'], ['hep'], ['collier'], ['chien']])
});

// 39 → 40 — Sofía siente ondas negativas que vienen de Caushemesh y manda al Dino a mirar.
const MANDRAGORE_PARTY = (frame: string): Partial<DialogPhaseDefinition> => ({
	name: MANDRAGORE_NAME,
	pnj: MANDRAGORE(frame, '9')
});
export const caushSofiaPartyDialog = defineDialog({
	id: 'caush_sofia_party',
	place: PlaceEnum.CPYRA2,
	name: SOFIA_NAME,
	cond: c('scenario(caush,39)'),
	pnj: pnj('sofia', '1', 'fixe'),
	// Fases inyectadas en la conversación de siempre de Sofía: cada una lleva su retrato.
	phases: phases('sofiaParty', [
		['love', ['but'], { pnj: SOFIA('fixe') }],
		['but', ['faille'], { pnj: SOFIA('fixe') }],
		['faille', ['courage'], MANDRAGORE_PARTY('serieuxbla')],
		['courage', ['demerde'], { pnj: SOFIA('fixe') }],
		['demerde', [], { ...FAST, ...MANDRAGORE_PARTY('glou'), effects: [scenario(40)] }]
	]),
	links: links('sofiaParty', [['love'], ['but'], ['faille'], ['courage'], ['demerde']]),
	inject: [{ dialogId: 'caush_sofia', phaseId: 'begin', linkIds: ['love'] }]
});

// 40 → 41 — Complejo de Extracción: Belius sale de la grieta; tras vencerlo aparece Taurus.
export const caushBeliusDialog = defineDialog({
	id: 'caush_belius',
	place: PlaceEnum.CEXTRA,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,40)'),
	first: 'begin',
	pnj: BELIUS('blabla'),
	phases: phases('beliusRise', [
		['begin', ['monstre'], { ...FAST, pnj: { frame: 'stop' } }],
		['monstre', ['moi']],
		['moi', ['baston']],
		['fight', [], fight(['belius'])],
		// Como en el original, el paso 41 llega al vencer: se guarda aunque el Dino caiga o se cierre la conversación.
		['fight_win', ['surprise'], { textId: 'baston', effects: [scenario(41)] }],
		['surprise', ['aide'], { name: 'npc.intro.names.unknown', pnj: TAURUS('gone') }],
		['aide', [], { ...FAST, name: TAURUS_NAME, pnj: TAURUS('stop') }]
	]),
	links: links('beliusRise', [['monstre'], ['moi'], ['baston', 'fight'], ['surprise'], ['aide']])
});

// 41 → 43 — Belius y Taurus contra el Dino; llegan Mandrágora y Sofía. Colección `belius`.
const ALLY = (name: string, gfx: string, frame: string, background: string): Partial<DialogPhaseDefinition> => ({
	name,
	pnj: { gfx, frame, background }
});
export const caushBeliusTaurusDialog = defineDialog({
	id: 'caush_belius_taurus',
	place: PlaceEnum.CEXTRA,
	name: BELIUS_NAME,
	cond: c('scenario(caush,41)|scenario(caush,42)'),
	first: 'begin',
	pnj: BELIUS('blabla'),
	phases: phases('beliusTaurus', [
		['begin', ['combat'], { ...FAST, pnj: { frame: 'stop' } }],
		['combat', ['mandra'], { name: TAURUS_NAME, pnj: TAURUS('blabla') }],
		['mandra', ['help'], ALLY(MANDRAGORE_NAME, 'mandragore', 'serieuxbla', '12')],
		['help', ['petage'], ALLY(SOFIA_NAME, 'sofia', 'fixe', '3')],
		// MT: fightgroup="tauru2:beliu2|mandra:sofia".
		[
			'fight',
			[],
			{ text: '', special: [{ type: 'fightGroup', monsters: ['tauru2', 'beliu2'], friends: ['mandra', 'sofia'] }] }
		],
		[
			'fight_win',
			['villa'],
			{ ...ALLY(MANDRAGORE_NAME, 'mandragore', 'bla', '12'), textId: 'petage', effects: [scenario(42)] }
		],
		['villa', ['heben'], ALLY(SOFIA_NAME, 'sofia', 'fixe', '3')],
		['heben', ['gone']],
		[
			'gone',
			[],
			{
				...FAST,
				...ALLY(MANDRAGORE_NAME, 'mandragore', 'parti', '12'),
				effects: [{ type: 'collection', collection: 'belius' }, scenario(43)]
			}
		]
	]),
	links: links('beliusTaurus', [['combat'], ['mandra'], ['help'], ['petage', 'fight'], ['villa'], ['heben'], ['gone']])
});

// 43 → 44 — Villa: Sofía toma el sol y regala el objeto del palacio. También rompe el límite del nivel 50.
const SOFIA_BEACH: DialogPnj = pnj('sofia', '2', 'plage');
export const caushSofiaVillaDialog = defineDialog({
	id: 'caush_sofia_villa',
	place: PlaceEnum.VILLA,
	name: SOFIA_NAME,
	cond: c('scenario(caush,43+)'),
	first: 'begin',
	pnj: SOFIA_BEACH,
	phases: phases('sofiaVilla', [
		['begin', ['slurp'], FAST],
		['slurp', ['troph', 'nouvelle', 'niveau', 'ether']],
		['nouvelle', ['bien']],
		['bien', [], FAST],
		['troph', ['palais']],
		['palais', ['retour']],
		['retour', [], { effects: [scenario(44)] }],
		['niveau', ['yes', 'no']],
		['yes', ['ether'], { effects: [{ type: 'effect', effect: 'lvlup1' }] }],
		['ether', ['newskill', 'no2']],
		['newskill', [], { effects: [{ type: 'effect', effect: 'newski' }] }],
		['no', []],
		['no2', []]
	]),
	links: links('sofiaVilla', [
		['slurp'],
		['nouvelle'],
		['troph', undefined, 'scenario(caush,43)'],
		['bien'],
		['palais'],
		['retour'],
		['niveau', undefined, '!fx(lvlup1)+level(50)'],
		['ether', undefined, 'fx(lvlup1)+!fx(newski)+level(50)'],
		['yes', undefined, undefined, undefined, true],
		['no', undefined, undefined, undefined, true],
		['newskill', undefined, undefined, undefined, true],
		['no2', undefined, undefined, undefined, true]
	])
});

// 44+ — Sala del trono vacía: la recompensa prometida (colección `caush`, el Muñeco Mandrágora).
export const caushEndDialog = defineDialog({
	id: 'caush_end',
	place: PlaceEnum.CPYRA2,
	name: `${NAMES}.dots`,
	cond: c('scenario(caush,44+)'),
	first: 'begin',
	pnj: pnj('sofia', '1', 'gone'),
	phases: phases('caushEnd', [
		['begin', ['recomp']],
		['recomp', [], { effects: [{ type: 'collection', collection: 'caush' }] }]
	]),
	links: links('caushEnd', [['recomp', undefined, '!collec(caush)']])
});

export const caushDialogs = [
	caushKingFogDialog,
	caushSteppesFogDialog,
	caushCaptainDialog,
	caushKingInventorDialog,
	caushBobDialog,
	caushPapyDialog,
	caushBrocDialog,
	caushBrocPumpDialog,
	caushBrocDoneDialog,
	caushKingThanksDialog,
	caushProwlerFightDialog,
	caushProwlerBraceletDialog,
	caushProwlerGoneDialog,
	caushProwlerNoteDialog,
	caushKingRechargeDialog,
	caushKingPylonsDialog,
	caushPylonsDialog,
	caushPylonsWaitDialog,
	caushGateDialog,
	caushKingForceDialog,
	caushUnionDialog,
	caushGateOpenDialog,
	caushVilleLechtonDialog,
	caushVilleAgatheDialog,
	caushVilleLechtonAfterDialog,
	caushVilleAgatheAfterDialog,
	caushLechtonDialog,
	...caushAgatheSearchDialogs,
	caushAgatheCpuitsDialog,
	caushAgatheFoundDialog,
	caushLechtonThanksDialog,
	caushChrysantheDialog,
	caushCassandreDialog,
	caushChrysantheAfterDialog,
	caushCassandreAfterDialog,
	caushSofiaDialog,
	caushSofiaAnswersDialog,
	caushEgardDialog,
	caushFallenMasterDialog,
	caushSofiaColossiDialog,
	caushKingPeaceDialog,
	caushSofiaDoneDialog,
	caushMandraVillaDialog,
	caushMandraGateDialog,
	caushMandraGiftDialog,
	caushMandraFlowerDialog,
	caushSofiaReunionDialog,
	caushCassandreNightDialog,
	caushChrysantheNightDialog,
	caushMandraHangoverDialog,
	caushSofiaPartyDialog,
	caushBeliusDialog,
	caushBeliusTaurusDialog,
	caushSofiaVillaDialog,
	caushEndDialog
];
