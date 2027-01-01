import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { Item } from '../../items/itemList.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';
import type { DialogLinkDefinition, DialogPhaseDefinition, DialogPnj } from '../dialog.js';
import type { DialogEffect } from '../dialogEffect.js';

/**
 * Búsqueda de la isla de Nimbao, parte 1 (escenario `nimbao`, pasos 0 a 23).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/nimbao.xml y broc.xml (WebGamesArchives 8b8e2f20).
 * Textos: npc.nimbao.* generados desde esos XML por qa/prueba-0195-juego/nimbao/generar-textos-nimbao.mjs.
 *
 * Diferencias con el original:
 * - Los avances de escenario van en la última fase de cada conversación, porque aquí la condición
 *   del diálogo se vuelve a comprobar en cada respuesta.
 * - Mandrágora no acompaña al Dinoz hasta la Guarida (efecto `friend`, sin soporte): se reúne allí con él.
 * - Lucette y la emboscada de Morg (el combate contra el Venerable debilitado) son combates guionizados:
 *   la historia sigue ganes o pierdas.
 * - El despegue del Flying Broky se sortea en el servidor (efecto `brocFlight`).
 */

const c = (source: string) => parseCondition(source);
const NAMES = 'npc.nimbao.names';
const scenario = (phase: number): DialogEffect => ({ type: 'scenario', scenario: 'nimbao', phase });

function phases(
	dialogKey: string,
	list: Array<[id: string, next: string[], extra?: Partial<DialogPhaseDefinition> & { textId?: string }]>
): Record<string, DialogPhaseDefinition> {
	const result: Record<string, DialogPhaseDefinition> = {};
	for (const [id, next, extra = {}] of list) {
		const { textId, ...rest } = extra;
		result[id] = { id, text: `npc.nimbao.${dialogKey}.dialog.${textId ?? id}`, next, ...rest };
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
			text: `npc.nimbao.${dialogKey}.choice.${id}`,
			target: target ?? id,
			...(cond ? { cond: c(cond) } : {})
		};
	}
	return result;
}

const pnj = (gfx: string, background = '1', frame = 'speak'): DialogPnj => ({ image: false, gfx, frame, background });

const BOB: Partial<DialogPnj> = { image: false, gfx: 'bob', frame: 'speak', background: '1' };
const MANDRA = (frame = 'speak', background = '3'): Partial<DialogPnj> => ({
	image: false,
	gfx: 'mandragore',
	frame,
	background
});
const VENER_HURT: Partial<DialogPnj> = { image: false, gfx: 'vener', frame: 'hurt', background: '1' };
const MORG: Partial<DialogPnj> = { image: true, gfx: 'morg', frame: 'speak', background: '1' };

// 1 — Puerto: el hombre estrafalario.
export const nimbaoPortDialog = defineDialog({
	id: 'nimbao_port',
	place: PlaceEnum.PORT_DE_PRECHE,
	name: `${NAMES}.strangeMan`,
	cond: c('mission(elmawater)+scenario(clinik,1+)+scenario(nimbao,0)+(admin()|active(nimbao))'),
	first: 'begin',
	pnj: pnj('mandragore', '2', 'glou'),
	phases: phases('port', [
		['begin', ['salut', 'quit']],
		['salut', ['poisson', 'quit'], { pnj: { frame: 'speak' } }],
		['poisson', ['soleil'], { pnj: { frame: 'speak' } }],
		['soleil', ['suite'], { pnj: { frame: 'speak' } }],
		['suite', ['qui'], { pnj: { frame: 'speak' } }],
		['qui', ['bye']],
		['bye', [], { fast: true, pnj: { frame: 'parti' }, effects: [scenario(1)] }],
		['quit', [], { fast: true }]
	]),
	links: links('port', [['salut'], ['quit'], ['poisson'], ['soleil'], ['suite'], ['qui'], ['bye']])
});

// 2 — Casa de Bao Bob: Mandrágora visita a su discípulo.
export const nimbaoMeetDialog = defineDialog({
	id: 'nimbao_meet',
	place: PlaceEnum.BAO_BOB,
	name: `${NAMES}.strangeMan`,
	cond: c('scenario(nimbao,1)'),
	first: 'begin',
	pnj: pnj('mandragore', '3', 'rire'),
	phases: phases('meet', [
		['begin', ['quoi']],
		['quoi', ['mais'], { name: `${NAMES}.baoBob`, pnj: BOB }],
		['mais', ['ha'], { name: `${NAMES}.mandragore`, pnj: MANDRA('bla') }],
		['ha', ['age'], { name: `${NAMES}.baoBob`, pnj: BOB }],
		['age', ['bye'], { name: `${NAMES}.mandragore`, pnj: MANDRA('rire') }],
		['bye', ['out'], { name: `${NAMES}.mandragore`, pnj: MANDRA('bla') }],
		['out', [], { fast: true, name: `${NAMES}.baoBob`, pnj: BOB, effects: [scenario(2)] }]
	]),
	links: links('meet', [['quoi'], ['mais'], ['ha'], ['age'], ['bye'], ['out']])
});

