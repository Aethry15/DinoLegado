import type { Condition } from '../../conditions/conditions.js';
import { PlaceEnum } from '../../enums/PlaceEnum.js';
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
 * Las invocaciones (escenario `invoc`).
 * Motion Twin: DinoRPG/xml/<idioma>/invoc.xml y recrut.xml (WebGamesArchives).
 * Textos: npc.invoc.* generados desde esos XML.
 *
 * 1. El Maestro Zenit habla del «despertar» (invoc 0 → 1), una sola vez por cuenta.
 * 2. Después, cada raza tiene su NPC, que enseña la competencia Invocador (Skill.INVOCATEUR) una
 *    sola vez por Dino. Con Invocador y sus otras competencias, la invocación se puede aprender.
 *    El Quetzu no tiene NPC: su Quetzalcoatl solo pide Rayo.
 *
 * Como en el original, casi todos los NPC muestran la invocación como una opción más dentro de su
 * conversación habitual (inject). El Rey de los Rokkys e Isabella tienen conversación propia.
 *
 * Diferencias con el original:
 * - Isabella no existía en el juego: se crea aquí, con su saludo y su despedida de recrut.xml y sin
 *   el reclutamiento de amigos.
 * - Las opciones van en las conversaciones de nuestro juego que corresponden a las del original:
 *   las dos de Ana Tomía en la clínica (infirmiere__9 y __10), las dos de Yakuzi en la isla del Tótem
 *   (yakuzi__7 y __8) y las dos del Espeleólogo. Broc tiene una sola en su taller: su viaje en
 *   Flying Broky (broc__2/__11 en el original) ya se ofrece dentro de esa misma conversación.
 * - Los nombres de los NPC son los que ya usa nuestro juego.
 */

const c = (source: string) => parseCondition(source);

/** Skill.INVOCATEUR (Invocador). */
const INVOCATEUR = 61121;
const LEARNED = `skill(${INVOCATEUR})`;
const NOT_LEARNED = `!${LEARNED}`;
const LEARN_INVOCATEUR: DialogEffect = { type: 'skill', skillid: INVOCATEUR };
const FAST = { fast: true };
const INVOCATION_ENABLED = '(admin()|active(invoc))';
const CAN_AWAKEN = `scenario(invoc,0)+${INVOCATION_ENABLED}`;

function phases(
	dialogKey: string,
	list: Array<[id: string, next: string[], extra?: Partial<DialogPhaseDefinition>]>
): Record<string, DialogPhaseDefinition> {
	const result: Record<string, DialogPhaseDefinition> = {};
	for (const [id, next, extra = {}] of list) {
		result[id] = { id, text: `npc.invoc.${dialogKey}.dialog.${id}`, next, ...extra };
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
			text: `npc.invoc.${dialogKey}.choice.${id}`,
			target: target ?? id,
			...(cond ? { cond: c(cond) } : {})
		};
	}
	return result;
}

const pnj = (gfx: string, background = '1', frame = 'speak'): DialogPnj => ({ image: false, gfx, frame, background });

function defineRaceInvocationDialog<
	T extends DialogDefinition & { cond: Condition; inject: DialogInjectionDefinition[] }
>(dialog: T): T {
	const entryIds = new Set(dialog.inject.flatMap(injection => injection.linkIds));
	for (const link of Object.values(dialog.links)) {
		if (entryIds.has(link.id)) continue; // The dialog engine already adds the condition to entry links.
		link.cond = link.cond ? { type: 'and', left: dialog.cond, right: link.cond } : dialog.cond;
	}
	return defineDialog(dialog);
}

// zenit (en el original: «Maestro Zenit») — opción dentro de su conversación habitual.
export const invocZenitDialog = defineDialog({
	id: 'invoc_zenit',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.maitrZenit.name',
	cond: c(CAN_AWAKEN),
	pnj: pnj('zenit', '2'),
	phases: phases('zenit', [
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4']],
		['suite4', ['suite5'], { effects: [{ type: 'scenario', scenario: 'invoc', phase: 1 }] }],
		['suite5', [], { ...FAST }]
	]),
	links: links('zenit', [
		['suite', undefined, CAN_AWAKEN],
		['suite2', undefined, CAN_AWAKEN],
		['suite3', undefined, CAN_AWAKEN],
		['suite4', undefined, CAN_AWAKEN],
		['suite5', undefined, INVOCATION_ENABLED]
	]),
	inject: [{ dialogId: 'maitrZenit', phaseId: 'begin', linkIds: ['suite'] }]
});

