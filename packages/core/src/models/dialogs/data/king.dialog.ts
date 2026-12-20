import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { KING_MISSION_GROUP } from '../../missions/data/king.missions.js';
import { KING_SCENARIO_KEY, KING_SCENARIO_STEPS as STEP } from '../../scenarios/data/kingScenario.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';
import type { DialogLinkDefinition, DialogPhaseDefinition, DialogPnj } from '../dialog.js';
import type { DialogEffect } from '../dialogEffect.js';

/**
 * Búsqueda del Rey de Dinovilla (escenario `king`), pasos 0 a 6: de la invitación de la Guardia
 * del Rey hasta la entrada al castillo, más la Capitana con las misiones del Rey (grupo `roi`).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/roi.xml (WebGamesArchives 8b8e2f20).
 * Textos: npc.king.* generados desde esos XML por qa/mt-original/generar-textos-rey.mjs.
 *
 * Diferencias con el original:
 * - Los avances de escenario van en la última fase de cada conversación, porque aquí la condición
 *   del diálogo se vuelve a comprobar en cada respuesta (el original avanzaba en `suis`, `oue`,
 *   `alors`, `grr`, `cayest` y `gocastle`). Tras el combate con el Venerable el avance va en
 *   `fight_win`, que el servidor guarda al ganar y que sirve de prueba para seguir la conversación.
 * - El Chamán Lacio y el Venerable no son personajes nuevos: su conversación se inyecta en la
 *   suya de siempre (`inject` del original), así que en el lugar no aparece nadie repetido.
 * - El Venerable lleva su retrato del juego (`vener`); el original usaba `dorogon`.
 * - El Rey abre con la pose `content`: el original pedía `cottent`, que no existe en roi.swf.
 */

const c = (source: string) => parseCondition(source);
const T = 'npc.king';
const NAMES = `${T}.names`;
const scenario = (phase: number): DialogEffect => ({ type: 'scenario', scenario: KING_SCENARIO_KEY, phase });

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

function links(
	dialogKey: string,
	list: Array<[id: string, target?: string, cond?: string]>
): Record<string, DialogLinkDefinition> {
	const result: Record<string, DialogLinkDefinition> = {};
	for (const [id, target, cond] of list) {
		result[id] = {
			id,
			text: `${T}.${dialogKey}.choice.${id}`,
			target: target ?? id,
			...(cond ? { cond: c(cond) } : {})
		};
	}
	return result;
}

const pnj = (gfx: string, background: string, frame: string): DialogPnj => ({ image: false, gfx, frame, background });
/** Retratos originales: `public/swf/garde_dnv.swf`, `gardien.swf` y `roi.swf`. */
const CAPTAIN = 'garde_dnv';
const COUNSELOR = 'gardien';
const KING = 'roi';
const FAST = { fast: true };
const POPUP = { fast: true, special: [{ type: 'popup' as const }] };