// 3 — Bao Bob no quiere hablar.
export const nimbaoBobHushDialog = defineDialog({
	id: 'nimbao_bob_hush',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c('scenario(nimbao,2)'),
	pnj: pnj('bob'),
	phases: phases('bobHush', [
		['dsl', ['grr']],
		['grr', ['out']],
		['out', [], { fast: true, effects: [scenario(3)] }]
	]),
	links: links('bobHush', [['dsl'], ['grr'], ['out']]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['dsl'] }]
});

// 4 — La Villa: Lucette echa al curioso.
export const nimbaoVillaManDialog = defineDialog({
	id: 'nimbao_villa_man',
	place: PlaceEnum.VILLA,
	name: `${NAMES}.strangeMan`,
	cond: c('scenario(nimbao,3)'),
	first: 'begin',
	pnj: pnj('mandragore'),
	phases: phases('villaMan', [
		['begin', ['fight']],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['lucet'], friends: [] }] }],
		['fight_win', [], { textId: 'fight', fast: true, pnj: { frame: 'rire' }, effects: [scenario(4)] }]
	]),
	links: links('villaMan', [['fight']])
});

// 4b — La enfermera recoge al Dinoz y lo lleva a Dinovilla.
export const nimbaoVillaNurseDialog = defineDialog({
	id: 'nimbao_villa_nurse',
	place: PlaceEnum.VILLA,
	name: `${NAMES}.nurse`,
	cond: c('scenario(nimbao,4)'),
	first: 'begin',
	pnj: pnj('infirmiere', '4', 'flou'),
	phases: phases('villaNurse', [
		['begin', ['aide']],
		['aide', ['fin']],
		[
			'fin',
			[],
			{
				fast: true,
				effects: [
					scenario(5),
					{ type: 'heal', amount: 99999 },
					{ type: 'moveRandom', places: [PlaceEnum.DINOVILLE], all: true }
				]
			}
		]
	]),
	links: links('villaNurse', [['aide'], ['fin']])
});

// 5 — Dinovilla: la enfermera.
export const nimbaoDinovilleNurseDialog = defineDialog({
	id: 'nimbao_dnv_nurse',
	place: PlaceEnum.DINOVILLE,
	name: `${NAMES}.nurse`,
	cond: c('scenario(nimbao,5)'),
	first: 'begin',
	pnj: pnj('infirmiere'),
	phases: phases('dnvNurse', [
		['begin', ['ouf']],
		['ouf', ['peau']],
		['peau', ['ha']],
		['ha', ['fin']],
		['fin', [], { fast: true, pnj: { frame: 'stop' }, effects: [scenario(6)] }]
	]),
	links: links('dnvNurse', [['ouf'], ['peau'], ['ha'], ['fin']])
});

// 6 — El fan de Bao.
export const nimbaoFanDialog = defineDialog({
	id: 'nimbao_fan',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoFan.name',
	cond: c('scenario(nimbao,6)'),
	pnj: pnj('baofan'),
	phases: phases('fan', [
		['qui', ['mandra']],
		['mandra', ['bon']],
		['bon', ['oue']],
		['oue', ['fin']],
		['fin', [], { fast: true, effects: [scenario(7)] }]
	]),
	links: links('fan', [['qui'], ['mandra'], ['bon'], ['oue'], ['fin']]),
	inject: [{ dialogId: 'bao_fan', phaseId: 'begin', linkIds: ['qui'] }]
});

// 7 — Bao Bob confiesa: Mandrágora es su maestro.
export const nimbaoBobMasterDialog = defineDialog({
	id: 'nimbao_bob_master',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c('scenario(nimbao,7)'),
	pnj: pnj('bob'),
	phases: phases('bobMaster', [
		['poisson', ['pwned']],
		['pwned', ['mandra']],
		['mandra', ['gardien', 'eleve']],
		['gardien', ['sombre']],
		['eleve', ['mandra']],
		['sombre', ['muet']],
		['muet', ['fin']],
		['fin', [], { fast: true, effects: [scenario(8)] }]
	]),
	links: links('bobMaster', [
		['poisson'],
		['pwned'],
		['mandra'],
		['gardien'],
		['eleve'],
		['sombre'],
		['muet'],
		['fin']
	]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['poisson'] }]
});

// 8 — Fosalava: el turista achicharrado (pista, no avanza el escenario).
export const nimbaoTouristDialog = defineDialog({
	id: 'nimbao_tourist',
	place: PlaceEnum.FOSSELAVE,
	name: `${NAMES}.tourist`,
	cond: c('scenario(nimbao,8)'),
	first: 'begin',
	pnj: pnj('tourist_grill'),
	phases: phases('tourist', [
		['begin', ['ciel', 'fou']],
		['fou', ['fin']],
		['fin', [], { fast: true }],
		['ciel', [], { fast: true }]
	]),
	links: links('tourist', [['ciel'], ['fou'], ['fin']])
});

