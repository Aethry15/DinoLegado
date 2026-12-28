import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { Item } from '../../items/itemList.js';
import { ALZAIM_MISSION_GROUP } from '../../missions/data/alzaim.missions.js';
import {
	ALZAIM_ARCHIVES_WAIT_HOURS,
	ALZAIM_SCENARIO_KEY,
	ALZAIM_SCENARIO_STEPS as STEP,
	ALZAIM_TICTAC_REWARD
} from '../../scenarios/data/alzaimScenario.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';
import type {
	DialogDefinition,
	DialogInjectionDefinition,
	DialogLinkDefinition,
	DialogPhaseDefinition,
	DialogPnj
} from '../dialog.js';
import type { DialogEffect } from '../dialogEffect.js';

/**
 * Búsqueda del Mahamuti: «Al Zeimuera, la búsqueda de la memoria» (escenario `alzaim`, pasos 0 a 19).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/alzaimeur.xml (WebGamesArchives 8b8e2f20).
 * Textos: npc.alzaim.* generados desde esos XML por qa/mt-original/generar-textos-alzaim.mjs.
 * Las excavaciones de los pasos 1 (Pilares de Magnetita) y 9 (Fosalava) están en
 * app/server/src/Dinoz/Controller/digTreasures.controller.ts.
 *
 * Diferencias con el original:
 * - Los avances de escenario van en la última fase de cada conversación, porque aquí la condición
 *   del diálogo se vuelve a comprobar en cada respuesta. Tras el combate con el Rapacarapace el
 *   avance va en `fight_win`: perder no avanza y se puede reintentar.
 * - Las conversaciones con Papy José, el Guía Michel, el Vendedor de salchichas, el Profesor Eugenio
 *   y Calaveri se inyectan en la suya de siempre (`inject` del original). El Vendedor de vino y
 *   Jovebozé también, cuando ya aparecen en el lugar por otra búsqueda; si no, salen solos. Así no
 *   aparece nadie repetido.
 * - Las respuestas inyectadas llevan todas la condición del paso: el servidor no vuelve a comprobar la
 *   condición del diálogo anfitrión (Papy José no tiene), y sin ella se podrían repetir.
 * - Papy José avisa si se vuelve antes de las 2 horas (texto propio; el original no decía nada).
 * - El último texto de cada paso añade adónde ir después (texto propio, `npc.alzaim.hints`).
 * - Los 6 tickets Taque se entregan enteros aunque el inventario ya tenga tickets (sin el límite de
 *   la mochila), y en la misma fase que el paso 19, así que solo se cobran una vez por cuenta.
 * - El Hombre cansado usa el retrato de Al Zeimuera (`al_zaimeur`): el original tenía un segundo
 *   dibujo (`al_zaimeur2`) que no se conserva.
 *
 * Al terminar, Al Zeimuera se queda en la Casa de Papy José y da sus 5 misiones (`alzaimMissionDialogs`,
 * función `malzaim`): missions/data/alzaim.missions.ts.
 */

const c = (source: string) => parseCondition(source);
const T = 'npc.alzaim';
const NAMES = `${T}.names`;
const step = (n: number) => `scenario(${ALZAIM_SCENARIO_KEY},${n})`;
const scenario = (phase: number): DialogEffect => ({ type: 'scenario', scenario: ALZAIM_SCENARIO_KEY, phase });

type PhaseExtra = Partial<DialogPhaseDefinition> & { textId?: string; frame?: string };

function phases(
	dialogKey: string,
	list: Array<[id: string, next: string[], extra?: PhaseExtra]>
): Record<string, DialogPhaseDefinition> {
	const result: Record<string, DialogPhaseDefinition> = {};
	for (const [id, next, extra = {}] of list) {
		const { textId, frame, pnj, ...rest } = extra;
		result[id] = {
			id,
			text: `${T}.${dialogKey}.dialog.${textId ?? id}`,
			next,
			...rest,
			...(frame || pnj ? { pnj: { ...(pnj ?? {}), ...(frame ? { frame } : {}) } } : {})
		};
	}
	return result;
}