// rocky (en el original: «Rey de los Rokkys») — conversación propia.
export const invocRockyDialog = defineDialog({
	id: 'invoc_rocky',
	place: PlaceEnum.CITADELLE_DU_ROI,
	name: 'npc.rockyKing.name',
	cond: c(`race(rocky)+scenario(magnet,12+)+scenario(invoc,1)+(admin()|active(invoc))`),
	first: 'begin',
	pnj: pnj('rocking'),
	phases: phases('rocky', [
		['begin', ['il'], { ...FAST }],
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon'], { effects: [LEARN_INVOCATEUR] }],
		['mon', ['rocky']],
		['rocky', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('rocky', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['rocky']])
});

// casti (en el original: «Isabella») — conversación propia.
export const invocCastivoreDialog = defineDialog({
	id: 'invoc_castivore',
	place: PlaceEnum.PLACE_DU_MARCHE,
	name: 'npc.invoc.names.isabella',
	cond: c(`race(casti)+scenario(invoc,1)+(admin()|active(invoc))`),
	first: 'begin',
	pnj: pnj('isabella'),
	phases: phases('castivore', [
		['begin', ['il', 'no']],
		['no', [], { ...FAST, pnj: { frame: 'stop' } }],
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon'], { effects: [LEARN_INVOCATEUR] }],
		['mon', ['casti']],
		['casti', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('castivore', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['casti'], ['no']])
});

// sirain (en el original: «Ana Tomía») — opción dentro de su conversación habitual.
export const invocSirainDialog = defineRaceInvocationDialog({
	id: 'invoc_sirain',
	place: PlaceEnum.CLINIQUE,
	name: 'npc.clinic.name',
	cond: c(`race(sirain)+scenario(clinik,8+)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('infirmiere', '3'),
	phases: phases('sirain', [
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon'], { effects: [LEARN_INVOCATEUR] }],
		['mon', ['sirain']],
		['sirain', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('sirain', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['sirain']]),
	inject: [
		{ dialogId: 'clinic_anna_services', phaseId: 'begin', linkIds: ['il'] },
		{ dialogId: 'clinic_anna_new_clan', phaseId: 'begin', linkIds: ['il'] }
	]
});

// feross (en el original: «M. Bao Bob») — opción dentro de su conversación habitual.
export const invocFerossDialog = defineRaceInvocationDialog({
	id: 'invoc_feross',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c(`race(feross)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('bob'),
	phases: phases('feross', [
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon'], { ...FAST, effects: [LEARN_INVOCATEUR] }],
		['mon', ['feross']],
		['feross', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('feross', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['feross']]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['il'] }]
});

// mouef (en el original: «El Venerable») — opción dentro de su conversación habitual.
export const invocMoueffeDialog = defineRaceInvocationDialog({
	id: 'invoc_moueffe',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: 'npc.venerable.name',
	cond: c(`race(mouef)+!(scenario(nimbao,14+)+scenario(nimbao,41-))+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('vener'),
	phases: phases('moueffe', [
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon'], { effects: [LEARN_INVOCATEUR] }],
		['mon', ['moueffe']],
		['moueffe', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('moueffe', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['moueffe']]),
	inject: [{ dialogId: 'venerable', phaseId: 'begin', linkIds: ['il'] }]
});

// kabuki (en el original: «Yakuzi») — opción dentro de su conversación habitual.
export const invocKabukiDialog = defineRaceInvocationDialog({
	id: 'invoc_kabuki',
	place: PlaceEnum.ITOTEM,
	name: 'npc.yakuziTotem.name',
	cond: c(`race(kabuki)+scenario(kabuki,22+)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('yakuzi', '2'),
	phases: phases('kabuki', [
		['elle', []],
		['il', ['est']],
		['est', ['bo'], { ...FAST }],
		['bo', ['mon'], { effects: [LEARN_INVOCATEUR] }],
		['mon', ['kabuki']],
		['kabuki', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('kabuki', [
		['il', undefined, NOT_LEARNED],
		['elle', undefined, LEARNED],
		['est'],
		['bo'],
		['mon'],
		['kabuki']
	]),
	inject: [
		{ dialogId: 'yakuzi_totem_wait', phaseId: 'begin', linkIds: ['il', 'elle'] },
		{ dialogId: 'yakuzi_totem_eggs', phaseId: 'begin', linkIds: ['il', 'elle'] }
	]
});

// nuagoz (en el original: «Señora X») — opción dentro de su conversación habitual.
export const invocNuagozDialog = defineRaceInvocationDialog({
	id: 'invoc_nuagoz',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.madameX.name',
	cond: c(`race(nuagoz)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('mmex'),
	phases: phases('nuagoz', [
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon']],
		['mon', ['jolie'], { effects: [LEARN_INVOCATEUR] }],
		['jolie', ['nuagoz']],
		['nuagoz', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('nuagoz', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['jolie'], ['nuagoz']]),
	inject: [{ dialogId: 'madameX', phaseId: 'begin', linkIds: ['il'] }]
});

// wanwan (en el original: «Guardián de la Jungla») — opción dentro de su conversación habitual.
export const invocWanwanDialog = defineRaceInvocationDialog({
	id: 'invoc_wanwan',
	place: PlaceEnum.PORTE_DE_SYLVENOIRE,
	name: 'npc.forestGuardian.name',
	cond: c(`race(wanwan)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('arbre'),
	phases: phases('wanwan', [
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon'], { effects: [LEARN_INVOCATEUR] }],
		['mon', ['wanwan']],
		['wanwan', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('wanwan', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['wanwan']]),
	inject: [{ dialogId: 'forest_guardian', phaseId: 'begin', linkIds: ['il'] }]
});

// pigmou (en el original: «Chamán Lacio») — opción dentro de su conversación habitual.
export const invocPigmouDialog = defineRaceInvocationDialog({
	id: 'invoc_pigmou',
	place: PlaceEnum.FOSSELAVE,
	name: 'npc.shamanMou.name',
	cond: c(`race(pigmou)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('shaman'),
	phases: phases('pigmou', [
		['il', ['next']],
		['next', ['suite']],
		['suite', ['fin'], { effects: [LEARN_INVOCATEUR] }],
		['fin', ['pigmou']],
		['pigmou', [], { ...FAST }]
	]),
	links: links('pigmou', [['il', undefined, NOT_LEARNED], ['next'], ['suite'], ['fin'], ['pigmou']]),
	inject: [{ dialogId: 'shaman_mou', phaseId: 'begin', linkIds: ['il'] }]
});

// plan (en el original: «Maestro Elemental») — opción dentro de su conversación habitual.
export const invocPlanailleDialog = defineRaceInvocationDialog({
	id: 'invoc_planaille',
	place: PlaceEnum.FOSSELAVE,
	name: 'npc.elMaster.name',
	cond: c(`race(plan)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('elmaster'),
	phases: phases('planaille', [
		['il', ['quoi']],
		['quoi', ['plus']],
		['plus', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['fin'], { effects: [LEARN_INVOCATEUR] }],
		['fin', [], { ...FAST }]
	]),
	links: links('planaille', [['il', undefined, NOT_LEARNED], ['quoi'], ['plus'], ['suite2'], ['suite3'], ['fin']]),
	inject: [{ dialogId: 'elMaster', phaseId: 'begin', linkIds: ['il'] }]
});

// winks (en el original: «Guardia Atlanteido») — opción dentro de su conversación habitual.
export const invocWinksDialog = defineRaceInvocationDialog({
	id: 'invoc_winks',
	place: PlaceEnum.CHUTES_MUTANTES,
	name: 'npc.atlanteGuard.name',
	cond: c(`race(winks)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('garde_atlante'),
	phases: phases('winks', [
		['il', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4'], { effects: [LEARN_INVOCATEUR] }],
		['suite4', [], { ...FAST }]
	]),
	links: links('winks', [['il', undefined, NOT_LEARNED], ['suite'], ['suite2'], ['suite3'], ['suite4']]),
	inject: [{ dialogId: 'atlante_guard', phaseId: 'begin', linkIds: ['il'] }]
});

// gorill (en el original: «El Guía Michel») — opción dentro de su conversación habitual.
export const invocGorillozDialog = defineRaceInvocationDialog({
	id: 'invoc_gorilloz',
	place: PlaceEnum.DINOVILLE,
	name: 'npc.guideMichel.name',
	cond: c(`race(gorill)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('michel'),
	phases: phases('gorilloz', [
		['il', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4'], { effects: [LEARN_INVOCATEUR] }],
		['suite4', [], { ...FAST }]
	]),
	links: links('gorilloz', [['il', undefined, NOT_LEARNED], ['suite'], ['suite2'], ['suite3'], ['suite4']]),
	inject: [{ dialogId: 'guide', phaseId: 'begin', linkIds: ['il'] }]
});

// hippo (en el original: «Maestro Hydargol») — opción dentro de su conversación habitual.
export const invocHippoclampDialog = defineRaceInvocationDialog({
	id: 'invoc_hippoclamp',
	place: PlaceEnum.CHUTES_MUTANTES,
	name: 'npc.hydargol.name',
	cond: c(`race(hippo)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('hydargol'),
	phases: phases('hippoclamp', [
		['il', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4'], { effects: [LEARN_INVOCATEUR] }],
		['suite4', ['go'], { ...FAST }],
		['go', [], { ...FAST }]
	]),
	links: links('hippoclamp', [['il', undefined, NOT_LEARNED], ['suite'], ['suite2'], ['suite3'], ['suite4'], ['go']]),
	inject: [{ dialogId: 'master_hydargol', phaseId: 'begin', linkIds: ['il'] }]
});

// pteroz (en el original: «Profesor Eugenio») — opción dentro de su conversación habitual.
export const invocPterozDialog = defineRaceInvocationDialog({
	id: 'invoc_pteroz',
	place: PlaceEnum.UNIVERSITE,
	name: 'npc.eugene.name',
	cond: c(`race(pteroz)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('professor'),
	phases: phases('pteroz', [
		['il', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4']],
		['suite4', ['suite5'], { ...FAST, effects: [LEARN_INVOCATEUR] }],
		['suite5', ['go']],
		['go', [], { ...FAST }]
	]),
	links: links('pteroz', [
		['il', undefined, NOT_LEARNED],
		['suite'],
		['suite2'],
		['suite3'],
		['suite4'],
		['suite5'],
		['go']
	]),
	inject: [{ dialogId: 'professor_eugene', phaseId: 'talk', linkIds: ['il'] }]
});

// santaz (en el original: «Broc») — opción dentro de su conversación habitual.
export const invocSantazDialog = defineRaceInvocationDialog({
	id: 'invoc_santaz',
	place: PlaceEnum.ATELIER_BROC,
	name: 'npc.broc.name',
	cond: c(`race(santaz)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('broc'),
	phases: phases('santaz', [
		['il', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4']],
		['suite4', ['suite5'], { ...FAST, pnj: { frame: 'stop' } }],
		['suite5', ['suite6'], { effects: [LEARN_INVOCATEUR] }],
		['suite6', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('santaz', [
		['il', undefined, NOT_LEARNED],
		['suite'],
		['suite2'],
		['suite3'],
		['suite4'],
		['suite5'],
		['suite6']
	]),
	inject: [{ dialogId: 'broc', phaseId: 'begin', linkIds: ['il'] }]
});

// mahamu (en el original: «Papy Jose») — opción dentro de su conversación habitual.
export const invocMahamutiDialog = defineRaceInvocationDialog({
	id: 'invoc_mahamuti',
	place: PlaceEnum.PAPY_JOE,
	name: 'npc.papyJoe.name',
	cond: c(`race(mahamu)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('papy'),
	phases: phases('mahamuti', [
		['il', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4']],
		['suite4', ['suite5'], { effects: [LEARN_INVOCATEUR] }],
		['suite5', [], { ...FAST }]
	]),
	links: links('mahamuti', [['il', undefined, NOT_LEARNED], ['suite'], ['suite2'], ['suite3'], ['suite4'], ['suite5']]),
	inject: [{ dialogId: 'papy_joe', phaseId: 'begin', linkIds: ['il'] }]
});

// toufu (en el original: «Maestro Zenit») — opción dentro de su conversación habitual.
export const invocToufufuDialog = defineRaceInvocationDialog({
	id: 'invoc_toufufu',
	place: PlaceEnum.FORCEBRUT,
	name: 'npc.maitrZenit.name',
	cond: c(`race(toufu)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('zenit', '2'),
	phases: phases('toufufu', [
		['il', ['suite']],
		['suite', ['suite2']],
		['suite2', ['suite3']],
		['suite3', ['suite4']],
		['suite4', ['suite5'], { effects: [LEARN_INVOCATEUR] }],
		['suite5', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('toufufu', [['il', undefined, NOT_LEARNED], ['suite'], ['suite2'], ['suite3'], ['suite4'], ['suite5']]),
	inject: [{ dialogId: 'maitrZenit', phaseId: 'begin', linkIds: ['il'] }]
});

// soufle (en el original: «Sabio Menthos») — opción dentro de su conversación habitual.
export const invocSouffletDialog = defineRaceInvocationDialog({
	id: 'invoc_soufflet',
	place: PlaceEnum.OBSERVATOIRE,
	name: 'npc.nimbao.names.menthos',
	cond: c(`race(soufle)+scenario(nimba2,51+)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('sage_mentos'),
	phases: phases('soufflet', [
		['il', ['est']],
		['est', ['bo']],
		['bo', ['mon'], { effects: [LEARN_INVOCATEUR] }],
		['mon', ['soufle']],
		['soufle', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('soufflet', [['il', undefined, NOT_LEARNED], ['est'], ['bo'], ['mon'], ['soufle']]),
	inject: [{ dialogId: 'nimba2_menthos_obs', phaseId: 'begin', linkIds: ['il'] }]
});

// smog (en el original: «Viejo Robot») — opción dentro de su conversación habitual.
export const invocSmogDialog = defineRaceInvocationDialog({
	id: 'invoc_smog',
	place: PlaceEnum.TETE_DE_L_ILE,
	name: 'npc.nimbao.names.oldbot',
	cond: c(`race(smog)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('oldbot'),
	phases: phases('smog', [
		['il', ['smog']],
		['smog', ['oups']],
		['oups', ['grant']],
		['grant', ['antique']],
		['antique', ['skill'], { effects: [LEARN_INVOCATEUR] }],
		['skill', ['go']],
		['go', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('smog', [['il', undefined, NOT_LEARNED], ['smog'], ['oups'], ['grant'], ['antique'], ['skill'], ['go']]),
	inject: [{ dialogId: 'nimbao_oldbot', phaseId: 'begin', linkIds: ['il'] }]
});

// trice (en el original: «Popotholeler») — opción dentro de su conversación habitual.
export const invocTriceragnonDialog = defineRaceInvocationDialog({
	id: 'invoc_triceragnon',
	place: PlaceEnum.GORGES_PROFONDES,
	name: 'npc.speleleologue.name',
	cond: c(`race(trice)+scenario(invoc,1)+(admin()|active(invoc))`),
	pnj: pnj('spelele'),
	phases: phases('triceragnon', [
		['yo', ['quoi']],
		['quoi', ['oh']],
		['oh', ['ance']],
		['ance', ['magie']],
		['magie', ['aie']],
		['aie', ['skill'], { effects: [LEARN_INVOCATEUR] }],
		['skill', ['go']],
		['go', [], { ...FAST, pnj: { frame: 'stop' } }]
	]),
	links: links('triceragnon', [
		['yo', undefined, NOT_LEARNED],
		['quoi'],
		['oh'],
		['ance'],
		['magie'],
		['aie'],
		['skill'],
		['go']
	]),
	inject: [
		{ dialogId: 'speleleologue', phaseId: 'begin', linkIds: ['yo'] },
		{ dialogId: 'speleleologue_ice', phaseId: 'begin', linkIds: ['yo'] }
	]
});

export const invocationDialogs = [
	invocZenitDialog,
	invocRockyDialog,
	invocCastivoreDialog,
	invocSirainDialog,
	invocFerossDialog,
	invocMoueffeDialog,
	invocKabukiDialog,
	invocNuagozDialog,
	invocWanwanDialog,
	invocPigmouDialog,
	invocPlanailleDialog,
	invocWinksDialog,
	invocGorillozDialog,
	invocHippoclampDialog,
	invocPterozDialog,
	invocSantazDialog,
	invocMahamutiDialog,
	invocToufufuDialog,
	invocSouffletDialog,
	invocSmogDialog,
	invocTriceragnonDialog
];