// 8b — Guarida: el Venerable habla en sueños.
const DODO: Partial<DialogPnj> = { frame: 'dodo' };
export const nimbaoVenerableSleepDialog = defineDialog({
	id: 'nimbao_vener_sleep',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: 'npc.venerable.name',
	cond: c('scenario(nimbao,8)'),
	pnj: pnj('vener'),
	phases: phases('venerSleep', [
		['cache', ['dodo', 'reveil'], { pnj: DODO }],
		['dodo', ['snif', 'reveil'], { pnj: DODO }],
		['snif', ['nimbao', 'reveil2'], { pnj: DODO }],
		['nimbao', ['zzz', 'reveil3'], { pnj: DODO }],
		['reveil3', ['grizorg'], { pnj: DODO }],
		['grizorg', [], { fast: true, pnj: DODO, effects: [scenario(9)] }],
		['reveil', ['fuite'], { pnj: { frame: 'bla' } }],
		['fuite', [], { fast: true, pnj: { frame: 'bla' } }]
	]),
	links: links('venerSleep', [
		['cache'],
		['dodo'],
		['reveil'],
		['snif'],
		['nimbao'],
		['reveil2', 'reveil'],
		['zzz', 'reveil'],
		['reveil3'],
		['grizorg'],
		['fuite']
	]),
	inject: [{ dialogId: 'venerable', phaseId: 'begin', linkIds: ['cache'] }]
});

// 9 — Guarida: la señorita Bao.
export const nimbaoBaobabeDialog = defineDialog({
	id: 'nimbao_baobabe',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: `${NAMES}.baoBabe`,
	cond: c('scenario(nimbao,9)'),
	first: 'begin',
	pnj: pnj('baobabe'),
	phases: phases('baobabe', [
		['begin', ['grizorg']],
		['grizorg', ['peur']],
		['peur', ['arbori', 'dorogon']],
		['arbori', ['suite']],
		['dorogon', ['suite2']],
		['suite', ['dorogon', 'arbori', 'exil']],
		['suite2', ['dorogon', 'arbori', 'exil']],
		['exil', ['fuite']],
		['fuite', ['fin']],
		['fin', [], { fast: true, effects: [scenario(10)] }]
	]),
	links: links('baobabe', [
		['grizorg'],
		['peur'],
		['arbori'],
		['dorogon'],
		['suite'],
		['suite2'],
		['exil'],
		['fuite'],
		['fin']
	])
});

// 10 — Fosalava: el Maestro Elemental «no dice nada».
export const nimbaoElementalMasterDialog = defineDialog({
	id: 'nimbao_elmaster',
	place: PlaceEnum.FOSSELAVE,
	name: 'npc.elMaster.name',
	cond: c('scenario(nimbao,10)'),
	pnj: pnj('elmaster'),
	phases: phases('elmaster', [
		['mandra', ['devoil']],
		['devoil', ['pied']],
		['pied', ['fin']],
		['fin', [], { effects: [scenario(11)] }]
	]),
	links: links('elmaster', [['mandra'], ['devoil'], ['pied'], ['fin']]),
	inject: [{ dialogId: 'elMaster', phaseId: 'begin', linkIds: ['mandra'] }]
});

// 11 — Bao Bob: Mandrágora y el Archidorogon.
export const nimbaoBobQuarrelDialog = defineDialog({
	id: 'nimbao_bob_quarrel',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c('scenario(nimbao,11)'),
	pnj: pnj('bob'),
	phases: phases('bobQuarrel', [
		['froid', ['frere']],
		['frere', ['combat']],
		['combat', ['fin']],
		['fin', [], { fast: true, effects: [scenario(12)] }]
	]),
	links: links('bobQuarrel', [['froid'], ['frere'], ['combat'], ['fin']]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['froid'] }]
});