/** `cond`: la condición que llevan todas las respuestas (obligatoria en las conversaciones inyectadas). */
function links(
	dialogKey: string,
	list: Array<[id: string, target?: string, cond?: string]>,
	cond?: string
): Record<string, DialogLinkDefinition> {
	const result: Record<string, DialogLinkDefinition> = {};
	for (const [id, target, own] of list) {
		const source = own ?? cond;
		result[id] = {
			id,
			text: `${T}.${dialogKey}.choice.${id}`,
			target: target ?? id,
			...(source ? { cond: c(source) } : {})
		};
	}
	return result;
}

const pnj = (gfx: string, background: string, frame: string): DialogPnj => ({ image: false, gfx, frame, background });
/** Retratos: `public/swf/al_zaimeur.swf` (original de dinorpg-extra, poses speak/stop/dodo) y los de siempre. */
const AL = 'al_zaimeur';
const FAST = { fast: true };
const POPUP = { fast: true, special: [{ type: 'popup' as const }] };

const papyPnj = pnj('papy', '1', 'speak');
const inPapy = (linkId: string): DialogInjectionDefinition[] => [
	{ dialogId: 'papy_joe', phaseId: 'begin', linkIds: [linkId] }
];

// 0 — Casa de Papy José: algo olvidado en las Estepas Magnéticas.
const START = `(admin()|active(alzaim))+fx(sylkey)+mission(kilcoq)+${step(STEP.NOT_STARTED)}`;
export const alzaimPapyStartDialog = defineDialog({
	id: 'alzaim_papy_start',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(START),
	pnj: papyPnj,
	phases: phases('papyStart', [
		['hello', ['accept', 'refuse']],
		['accept', ['more1', 'refuse2']],
		['more1', ['more2', 'refuse3']],
		['more2', [], { effects: [scenario(STEP.DIG_PHOTO)] }],
		['refuse3', []],
		['quit', []]
	]),
	links: links(
		'papyStart',
		[['hello'], ['accept'], ['refuse', 'quit'], ['more1'], ['refuse2', 'quit'], ['more2'], ['refuse3']],
		START
	),
	inject: inPapy('hello')
});

// 1 — Dinovilla: el Guía Michel aconseja una herramienta para excavar.
export const alzaimGuideDialog = defineDialog({
	id: 'alzaim_guide',
	place: PlaceEnum.DINOVILLE,
	name: 'npc.guideMichel.name',
	cond: c(step(STEP.DIG_PHOTO)),
	pnj: pnj('michel', '1', 'speak'),
	phases: phases('guide', [['p13', []]]),
	links: links('guide', [['p13']], step(STEP.DIG_PHOTO)),
	inject: [{ dialogId: 'guide', phaseId: 'begin', linkIds: ['p13'] }]
});

// 2 — Casa de Papy José: la mitad de la foto vieja, con Papy José de joven.
export const alzaimPapyPhotoDialog = defineDialog({
	id: 'alzaim_papy_photo',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(step(STEP.PHOTO_FOUND)),
	pnj: papyPnj,
	phases: phases('papyPhoto', [
		['accept', ['more1']],
		['more1', ['more2']],
		['more2', [], { effects: [scenario(STEP.TIRED_MAN)] }]
	]),
	links: links('papyPhoto', [['accept'], ['more1'], ['more2']], step(STEP.PHOTO_FOUND)),
	inject: inPapy('accept')
});

// 3 — Pantano Pegajoso: un hombre cansado pide de beber.
export const alzaimTiredManDialog = defineDialog({
	id: 'alzaim_tired_man',
	place: PlaceEnum.MARAIS_COLLANT,
	name: `${NAMES}.tiredMan`,
	cond: c(step(STEP.TIRED_MAN)),
	first: 'begin',
	pnj: pnj(AL, '1', 'stop'),
	phases: phases('tiredMan', [
		['begin', ['breath']],
		['breath', ['help', 'not'], { frame: 'speak' }],
		['help', ['end'], { frame: 'speak' }],
		['end', [], { ...FAST, effects: [scenario(STEP.WINE)] }],
		['quit', [], { frame: 'speak' }]
	]),
	links: links('tiredMan', [['breath'], ['help'], ['not', 'quit'], ['end']])
});

// 4 — Dinoplaza: el Vendedor de vino regala un Gran Reserva Dinovilla.
const wineSellerPhases = (withBegin: boolean) =>
	phases('wineSeller', [
		...(withBegin ? [['begin', ['vente']] as [string, string[]]] : []),
		['vente', ['stock']],
		['stock', ['merci']],
		['merci', ['quit']],
		['quit', [], { ...POPUP, effects: [scenario(STEP.WINE_TO_FALLS)] }]
	]);