// 0 — Dinovilla: la Guardia del Rey invita al Maestro de Dinos al castillo.
export const kingGuardDialog = defineDialog({
	id: 'king_guard',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.guard`,
	cond: c('(admin()|active(roi))+fx(morsso)+scenario(king,0)'),
	first: 'begin',
	pnj: pnj(CAPTAIN, '3', 'stop'),
	phases: phases('guard', [
		['begin', ['humpf'], FAST],
		['humpf', ['pf'], { frame: 'talk' }],
		['pf', ['chateau'], { frame: 'talk' }],
		['chateau', ['viens'], { frame: 'talk' }],
		['viens', ['go'], { frame: 'talk' }],
		['go', ['suis'], { frame: 'talk' }],
		['suis', [], { ...FAST, frame: 'vide', effects: [scenario(STEP.INVITED)] }]
	]),
	links: links('guard', [['humpf'], ['pf'], ['chateau'], ['viens'], ['go'], ['suis']])
});

// 1 — Puesto de Guardia: un liquen fosforescente bloquea el camino al castillo.
export const kingCaptainLichenDialog = defineDialog({
	id: 'king_captain_lichen',
	place: PlaceEnum.POSTE_DE_GARDE,
	name: `${NAMES}.captain`,
	cond: c('scenario(king,1)'),
	first: 'begin',
	pnj: pnj(CAPTAIN, '2', 'vide'),
	phases: phases('captainLichen', [
		['begin', ['block'], FAST],
		['block', ['lichen'], { frame: 'talk' }],
		['lichen', ['why'], { frame: 'lichen' }],
		['why', ['how'], { frame: 'talk' }],
		['how', ['oue'], { frame: 'talk' }],
		['oue', [], { ...FAST, frame: 'stop', effects: [scenario(STEP.LICHEN_SEEN)] }]
	]),
	links: links('captainLichen', [['block'], ['lichen'], ['why'], ['how'], ['oue']])
});

// 2 — Fosalava: el Chamán Lacio da la poción de flama azul (en su conversación de siempre).
export const kingShamanDialog = defineDialog({
	id: 'king_shaman',
	place: PlaceEnum.FOSSELAVE,
	name: 'npc.shamanMou.name',
	cond: c('scenario(king,2)'),
	pnj: pnj('shaman', '1', 'speak'),
	phases: phases('shaman', [
		['potion', ['trankil']],
		['trankil', ['alors']],
		['alors', ['remede']],
		['remede', [], { ...POPUP, effects: [scenario(STEP.BLUE_POTION)] }]
	]),
	links: links('shaman', [['potion'], ['trankil'], ['alors'], ['remede']]),
	inject: [{ dialogId: 'shaman_mou', phaseId: 'begin', linkIds: ['potion'] }]
});

// 3 — Guarida del Venerable: hay que golpear la poción... peleando contra él (en su conversación de siempre).
export const kingVenerableDialog = defineDialog({
	id: 'king_vener',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: 'npc.venerable.name',
	cond: c('!(scenario(nimbao,14+)+scenario(nimbao,41-))+scenario(king,3)+(fx(vkill)|admin())'),
	pnj: pnj('vener', '1', 'speak'),
	phases: phases('venerable', [
		['frappe', ['grr', 'pasgrr']],
		['pasgrr', []],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['vener4'], friends: [] }] }],
		['fight_win', ['cayest'], { textId: 'grr', effects: [scenario(STEP.VENERABLE_BEATEN)] }],
		['cayest', ['done']],
		['done', [], { ...POPUP, effects: [scenario(STEP.RED_POTION)] }]
	]),
	links: links('venerable', [['frappe'], ['grr', 'fight'], ['pasgrr'], ['cayest'], ['done']]),
	inject: [{ dialogId: 'venerable', phaseId: 'begin', linkIds: ['frappe'] }]
});

// 4 y 5 — Puesto de Guardia: la poción roja quema el liquen y el castillo queda abierto.
export const kingCaptainPotionDialog = defineDialog({
	id: 'king_captain_potion',
	place: PlaceEnum.POSTE_DE_GARDE,
	name: `${NAMES}.captain`,
	cond: c('scenario(king,4)|scenario(king,5)'),
	first: 'begin',
	pnj: pnj(CAPTAIN, '2', 'talk'),
	phases: phases('captainPotion', [
		['begin', ['etvous']],
		['etvous', ['lichenpouf']],
		['lichenpouf', ['gocastle'], { frame: 'pouf' }],
		['gocastle', [], { ...FAST, frame: 'stop', effects: [scenario(STEP.CASTLE_OPEN)] }]
	]),
	links: links('captainPotion', [['etvous'], ['lichenpouf'], ['gocastle']])
});

// 6 — Castillo: el Consejero del Rey, que no habla con nadie más que con el Rey.
export const kingCounselorDialog = defineDialog({
	id: 'king_counselor',
	place: PlaceEnum.CHATEAU_DE_DINOVILLE,
	name: `${NAMES}.counselor`,
	cond: c('scenario(king,6)'),
	first: 'begin',
	pnj: pnj(COUNSELOR, '1', 'stop'),
	phases: phases('counselor', [
		['begin', ['rien']],
		['rien', []]
	]),
	links: links('counselor', [['rien']])
});

// 6 — Castillo: la Capitana da las misiones del Rey (cuando el Rey lo ha pedido: etiqueta `roi`).
export const kingCaptainMissionsDialog = defineDialog({
	id: 'king_captain_missions',
	place: PlaceEnum.CHATEAU_DE_DINOVILLE,
	name: `${NAMES}.captain`,
	cond: c('scenario(king,6)'),
	first: 'begin',
	pnj: pnj(CAPTAIN, '1', 'talk'),
	phases: phases('captainMissions', [
		['begin', ['mission', 'end']],
		['mission', [], { text: '', special: [{ type: 'missions', group: KING_MISSION_GROUP }] }],
		['end', []]
	]),
	links: links('captainMissions', [
		['mission', undefined, 'tag(roi)'],
		['end', undefined, 'mission(roif)']
	])
});

// 6 — Castillo: el Rey de Dinovilla recibe al Maestro de Dinos.
export const kingKingDialog = defineDialog({
	id: 'king_king',
	place: PlaceEnum.CHATEAU_DE_DINOVILLE,
	name: `${NAMES}.king`,
	cond: c('scenario(king,6)+!curmission(roif)'),
	first: 'begin',
	pnj: pnj(KING, '1', 'content'),
	phases: phases('king', [
		['begin', ['leroi']],
		['leroi', ['story', 'end'], { frame: 'blabla' }],
		['story', ['toobad'], { name: `${NAMES}.counselor`, pnj: { gfx: COUNSELOR, frame: 'talk' } }],
		['toobad', [], { frame: 'blabla', effects: [{ type: 'tag', name: 'roi' }] }],
		['end', [], { frame: 'blabla' }]
	]),
	links: links('king', [['leroi'], ['story'], ['toobad'], ['end', undefined, 'mission(roif)']])
});

export const kingDialogs = [
	kingGuardDialog,
	kingCaptainLichenDialog,
	kingShamanDialog,
	kingVenerableDialog,
	kingCaptainPotionDialog,
	kingCounselorDialog,
	kingCaptainMissionsDialog,
	kingKingDialog
];