// 12 — Guarida: emboscada de Morg (retrato original morg.jpg).
// Original (nimbao.xml): la conversación va inyectada en la del Venerable («Creo que estoy viendo algo raro»)
// y el combate es `fight="vener3"`: el Dino contra el Venerable debilitado, que es la paliza que le da Morg.
// Aquí un combate no puede ir en un diálogo inyectado (no volvería a `fight_win`), así que es una conversación
// propia que empieza con el saludo de siempre del Venerable; la de siempre se esconde en los pasos 12 y 13.
export const nimbaoVenerableMorgDialog = defineDialog({
	id: 'nimbao_vener_morg',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: 'npc.venerable.name',
	cond: c('scenario(nimbao,12)|scenario(nimbao,13)'),
	first: 'begin',
	pnj: pnj('vener'),
	phases: {
		begin: { id: 'begin', text: 'npc.venerable.intro.dialog.begin', next: ['morg'] },
		...phases('venerMorg', [
			['morg', ['fight'], { name: `${NAMES}.morg`, pnj: MORG }],
			// A petición del usuario, el combate se ve como la paliza que es: el Venerable debilitado contra Morg,
			// sin el Dino (el servidor lo deja fuera, `scriptedEncounter: 'nimbao_morg_ambush'`), y Morg gana.
			['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['morg'], friends: ['vener3'] }] }],
			['fight_win', ['haha'], { textId: 'fight', pnj: VENER_HURT, effects: [scenario(13)] }],
			['haha', ['aide'], { name: `${NAMES}.morg`, pnj: MORG }],
			['aide', ['grr'], { name: `${NAMES}.morg`, pnj: MORG }],
			['grr', ['fin'], { pnj: VENER_HURT }],
			['fin', [], { fast: true, pnj: VENER_HURT, effects: [scenario(14)] }]
		])
	},
	links: links('venerMorg', [['morg'], ['fight'], ['haha'], ['aide'], ['grr'], ['fin']])
});

// 13 — La Villa: avisar a Mandrágora.
export const nimbaoVillaMandragoreDialog = defineDialog({
	id: 'nimbao_villa_mandra',
	place: PlaceEnum.VILLA,
	name: `${NAMES}.mandragore`,
	cond: c('scenario(nimbao,14)'),
	first: 'begin',
	pnj: pnj('mandragore'),
	phases: phases('villaMandra', [
		['begin', ['combat']],
		['combat', ['aide']],
		['aide', ['noway'], { pnj: { frame: 'rire' } }],
		['noway', ['go']],
		['go', [], { fast: true, pnj: { frame: 'glou' }, effects: [scenario(15)] }]
	]),
	links: links('villaMandra', [['combat'], ['aide'], ['noway'], ['go']])
});

// 14 — Guarida: Mandrágora se marcha a la isla y deja al Venerable envenenado.
export const nimbaoVenerableMandragoreDialog = defineDialog({
	id: 'nimbao_vener_mandra',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: 'npc.venerable.name',
	cond: c('scenario(nimbao,15)|scenario(nimbao,16)'),
	pnj: pnj('vener', '1', 'hurt'),
	phases: phases('venerMandra', [
		['aide', ['hum'], { name: `${NAMES}.mandragore`, pnj: MANDRA('rire', '4') }],
		['hum', ['grizorg']],
		['grizorg', ['colere'], { name: `${NAMES}.mandragore`, pnj: MANDRA('serieuxbla', '4') }],
		['colere', ['oubli'], { name: `${NAMES}.mandragore`, pnj: MANDRA('parti', '4') }],
		['oubli', ['remede']],
		['remede', ['dur']],
		['dur', ['fin']],
		['fin', [], { fast: true, effects: [scenario(17)] }]
	]),
	links: links('venerMandra', [['aide'], ['hum'], ['grizorg'], ['colere'], ['oubli'], ['remede'], ['dur'], ['fin']]),
	inject: [{ dialogId: 'venerable_.hurt', phaseId: 'begin', linkIds: ['aide'] }]
});

// 15 — Bao Bob: ¿cómo subir a la isla?
export const nimbaoBobHelpDialog = defineDialog({
	id: 'nimbao_bob_help',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c('scenario(nimbao,17)'),
	pnj: pnj('bob'),
	phases: phases('bobHelp', [
		['histoire', ['nimbao', 'grizorg', 'remede']],
		['nimbao', ['grizorg', 'remede', 'nimbao']],
		['grizorg', ['remede', 'nimbao', 'grizorg']],
		['remede', ['moyen', 'remede', 'grizorg', 'nimbao']],
		['moyen', ['ok']],
		['fin', [], { fast: true, effects: [scenario(18)] }]
	]),
	links: links('bobHelp', [['histoire'], ['nimbao'], ['grizorg'], ['remede'], ['moyen'], ['ok', 'fin']]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['histoire'] }]
});

// 16 — Puerto: el parroquiano de la taberna.
export const nimbaoPilierDialog = defineDialog({
	id: 'nimbao_pilier',
	place: PlaceEnum.PORT_DE_PRECHE,
	name: `${NAMES}.pilier`,
	cond: c('scenario(nimbao,18)'),
	first: 'begin',
	pnj: pnj('pilier'),
	phases: phases('pilier', [
		['begin', ['poivrot']],
		['poivrot', ['broc']],
		['broc', ['gloups']],
		['gloups', ['fin']],
		['fin', [], { fast: true, pnj: { frame: 'stop' }, effects: [scenario(19)] }]
	]),
	links: links('pilier', [['poivrot'], ['broc'], ['gloups'], ['fin']])
});

// ---------------------------------------------------------------------------------------------
// Broc y el Flying Broky 5 (broc.xml).

const BROC_TAGS = 'tag(brocport)|tag(brocbslt)|tag(brocilewkk)';