const wineSellerLinks = links('wineSeller', [['vente'], ['stock'], ['merci'], ['quit']], step(STEP.WINE));
export const alzaimWineSellerDialog = defineDialog({
	id: 'alzaim_wine_seller',
	place: PlaceEnum.DINOPLAZA,
	name: `${NAMES}.wineSeller`,
	// En el paso 3 de la Clínica el mismo vendedor ya está en la plaza: entonces se le habla a él.
	cond: c(`${step(STEP.WINE)}+!scenario(clinik,3)`),
	first: 'begin',
	pnj: pnj('sommelier', '1', 'parle'),
	phases: wineSellerPhases(true),
	links: wineSellerLinks
});
export const alzaimWineSellerClinicDialog = defineDialog({
	id: 'alzaim_wine_seller_clinic',
	place: PlaceEnum.DINOPLAZA,
	name: `${NAMES}.wineSeller`,
	cond: c(step(STEP.WINE)),
	pnj: pnj('sommelier', '1', 'parle'),
	phases: wineSellerPhases(false),
	links: wineSellerLinks,
	inject: [{ dialogId: 'clinic_wine_seller', phaseId: 'begin', linkIds: ['vente'] }]
});

// 5 — Caídas Mutantes: el hombre, ya con su vino, tiene hambre (y dice llamarse Al Zeimuera).
export const alzaimTiredManFallsDialog = defineDialog({
	id: 'alzaim_tired_man_falls',
	place: PlaceEnum.CHUTES_MUTANTES,
	name: `${NAMES}.tiredMan`,
	cond: c(step(STEP.WINE_TO_FALLS)),
	first: 'begin',
	pnj: pnj(AL, '1', 'speak'),
	phases: phases('tiredManFalls', [
		['begin', ['aide']],
		['aide', ['where']],
		['where', ['end']],
		['end', [], { ...FAST, effects: [scenario(STEP.MERGUEZ)] }]
	]),
	links: links('tiredManFalls', [['aide'], ['where'], ['end']])
});

// 6 — Ruinas Ashpuk: el Vendedor de salchichas «nunca quema» sus salchichas.
export const alzaimMerguezDialog = defineDialog({
	id: 'alzaim_merguez',
	place: PlaceEnum.RUINES_ASHPOUK,
	name: 'npc.merguez.name',
	cond: c(step(STEP.MERGUEZ)),
	pnj: pnj('merguez', '1', 'speak'),
	phases: phases('merguez', [
		['crame', ['quoi']],
		['quoi', ['rate']],
		['rate', ['uh']],
		['uh', ['recuperation']],
		['recuperation', ['end']],
		['end', [], { ...POPUP, effects: [scenario(STEP.MERGUEZ_TO_FALLS)] }]
	]),
	links: links('merguez', [['crame'], ['quoi'], ['rate'], ['uh'], ['recuperation'], ['end']], step(STEP.MERGUEZ)),
	inject: [{ dialogId: 'merguez_seller', phaseId: 'begin', linkIds: ['crame'] }]
});

// 7 — Caídas Mutantes: Al Zeimuera tiene amnesia; el pescado Esderram con sal de lava podría curarle.
export const alzaimFallsDialog = defineDialog({
	id: 'alzaim_falls',
	place: PlaceEnum.CHUTES_MUTANTES,
	name: `${NAMES}.al`,
	cond: c(step(STEP.MERGUEZ_TO_FALLS)),
	first: 'begin',
	pnj: pnj(AL, '1', 'speak'),
	phases: phases('falls', [
		['begin', ['ravie']],
		['ravie', ['vie']],
		['vie', ['pouf']],
		['pouf', ['poiss']],
		['poiss', ['end']],
		['end', [], { ...FAST, effects: [scenario(STEP.FISH)] }]
	]),
	links: links('falls', [['ravie'], ['vie'], ['pouf'], ['poiss'], ['end']])
});

// 8 — Puerto de Santa Moría: Jovebozé regala un pescado Esderram.
const jovebozePhases = (withBegin: boolean) =>
	phases('joveboze', [
		...(withBegin ? [['begin', ['poiss']] as [string, string[]]] : []),
		['poiss', ['end']],
		['end', [], { ...POPUP, effects: [scenario(STEP.DIG_SALT)] }]
	]);