/** El taller vacío complementa la condición del diálogo principal de Broc. */
export const nimbaoBrocAbsentDialog = defineDialog({
	id: 'nimbao_broc_absent',
	place: PlaceEnum.ATELIER_BROC,
	name: `${NAMES}.broc`,
	cond: c(`!hourrand(24,4+)|${BROC_TAGS}`),
	first: 'begin',
	pnj: pnj('broc', '5', 'parti'),
	phases: phases('broc_absent', [['begin', [], { fast: true }]]),
	links: {}
});

/** Opciones de viaje añadidas al diálogo del taller (broc.dialog.ts). */
export const nimbaoBrocWorkshopDialog = defineDialog({
	id: 'nimbao_broc_workshop',
	place: PlaceEnum.ATELIER_BROC,
	name: 'npc.broc.name',
	cond: c('scenario(nimbao,19+)'),
	pnj: pnj('broc', '5'),
	phases: phases('broc_workshop', [
		['voyage', ['gloups']],
		['gloups', ['go']],
		['go', ['nrj', 'tantpis']],
		[
			'nrj',
			['fin'],
			{
				special: [{ type: 'useIngredient', ingredientId: 13, count: 1 }],
				effects: [scenario(20)]
			}
		],
		['fin', [], { fast: true, pnj: { frame: 'stop' } }],
		['tantpis', [], { pnj: { frame: 'stop' } }],
		['voyage2', ['noroute', 'depart_4']],
		['voyage3', ['noroute', 'safe']],
		['safe', [], { fast: true, effects: [{ type: 'brocFlight' }] }],
		['depart', [], { textId: 'depart_4', fast: true, effects: [{ type: 'brocFlight' }] }],
		['noroute', [], { fast: true, pnj: { frame: 'stop' } }]
	]),
	links: links('broc_workshop', [
		['voyage', 'voyage', 'scenario(nimbao,19)+scenario(nimba2,37-)'],
		['gloups'],
		['go'],
		['nrj', 'nrj', 'hasingr(energie_foudre)'],
		['tantpis'],
		['fin'],
		['voyage2', 'voyage2', '(scenario(nimbao,20)|scenario(nimbao,22+))+scenario(nimba2,37-)'],
		['noroute'],
		// Texto del enlace: el mismo «¡Nimbao, allá vamos!» de depart_1..depart_5.
		['depart_4', 'depart', '(scenario(nimbao,20)|scenario(nimbao,22+))+scenario(nimba2,37-)'],
		['voyage3', 'voyage3', 'scenario(nimba2,51+)'],
		['safe', 'safe', 'scenario(nimba2,51+)']
	]),
	inject: [{ dialogId: 'broc', phaseId: 'begin', linkIds: ['voyage', 'voyage2', 'voyage3'] }]
});

// Visitas horarias independientes de los accidentes. Nunca quitan las etiquetas de rescate.
export const brocVisits = (
	[
		[PlaceEnum.ILE_WAIKIKI, 'beach', '2'],
		[PlaceEnum.PENTES_DE_BASALTE, 'basalt', '3'],
		[PlaceEnum.PORT_DE_PRECHE, 'port', '1']
	] as const
).map(([place, key, background], index) =>
	defineDialog({
		id: 'nimbao_broc_visit_' + key,
		place,
		name: NAMES + '.broc',
		cond: c('hourrand(24,' + (index + 1) + ')+(active(mbroc)|active(nimbao))+!(' + BROC_TAGS + ')'),
		first: 'begin',
		pnj: pnj('broc', background, 'nue'),
		phases: phases('broc_visit', [
			['begin', ['bye']],
			['bye', [], { fast: true, textId: key, pnj: { frame: 'stop' } }]
		]),
		links: links('broc_visit', [['bye']])
	})
);

/** Llegada a la Cabeza de la Isla. */
export const nimbaoBrocArrivalDialog = defineDialog({
	id: 'nimbao_broc_arrival',
	place: PlaceEnum.TETE_DE_L_ILE,
	name: `${NAMES}.broc`,
	cond: c('scenario(nimbao,22)'),
	first: 'begin',
	pnj: pnj('broc', '4'),
	phases: phases('broc_arrival', [
		['begin', ['wouhou']],
		['wouhou', ['fin']],
		['fin', [], { fast: true, pnj: { frame: 'stop' }, effects: [scenario(23)] }]
	]),
	links: links('broc_arrival', [['wouhou'], ['fin']])
});

/** Volver a la superficie desde Nimbao. */
export const nimbaoBrocIslandReturnDialog = defineDialog({
	id: 'nimbao_broc_return',
	place: PlaceEnum.TETE_DE_L_ILE,
	name: `${NAMES}.broc`,
	cond: c('scenario(nimbao,23+)'),
	first: 'begin',
	pnj: pnj('broc', '4'),
	phases: phases('broc_islandReturn', [
		['begin', ['retour', 'noretour']],
		[
			'retour',
			[],
			{
				fast: true,
				pnj: { frame: 'stop' },
				effects: [{ type: 'moveRandom', places: [PlaceEnum.ATELIER_BROC, PlaceEnum.PORT_DE_PRECHE], all: true }]
			}
		],
		['noretour', [], { fast: true, pnj: { frame: 'stop' } }]
	]),
	links: links('broc_islandReturn', [['retour'], ['noretour']])
});