const jovebozeLinks = links('joveboze', [['poiss'], ['end']], step(STEP.FISH));
export const alzaimJovebozeDialog = defineDialog({
	id: 'alzaim_joveboze',
	place: PlaceEnum.PORT_DE_PRECHE,
	name: 'npc.joveboze.name',
	// Con el estado `jvbz` Jovebozé ya está en el puerto: entonces se le habla a él.
	cond: c(`${step(STEP.FISH)}+!fx(jvbz)`),
	first: 'begin',
	pnj: pnj('joveboze', '1', 'speak'),
	phases: jovebozePhases(true),
	links: jovebozeLinks
});
export const alzaimJovebozeInjectDialog = defineDialog({
	id: 'alzaim_joveboze_inject',
	place: PlaceEnum.PORT_DE_PRECHE,
	name: 'npc.joveboze.name',
	cond: c(step(STEP.FISH)),
	pnj: pnj('joveboze', '1', 'speak'),
	phases: jovebozePhases(false),
	links: jovebozeLinks,
	inject: [{ dialogId: 'joveboze', phaseId: 'begin', linkIds: ['poiss'] }]
});

// 10 — Pantano Pegajoso: el pescado con sal le devuelve un recuerdo: un accidente.
export const alzaimSwampDialog = defineDialog({
	id: 'alzaim_swamp',
	place: PlaceEnum.MARAIS_COLLANT,
	name: `${NAMES}.al`,
	cond: c(step(STEP.SALT_TO_SWAMP)),
	first: 'begin',
	pnj: pnj(AL, '1', 'speak'),
	phases: phases('swamp', [
		['begin', ['plat']],
		['plat', ['end']],
		['end', [], { ...FAST, effects: [scenario(STEP.PROFESSOR)] }]
	]),
	links: links('swamp', [['plat'], ['end']])
});

// 11 — Universidad: el Profesor Eugenio no guarda archivos de accidentes.
export const alzaimProfessorDialog = defineDialog({
	id: 'alzaim_professor',
	place: PlaceEnum.UNIVERSITE,
	name: 'npc.eugene.name',
	cond: c(step(STEP.PROFESSOR)),
	pnj: pnj('professor', '1', 'speak'),
	phases: phases('professor', [
		['demarch', ['arch']],
		['arch', ['stock']],
		['stock', ['idee']],
		['idee', ['champ']],
		['champ', ['soit']],
		['soit', ['vite']],
		['vite', ['end']],
		['end', [], { ...FAST, effects: [scenario(STEP.ARCHIVES)] }]
	]),
	links: links(
		'professor',
		[['demarch'], ['arch'], ['stock'], ['idee'], ['champ'], ['soit'], ['vite'], ['end']],
		step(STEP.PROFESSOR)
	),
	inject: [{ dialogId: 'professor_eugene', phaseId: 'talk', linkIds: ['demarch'] }]
});

// 12 — Casa de Papy José: buscar en los DailyDino viejos lleva su tiempo.
export const alzaimPapyArchivesDialog = defineDialog({
	id: 'alzaim_papy_archives',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(step(STEP.ARCHIVES)),
	pnj: papyPnj,
	phases: phases('papyArchives', [
		['recher', ['paper']],
		['paper', ['joke']],
		['joke', ['end']],
		['end', [], { ...POPUP, effects: [scenario(STEP.ARCHIVES_WAIT)] }]
	]),
	links: links('papyArchives', [['recher'], ['paper'], ['joke'], ['end']], step(STEP.ARCHIVES)),
	inject: inPapy('recher')
});

// 13 — Casa de Papy José, 2 horas después: nada en los periódicos.
const WAIT_DONE = `${step(STEP.ARCHIVES_WAIT)}+(admin()|swait(${ALZAIM_SCENARIO_KEY},${ALZAIM_ARCHIVES_WAIT_HOURS}))`;
export const alzaimPapyWaitDialog = defineDialog({
	id: 'alzaim_papy_wait',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(WAIT_DONE),
	pnj: papyPnj,
	phases: phases('papyWait', [
		['alors', ['paper']],
		['paper', [], { ...FAST, effects: [scenario(STEP.SKULLY)] }]
	]),
	links: links('papyWait', [['alors'], ['paper']], WAIT_DONE),
	inject: inPapy('alors')
});