function crashDialog(id: string, key: string, place: PlaceEnum, tag: string, background: string) {
	return defineDialog({
		id,
		place,
		name: `${NAMES}.broc`,
		// El original solo lo pone en el paso 20; aquí también tras llegar a la isla,
		// para que la etiqueta no deje el taller vacío para siempre.
		cond: c(`scenario(nimbao,20+)+tag(${tag})`),
		first: 'begin',
		pnj: pnj('broc', background, 'nue'),
		phases: phases(key, [
			['begin', ['oups']],
			['oups', [], { fast: true, pnj: { frame: 'stop' }, effects: [{ type: 'removeTag', name: tag }] }]
		]),
		links: links(key, [['oups']])
	});
}

export const nimbaoBrocCrashWaikikiDialog = crashDialog(
	'nimbao_broc_crash_wkk',
	'broc_crashWkk',
	PlaceEnum.ILE_WAIKIKI,
	'brocilewkk',
	'1'
);
export const nimbaoBrocCrashBasaltDialog = crashDialog(
	'nimbao_broc_crash_bslt',
	'broc_crashBslt',
	PlaceEnum.PENTES_DE_BASALTE,
	'brocbslt',
	'3'
);
export const nimbaoBrocCrashPortDialog = crashDialog(
	'nimbao_broc_crash_port',
	'broc_crashPort',
	PlaceEnum.PORT_DE_PRECHE,
	'brocport',
	'2'
);

// ---------------------------------------------------------------------------------------------
// Parte 2: del Robot viejo al Diccionario (pasos 23 a 42). oldbot.xml, boulo.xml, chen.xml y nimbao.xml.
// Las fases en dialecto Arboris (dialect="arbori") muestran el texto cifrado `<id>_arbori`.
// Animaciones originales `public/swf/oldbot.swf`, `boulo.swf` y `chen.swf` (dinorpg-extra, «PNJ (SWF)»).

const ARBORI = { textId: 'begin_arbori' };
const STOP: Partial<DialogPhaseDefinition> = { fast: true, pnj: { frame: 'stop' } };

/** El Robot viejo, en el Extremo de la isla: responde según el paso de la búsqueda. */
export const nimbaoOldBotDialog = defineDialog({
	id: 'nimbao_oldbot',
	place: PlaceEnum.TETE_DE_L_ILE,
	name: `${NAMES}.oldbot`,
	cond: c('scenario(nimbao,23+)'),
	first: 'begin',
	pnj: pnj('oldbot'),
	phases: phases('oldbot', [
		['begin', ['bzi1', 'bzi2', 'bzi3', 'bzi4', 'bzi5', 'bzi9', 'bzi6', 'bzi7', 'bzi8'], STOP],
		['bzi1', ['gzi1']],
		['gzi1', ['tzi1']],
		['tzi1', ['gzu1']],
		['gzu1', [], { ...STOP, effects: [scenario(24)] }],
		['bzi2', ['gzi2']],
		['gzi2', [], STOP],
		['bzi3', ['gzi3']],
		['gzi3', ['gzu3']],
		['gzu3', [], STOP],
		['bzi4', ['gzi4']],
		['gzi4', ['gzu4']],
		['gzu4', [], STOP],
		['bzi5', ['gzi5']],
		['gzi5', ['gza5']],
		['gza5', ['gzu5']],
		['gzu5', [], { ...STOP, effects: [scenario(26)] }],
		['bzi9', ['gzi9']],
		['gzi9', [], STOP],
		['bzi6', ['gzi6']],
		['gzi6', ['gzu6']],
		['gzu6', [], { ...STOP, effects: [scenario(36)] }],
		['bzi7', ['gzu7']],
		['gzu7', [], STOP],
		['bzi8', ['gza8']],
		['gza8', ['gzu8']],
		['gzu8', [], STOP]
	]),
	links: links('oldbot', [
		['bzi1', 'bzi1', 'scenario(nimbao,23)'],
		['bzi2', 'bzi2', 'scenario(nimbao,24+)'],
		['bzi3', 'bzi3', 'scenario(nimbao,24+)'],
		['bzi4', 'bzi4', 'scenario(nimbao,24+)'],
		['bzi5', 'bzi5', 'scenario(nimbao,25)'],
		['bzi9', 'bzi9', 'scenario(nimbao,33)'],
		['bzi6', 'bzi6', 'scenario(nimbao,35)'],
		['bzi7', 'bzi7', 'scenario(nimbao,35+)'],
		['bzi8', 'bzi8', 'scenario(nimbao,42+)'],
		['gzi1'],
		['tzi1'],
		['gzu1'],
		['gzi2'],
		['gzi3'],
		['gzu3'],
		['gzi4'],
		['gzu4'],
		['gzi5'],
		['gza5'],
		['gzu5'],
		['gzi9'],
		['gzi6'],
		['gzu6'],
		['gzu7'],
		['gza8'],
		['gzu8']
	])
});

/** El Soldado de Grizorg que vigila el Puente (habla en Arboris). */
export const nimbaoBridgeGuardDialog = defineDialog({
	id: 'nimbao_bridge_guard',
	place: PlaceEnum.PONT,
	name: `${NAMES}.soldier`,
	cond: c('scenario(nimbao,23+)'),
	first: 'begin',
	pnj: pnj('boulo'),
	phases: phases('bridgeGuard', [
		['begin', ['non', 'non2', 'mot'], ARBORI],
		['non', [], { ...STOP, effects: [scenario(25)] }],
		['non2', [], STOP],
		['mot', [], STOP]
	]),
	links: links('bridgeGuard', [
		['non', 'non', 'scenario(nimbao,24)'],
		['non2', 'non2', 'scenario(nimbao,25+)'],
		['mot', 'mot', 'scenario(nimbao,34)']
	])
});

/** El mismo soldado, de guardia en la Ciudad Arboris mientras se cruzan las infiltraciones 3 a 5. */
export const nimbaoCityGuardDialog = defineDialog({
	id: 'nimbao_city_guard',
	place: PlaceEnum.CITE_ARBORIS,
	name: `${NAMES}.soldier`,
	cond: c('scenario(nimbao,28+)+scenario(nimbao,32-)'),
	first: 'begin',
	pnj: pnj('boulo'),
	phases: phases('cityGuard', [
		['begin', ['non'], ARBORI],
		['non', [], STOP]
	]),
	links: links('cityGuard', [['non']])
});

/** Chen, en la Ciudad Arboris: todavía no se la entiende. */
export const nimbaoChenFirstDialog = defineDialog({
	id: 'nimbao_chen_first',
	place: PlaceEnum.CITE_ARBORIS,
	name: `${NAMES}.chen`,
	cond: c('scenario(nimbao,28+)+scenario(nimbao,33-)'),
	first: 'begin',
	pnj: pnj('chen'),
	phases: phases('chenFirst', [
		['begin', ['non', 'non2'], ARBORI],
		['non', [], { ...STOP, effects: [scenario(30)] }],
		['non2', [], STOP]
	]),
	links: links('chenFirst', [
		['non', 'non', 'scenario(nimbao,28)'],
		['non2', 'non2', '!scenario(nimbao,28)']
	])
});

/** Chen reconoce la palabra del Venerable y cuenta dónde está el laboratorio. */
export const nimbaoChenWordDialog = defineDialog({
	id: 'nimbao_chen_word',
	place: PlaceEnum.CITE_ARBORIS,
	name: `${NAMES}.chen`,
	cond: c('scenario(nimbao,34)'),
	first: 'begin',
	pnj: pnj('chen'),
	phases: phases('chenWord', [
		['begin', ['non', 'mot'], ARBORI],
		['non', [], STOP],
		['mot', ['vener']],
		['vener', ['ou']],
		['ou', ['fin']],
		['fin', [], { ...STOP, effects: [scenario(35)] }]
	]),
	links: links('chenWord', [['non'], ['mot'], ['vener'], ['ou'], ['fin']])
});

/** Chen espera a que su tienda abra. */
export const nimbaoChenWaitDialog = defineDialog({
	id: 'nimbao_chen_wait',
	place: PlaceEnum.CITE_ARBORIS,
	name: `${NAMES}.chen`,
	cond: c('scenario(nimbao,35+)+scenario(nimbao,41-)'),
	first: 'begin',
	pnj: pnj('chen'),
	phases: phases('chenWait', [['begin', []]]),
	links: {}
});

/** Chen con la tienda abierta (las misiones de Chen no están en el juego). */
export const nimbaoChenShopDialog = defineDialog({
	id: 'nimbao_chen_shop',
	place: PlaceEnum.CITE_ARBORIS,
	name: `${NAMES}.chen`,
	cond: c('scenario(nimbao,42+)'),
	first: 'begin',
	pnj: pnj('chen'),
	phases: phases('chenShop', [['begin', []]]),
	links: {}
});

// 33 — Bao Bob, la señorita Bao y el Venerable: una palabra en Arboris.
export const nimbaoBobWordDialog = defineDialog({
	id: 'nimbao_bob_word',
	place: PlaceEnum.BAO_BOB,
	name: 'npc.baoBob.name',
	cond: c('scenario(nimbao,33)'),
	pnj: pnj('bob'),
	phases: phases('bobWord', [
		['prob', ['dsl']],
		['dsl', [], { fast: true }]
	]),
	links: links('bobWord', [['prob'], ['dsl']]),
	inject: [{ dialogId: 'bao_bob', phaseId: 'begin', linkIds: ['prob'] }]
});