// 13 — Casa de Papy José, antes de las 2 horas: todavía no ha terminado (texto propio).
const WAIT_PENDING = `${step(STEP.ARCHIVES_WAIT)}+!admin()+!swait(${ALZAIM_SCENARIO_KEY},${ALZAIM_ARCHIVES_WAIT_HOURS})`;
export const alzaimPapyTooEarlyDialog = defineDialog({
	id: 'alzaim_papy_too_early',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(WAIT_PENDING),
	pnj: papyPnj,
	phases: phases('papyTooEarly', [['wait', []]]),
	links: links('papyTooEarly', [['wait']], WAIT_PENDING),
	inject: inPapy('wait')
});

// 14 — Cementerio del Crepúsculo: Calaveri recuerda a un joven desaparecido hace 10 años.
const SKULLY = `${step(STEP.SKULLY)}+fx(skull)`;
export const alzaimSkullyDialog = defineDialog({
	id: 'alzaim_skully',
	place: PlaceEnum.CIMETIERE,
	name: 'npc.skully.name',
	cond: c(SKULLY),
	pnj: pnj('skully', '1', 'speak'),
	phases: phases('skully', [
		['accidents', ['triste']],
		['triste', ['dispa']],
		['dispa', ['end']],
		['end', [], { ...FAST, effects: [scenario(STEP.TORN_PHOTO)] }]
	]),
	links: links('skully', [['accidents'], ['triste'], ['dispa'], ['end']], SKULLY),
	inject: [
		{ dialogId: 'skully_missions', phaseId: 'begin', linkIds: ['accidents'] },
		{ dialogId: 'skully_end', phaseId: 'begin', linkIds: ['accidents'] }
	]
});

// 15 — Caídas Mutantes: Al Zeimuera da la otra mitad de la foto.
export const alzaimTornPhotoDialog = defineDialog({
	id: 'alzaim_torn_photo',
	place: PlaceEnum.CHUTES_MUTANTES,
	name: `${NAMES}.al`,
	cond: c(step(STEP.TORN_PHOTO)),
	first: 'begin',
	pnj: pnj(AL, '1', 'speak'),
	phases: phases('tornPhoto', [
		['begin', ['blabla']],
		['blabla', ['end']],
		['end', [], { ...POPUP, effects: [scenario(STEP.PHOTO_TO_PAPY)] }]
	]),
	links: links('tornPhoto', [['blabla'], ['end']])
});

// 16 — Casa de Papy José: las dos mitades de la foto. Al es su hijo.
export const alzaimPapySonDialog = defineDialog({
	id: 'alzaim_papy_son',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(step(STEP.PHOTO_TO_PAPY)),
	pnj: papyPnj,
	phases: phases('papySon', [
		['photo', ['paper']],
		['paper', ['rien']],
		['autre', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4']],
		['suite4', [], { effects: [scenario(STEP.FIGHT)] }]
	]),
	links: links(
		'papySon',
		[['photo'], ['paper'], ['rien', 'autre'], ['suite'], ['suite2'], ['suite3'], ['suite4']],
		step(STEP.PHOTO_TO_PAPY)
	),
	inject: inPapy('photo')
});

// 17 — Pantano Pegajoso: el Rapacarapace ataca a Al Zeimuera. Perder no avanza: se puede reintentar.
export const alzaimFightDialog = defineDialog({
	id: 'alzaim_fight',
	place: PlaceEnum.MARAIS_COLLANT,
	name: `${NAMES}.al`,
	cond: c(step(STEP.FIGHT)),
	first: 'begin',
	pnj: pnj(AL, '1', 'speak'),
	phases: phases('fight', [
		['begin', ['suite']],
		['suite', ['fight'], FAST],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['rapaca'], friends: [] }] }],
		['fight_win', [], { ...FAST, textId: 'fight', effects: [scenario(STEP.REWARD)] }]
	]),
	links: links('fight', [['suite'], ['fight']])
});

// 18 — Casa de Papy José: la familia reunida y los 6 tickets Taque para excavar en el jardín.
const REWARD = step(STEP.REWARD);
const DONE = step(STEP.DONE);
export const alzaimPapyRewardDialog = defineDialog({
	id: 'alzaim_papy_reward',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(REWARD),
	pnj: papyPnj,
	phases: phases('papyReward', [
		['heureux', ['fiston']],
		['fiston', ['cadeau'], { name: `${NAMES}.al`, pnj: { gfx: AL, frame: 'speak', background: '2' } }],
		[
			'cadeau',
			['joie'],
			{
				effects: [
					{ type: 'giveItem', itemId: Item.TICTAC_TICKET, count: ALZAIM_TICTAC_REWARD, ignoreLimit: true },
					scenario(STEP.DONE)
				]
			}
		],
		['joie', ['end'], POPUP],
		['end', ['end2']],
		['end2', [], FAST]
	]),
	// Tras cobrar (paso 19) solo queda despedirse: esas respuestas ya no dan nada.
	links: links(
		'papyReward',
		[
			['heureux'],
			['fiston'],
			['cadeau'],
			['joie', undefined, DONE],
			['end', undefined, DONE],
			['end2', undefined, DONE]
		],
		REWARD
	),
	inject: inPapy('heureux')
});

// Tras la búsqueda — Casa de Papy José: Al Zeimuera y sus misiones.
const alPnj = pnj(AL, '2', 'speak');
const AL_MISSIONS = 'al_zaimeur_missions';
export const alMissionsDialog = defineDialog({
	id: AL_MISSIONS,
	place: PlaceEnum.PAPY_JOE,
	name: `${NAMES}.al`,
	cond: c(`${DONE}+(active(malzaim)|admin())`),
	first: 'begin',
	pnj: alPnj,
	phases: phases('missions', [
		['begin', ['bu']],
		['bu', [], { text: '', special: [{ type: 'missions', group: ALZAIM_MISSION_GROUP }] }]
	]),
	links: links('missions', [['bu']])
});

/** Lo que cuenta Al de la misión recién aceptada, antes de dar el primer paso (`curmission(<misión>,0)`). */
const alMissionTalk = (
	mission: string,
	list: Parameters<typeof phases>[1],
	answers: Parameters<typeof links>[1]
): DialogDefinition =>
	defineDialog({
		id: `al_zaimeur_${mission}`,
		place: PlaceEnum.PAPY_JOE,
		name: `${NAMES}.al`,
		cond: c(`curmission(${mission},0)`),
		pnj: alPnj,
		phases: phases(mission, list),
		links: links(mission, answers, `curmission(${mission},0)`),
		inject: [{ dialogId: AL_MISSIONS, phaseId: 'begin', linkIds: [answers[0]![0]] }]
	});

export const alzaimMissionDialogs: DialogDefinition[] = [
	alMissionsDialog,
	alMissionTalk(
		'fiesta',
		[
			['oui', ['quoi']],
			['quoi', ['vie']],
			['vie', ['revoir']],
			['revoir', ['end']],
			['end', [], FAST]
		],
		[['oui'], ['quoi'], ['vie'], ['revoir'], ['end']]
	),
	alMissionTalk(
		'mcrame',
		[
			['hum', ['arf']],
			['arf', ['go']],
			['go', [], { ...FAST, frame: 'dodo' }]
		],
		[['hum'], ['arf'], ['go']]
	),
	alMissionTalk(
		'alcool',
		[
			['al', ['boire']],
			['boire', ['rhon']],
			['rhon', [], { frame: 'dodo' }]
		],
		[['al'], ['boire'], ['rhon']]
	)
];

export const alzaimDialogs: DialogDefinition[] = [
	alzaimPapyStartDialog,
	alzaimGuideDialog,
	alzaimPapyPhotoDialog,
	alzaimTiredManDialog,
	alzaimWineSellerDialog,
	alzaimWineSellerClinicDialog,
	alzaimTiredManFallsDialog,
	alzaimMerguezDialog,
	alzaimFallsDialog,
	alzaimJovebozeDialog,
	alzaimJovebozeInjectDialog,
	alzaimSwampDialog,
	alzaimProfessorDialog,
	alzaimPapyArchivesDialog,
	alzaimPapyWaitDialog,
	alzaimPapyTooEarlyDialog,
	alzaimSkullyDialog,
	alzaimTornPhotoDialog,
	alzaimPapySonDialog,
	alzaimFightDialog,
	alzaimPapyRewardDialog
];