export const nimbaoBaobabeWordDialog = defineDialog({
	id: 'nimbao_baobabe_word',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: `${NAMES}.baoBabe`,
	cond: c('scenario(nimbao,33)'),
	first: 'begin',
	pnj: pnj('baobabe'),
	phases: phases('baobabeWord', [
		['begin', ['prob']],
		['prob', ['dsl']],
		['dsl', [], { fast: true }]
	]),
	links: links('baobabeWord', [['prob'], ['dsl']])
});

export const nimbaoVenerableWordDialog = defineDialog({
	id: 'nimbao_vener_word',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: 'npc.venerable.name',
	cond: c('scenario(nimbao,33)'),
	pnj: pnj('vener', '1', 'hurt'),
	phases: phases('venerWord', [
		['prob', ['cool']],
		['cool', ['fin']],
		['fin', [], { fast: true, effects: [scenario(34)] }]
	]),
	links: links('venerWord', [['prob'], ['cool'], ['fin']]),
	inject: [{ dialogId: 'venerable_.hurt', phaseId: 'begin', linkIds: ['prob'] }]
});

// 39 — Cima de la Montaña Sagrada: Morg espera en el laboratorio.
export const nimbaoSummitMorgDialog = defineDialog({
	id: 'nimbao_summit_morg',
	place: PlaceEnum.SOMMET_DU_MONT_SACRE,
	name: `${NAMES}.unknown`,
	cond: c('scenario(nimbao,39)'),
	first: 'begin',
	pnj: { image: true, gfx: 'morg', frame: 'speak', background: '2' },
	phases: phases('summitMorg', [
		['begin', ['quoi']],
		['quoi', ['morg']],
		['morg', ['fight'], { name: `${NAMES}.morg` }],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['morg'], friends: [] }] }],
		['fight_win', ['keuf'], { textId: 'fight', name: `${NAMES}.morg`, effects: [scenario(41)] }],
		['keuf', [], { fast: true }]
	]),
	links: links('summitMorg', [['quoi'], ['morg'], ['fight'], ['keuf']])
});

// 41 — El Elixir de vida cura al Venerable, que entrega el Diccionario.
export const nimbaoVenerableCureDialog = defineDialog({
	id: 'nimbao_vener_cure',
	place: PlaceEnum.REPAIRE_DU_VENERABLE,
	name: 'npc.venerable.name',
	cond: c('scenario(nimbao,41)+hasobject(elixir_of_life)'),
	pnj: pnj('vener', '1', 'hurt'),
	phases: phases('venerCure', [
		['aide', ['merci']],
		['merci', ['mandra'], { fast: true }],
		['mandra', ['fini'], { pnj: { frame: 'speak' } }],
		['fini', ['fin'], { pnj: { frame: 'speak' } }],
		[
			'fin',
			[],
			{
				pnj: { frame: 'speak' },
				special: [{ type: 'useItem', itemId: Item.ELIXIR_OF_LIFE, count: 1 }, { type: 'popup' }],
				effects: [scenario(42), { type: 'collection', collection: 'dico1' }]
			}
		]
	]),
	links: links('venerCure', [['aide'], ['merci'], ['mandra'], ['fini'], ['fin']]),
	inject: [{ dialogId: 'venerable_.hurt', phaseId: 'begin', linkIds: ['aide'] }]
});

export const nimbaoDialogs = [
	nimbaoPortDialog,
	nimbaoMeetDialog,
	nimbaoBobHushDialog,
	nimbaoVillaManDialog,
	nimbaoVillaNurseDialog,
	nimbaoDinovilleNurseDialog,
	nimbaoFanDialog,
	nimbaoBobMasterDialog,
	nimbaoTouristDialog,
	nimbaoVenerableSleepDialog,
	nimbaoBaobabeDialog,
	nimbaoElementalMasterDialog,
	nimbaoBobQuarrelDialog,
	nimbaoVenerableMorgDialog,
	nimbaoVillaMandragoreDialog,
	nimbaoVenerableMandragoreDialog,
	nimbaoBobHelpDialog,
	nimbaoPilierDialog,
	nimbaoBrocAbsentDialog,
	nimbaoBrocWorkshopDialog,
	nimbaoBrocArrivalDialog,
	nimbaoBrocIslandReturnDialog,
	nimbaoBrocCrashWaikikiDialog,
	nimbaoBrocCrashBasaltDialog,
	nimbaoBrocCrashPortDialog,
	...brocVisits,
	nimbaoOldBotDialog,
	nimbaoBridgeGuardDialog,
	nimbaoCityGuardDialog,
	nimbaoChenFirstDialog,
	nimbaoChenWordDialog,
	nimbaoChenWaitDialog,
	nimbaoChenShopDialog,
	nimbaoBobWordDialog,
	nimbaoBaobabeWordDialog,
	nimbaoVenerableWordDialog,
	nimbaoSummitMorgDialog,
	nimbaoVenerableCureDialog
];
