import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { Item, itemList } from '../../items/itemList.js';
import {
	FMEDAL_FORGE_COST,
	FMEDAL_FORGE_WAIT_HOURS,
	FMEDAL_SCENARIO_KEY,
	FMEDAL_SCENARIO_STEPS as STEP,
	FMEDAL_TRANSLATION_WAIT_HOURS,
	FMEDAL_WINE_TAG
} from '../../scenarios/data/fmedalScenario.js';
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
 * El medallón de tres ojos y el Templo Celeste (escenario `fmedal`, pasos 0 a 15).
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/medalquest.xml y rhubarbe.xml (WebGamesArchives 8b8e2f20).
 * Los 7 fragmentos se excavan en app/server/src/Dinoz/Controller/digTreasures.controller.ts y las
 * misiones de Rhubarbapapa están en missions/data/rhubarbe.missions.ts.
 *
 * Diferencias con el original:
 * - Los avances van en la última fase de cada conversación, porque aquí la condición del diálogo se
 *   vuelve a comprobar en cada respuesta. Tras el combate con Rhubarbapapa el avance va en `fight_win`.
 * - Las conversaciones con personajes que ya están en el lugar se inyectan en la suya de siempre, y
 *   todas sus respuestas llevan la condición del paso (el servidor solo revisa la del anfitrión).
 * - La herrera y el Vendedor de vino salen solos, salvo que ya estén en el lugar por otro motivo.
 * - Menthos y la herrera avisan si se vuelve antes de tiempo (textos propios), y el último texto de
 *   cada paso añade adónde ir después.
 * - El vino es una marca de la cuenta (`FMEDAL_WINE_TAG`), no un efecto oculto del Dino.
 * - Falta Saúl (Lago Celeste): no existe en el juego. Su pista va en el último texto de Mandrágora.
 */

const c = (source: string) => parseCondition(source);
const T = 'npc.fmedal';
const NAMES = `${T}.names`;
const step = (n: number) => `scenario(${FMEDAL_SCENARIO_KEY},${n})`;
const scenario = (phase: number): DialogEffect => ({ type: 'scenario', scenario: FMEDAL_SCENARIO_KEY, phase });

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

type LinkExtra = { target?: string; cond?: string; textId?: string };

/** `cond`: la condición que llevan todas las respuestas (obligatoria en las conversaciones inyectadas). */
function links(
	dialogKey: string,
	list: Array<[id: string, extra?: LinkExtra]>,
	cond?: string
): Record<string, DialogLinkDefinition> {
	const result: Record<string, DialogLinkDefinition> = {};
	for (const [id, { target, cond: own, textId } = {}] of list) {
		const source = [cond, own].filter(Boolean).join('+');
		result[id] = {
			id,
			text: `${T}.${dialogKey}.choice.${textId ?? id}`,
			target: target ?? id,
			...(source ? { cond: c(source) } : {})
		};
	}
	return result;
}

const pnj = (gfx: string, background: string, frame: string): DialogPnj => ({ image: false, gfx, frame, background });
const inject = (dialogId: string, linkIds: string[], phaseId = 'begin'): DialogInjectionDefinition[] => [
	{ dialogId, phaseId, linkIds }
];
const FAST = { fast: true };
const FAST_STOP = { fast: true, frame: 'stop' };

const PROFESSOR = { place: PlaceEnum.UNIVERSITE, name: 'npc.eugene.name', pnj: pnj('professor', '1', 'speak') };
const MENTHOS_OBS = {
	place: PlaceEnum.OBSERVATOIRE,
	name: `${NAMES}.menthos`,
	pnj: pnj('sage_mentos', '1', 'speak')
};
const MANDRAGORE = { place: PlaceEnum.VILLA, name: `${NAMES}.mandragore`, pnj: pnj('mandragore', '5', 'glou') };
const BAO_BOB = { place: PlaceEnum.BAO_BOB, name: 'npc.baoBob.name', pnj: pnj('bob', '1', 'speak') };

// 0 — Palacio: Pistache, el nuevo Archidorogón, se aburre y pide un relato.
const START = `(admin()|active(fmedal))+scenario(caush,44+)+${step(STEP.NOT_STARTED)}`;
export const fmedalPistacheDialog = defineDialog({
	id: 'fmedal_pistache',
	place: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
	name: `${NAMES}.pistache`,
	cond: c('scenario(nimba2,51+)'),
	first: 'begin',
	pnj: pnj('pistache', '6', 'speak'),
	phases: phases('pistache', [
		['begin', ['bored', 'wtf']],
		['bored', ['caush']],
		['caush', ['dos']],
		['dos', ['biblio']],
		['biblio', [], { effects: [scenario(STEP.LIBRARY)] }],
		['wtf', []]
	]),
	links: links('pistache', [
		['bored', { cond: START }],
		['caush', { cond: START }],
		['dos', { cond: START }],
		['biblio', { cond: START }],
		['wtf', { cond: step(STEP.LIBRARY) }]
	])
});

// 1 — Universidad: el Profesor Eugenio presta «Las Peregrinaciones».
export const fmedalProfessorBookDialog = defineDialog({
	id: 'fmedal_professor_book',
	...PROFESSOR,
	cond: c(step(STEP.LIBRARY)),
	phases: phases('profBook', [
		['legend', ['book']],
		['book', ['old']],
		['old', ['doro']],
		['doro', [], { effects: [scenario(STEP.MENTHOS)] }]
	]),
	links: links('profBook', [['legend'], ['book'], ['old'], ['doro']], step(STEP.LIBRARY)),
	inject: inject('professor_eugene', ['legend'], 'talk')
});

// 2 — Palacio: Menthos pide ir a su laboratorio (no avanza).
export const fmedalMenthosPalaceDialog = defineDialog({
	id: 'fmedal_menthos_palace',
	place: PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
	name: `${NAMES}.menthos`,
	cond: c(step(STEP.MENTHOS)),
	pnj: pnj('sage_mentos', '2', 'speak'),
	phases: phases('menthosPalace', [['biblio', []]]),
	links: links('menthosPalace', [['biblio']], step(STEP.MENTHOS)),
	inject: inject('nimba2_menthos_palace', ['biblio'])
});

// 2 — Observatorio: Menthos se queda con el libro para traducirlo.
export const fmedalMenthosBookDialog = defineDialog({
	id: 'fmedal_menthos_book',
	...MENTHOS_OBS,
	cond: c(step(STEP.MENTHOS)),
	phases: phases('menthosBook', [
		['ques5', ['alors']],
		['alors', ['ermite']],
		['ermite', ['livre']],
		['livre', [], { effects: [scenario(STEP.TRANSLATION)] }]
	]),
	links: links('menthosBook', [['ques5'], ['alors'], ['ermite'], ['livre']], step(STEP.MENTHOS)),
	inject: inject('nimba2_menthos_obs', ['ques5'])
});

// 3 — Observatorio, 1 hora después: habla de Rhubarbapapa y falta una página.
const TRANSLATED = `${step(STEP.TRANSLATION)}+(admin()|swait(${FMEDAL_SCENARIO_KEY},${FMEDAL_TRANSLATION_WAIT_HOURS}))`;
export const fmedalMenthosTranslatedDialog = defineDialog({
	id: 'fmedal_menthos_translated',
	...MENTHOS_OBS,
	cond: c(TRANSLATED),
	phases: phases('menthosTranslated', [
		['missing', ['omg']],
		['omg', ['roche']],
		['roche', [], { effects: [scenario(STEP.PROFESSOR)] }]
	]),
	links: links('menthosTranslated', [['missing'], ['omg'], ['roche']], TRANSLATED),
	inject: inject('nimba2_menthos_obs', ['missing'])
});
const TRANSLATING = `${step(STEP.TRANSLATION)}+!admin()+!swait(${FMEDAL_SCENARIO_KEY},${FMEDAL_TRANSLATION_WAIT_HOURS})`;
export const fmedalMenthosTooEarlyDialog = defineDialog({
	id: 'fmedal_menthos_too_early',
	...MENTHOS_OBS,
	cond: c(TRANSLATING),
	phases: phases('menthosTooEarly', [['wait', []]]),
	links: links('menthosTooEarly', [['wait']], TRANSLATING),
	inject: inject('nimba2_menthos_obs', ['wait'])
});

// 4 — Universidad: el último que se llevó el libro fue Don Bao Bob.
export const fmedalProfessorPageDialog = defineDialog({
	id: 'fmedal_professor_page',
	...PROFESSOR,
	cond: c(step(STEP.PROFESSOR)),
	phases: phases('profPage', [
		['page', ['part']],
		['part', ['bao']],
		['bao', [], { ...FAST, effects: [scenario(STEP.BAO_BOB)] }]
	]),
	links: links('profPage', [['page'], ['part'], ['bao']], step(STEP.PROFESSOR)),
	inject: inject('professor_eugene', ['page'], 'talk')
});

// 5 — Villa: Mandrágora no quiere hablar de la página (no avanza).
export const fmedalMandragoreDeniesDialog = defineDialog({
	id: 'fmedal_mandragore_denies',
	...MANDRAGORE,
	cond: c(step(STEP.BAO_BOB)),
	phases: phases('mandraDenies', [['missing', []]]),
	links: links('mandraDenies', [['missing']], step(STEP.BAO_BOB)),
	inject: inject('nimba2_mandra_villa', ['missing'])
});

// 5 — Casa de Bao Bob: la página la perdió Mandrágora.
export const fmedalBobPageDialog = defineDialog({
	id: 'fmedal_bob_page',
	...BAO_BOB,
	cond: c(step(STEP.BAO_BOB)),
	phases: phases('bobPage', [
		['envol', ['tous']],
		['tous', ['why']],
		['why', ['hasard']],
		['hasard', ['isee']],
		['isee', ['hopenot']],
		['hopenot', [], { ...FAST_STOP, effects: [scenario(STEP.COCKTAIL)] }]
	]),
	links: links('bobPage', [['envol'], ['tous'], ['why'], ['hasard'], ['isee'], ['hopenot']], step(STEP.BAO_BOB)),
	inject: inject('bao_bob', ['envol'])
});

// 6 — Villa: solo quien se bebe el cóctel de Mandrágora sigue; despierta en la Clínica con su grupo.
const REPLIES = ['rep1', 'rep2', 'rep3', 'rep4'];
export const fmedalMandragoreCocktailDialog = defineDialog({
	id: 'fmedal_mandragore_cocktail',
	...MANDRAGORE,
	cond: c(step(STEP.COCKTAIL)),
	phases: phases('mandraCocktail', [
		['missing', REPLIES, { frame: 'bla' }],
		['rep1', REPLIES],
		['rep2', ['next2'], { frame: 'rire' }],
		['next2', REPLIES],
		['rep3', ['next3']],
		['next3', ['ouch', 'nouch']],
		['nouch', REPLIES, { frame: 'rire' }],
		['ouch', ['sur', 'pasur'], { frame: 'bla' }],
		[
			'sur',
			[],
			{
				...FAST,
				frame: 'rire',
				effects: [scenario(STEP.SURVIVED), { type: 'moveRandom', places: [PlaceEnum.CLINIQUE], all: true }]
			}
		],
		['rep4', ['next4'], { frame: 'serieuxbla' }],
		['next4', REPLIES, { frame: 'rire' }]
	]),
	links: links(
		'mandraCocktail',
		[
			['missing'],
			['rep1'],
			['rep2'],
			['rep3'],
			['rep4'],
			['next2'],
			['next3'],
			['ouch', { cond: 'clanact(hopita)' }],
			['nouch'],
			['sur'],
			['pasur', { target: 'nouch' }],
			['next4']
		],
		step(STEP.COCKTAIL)
	),
	inject: inject('nimba2_mandra_villa', ['missing'])
});

// 7 — Clínica: Ana Tomía (opcional, no avanza).
export const fmedalNurseDialog = defineDialog({
	id: 'fmedal_nurse',
	place: PlaceEnum.CLINIQUE,
	name: 'npc.clinic.name',
	cond: c(step(STEP.SURVIVED)),
	pnj: pnj('infirmiere', '3', 'speak'),
	phases: phases('nurse', [
		['cuite', ['back']],
		['back', ['go']],
		['go', [], FAST_STOP]
	]),
	links: links('nurse', [['cuite'], ['back'], ['go']], step(STEP.SURVIVED)),
	inject: inject('clinic_anna_services', ['cuite'])
});

// 7 — Villa: el portal, y la llave rota en 7 fragmentos. Los echa Sofía.
export const fmedalMandragoreKeyDialog = defineDialog({
	id: 'fmedal_mandragore_key',
	...MANDRAGORE,
	cond: c(step(STEP.SURVIVED)),
	phases: phases('mandraKey', [
		['dur', ['medal'], { frame: 'bla' }],
		['medal', ['info'], { frame: 'bla' }],
		['info', ['courage'], { frame: 'bla' }],
		['courage', ['arf'], { frame: 'bla' }],
		['arf', ['tapluska'], { frame: 'bla' }],
		[
			'tapluska',
			[],
			{
				...FAST,
				name: `${NAMES}.sofia`,
				pnj: pnj('sofia', '2', 'plage'),
				effects: [scenario(STEP.FRAGMENTS)]
			}
		]
	]),
	links: links('mandraKey', [['dur'], ['medal'], ['info'], ['courage'], ['arf'], ['tapluska']], step(STEP.SURVIVED)),
	inject: inject('nimba2_mandra_villa', ['dur'])
});

// 8 — Pistas de dónde excavar los fragmentos (ninguna avanza).
const SEARCH = step(STEP.FRAGMENTS);
export const fmedalMandragoreReminderDialog = defineDialog({
	id: 'fmedal_mandragore_reminder',
	...MANDRAGORE,
	cond: c(SEARCH),
	phases: phases('mandraReminder', [['dur', [], { frame: 'bla' }]]),
	links: links('mandraReminder', [['dur']], SEARCH),
	inject: inject('nimba2_mandra_villa', ['dur'])
});
export const fmedalMenthosHintDialog = defineDialog({
	id: 'fmedal_menthos_hint',
	...MENTHOS_OBS,
	cond: c(SEARCH),
	phases: phases('menthosHint', [
		['fragment', ['ou']],
		['ou', ['goforit']],
		['goforit', [], FAST_STOP]
	]),
	links: links('menthosHint', [['fragment'], ['ou'], ['goforit']], SEARCH),
	inject: inject('nimba2_menthos_obs', ['fragment'])
});
export const fmedalBobHintDialog = defineDialog({
	id: 'fmedal_bob_hint',
	...BAO_BOB,
	cond: c(SEARCH),
	phases: phases('bobHint', [
		['picole', ['creuse']],
		['creuse', [], FAST_STOP]
	]),
	links: links('bobHint', [['picole'], ['creuse']], SEARCH),
	inject: inject('bao_bob', ['picole'])
});
export const fmedalSofiaHintDialog = defineDialog({
	id: 'fmedal_sofia_hint',
	place: PlaceEnum.VILLA,
	name: `${NAMES}.sofia`,
	cond: c(SEARCH),
	pnj: pnj('sofia', '2', 'plage'),
	phases: phases('sofiaHint', [
		['stuff', ['dsl']],
		['dsl', [], FAST]
	]),
	links: links('sofiaHint', [['stuff'], ['dsl']], SEARCH),
	inject: inject('caush_sofia_villa', ['stuff'])
});
export const fmedalMinerHintDialog = defineDialog({
	id: 'fmedal_miner_hint',
	place: PlaceEnum.MINES_DE_CORAIL,
	name: 'npc.coralMiner.name',
	cond: c(SEARCH),
	pnj: pnj('mineur', '1', 'speak'),
	phases: phases('minerHint', [['medal', []]]),
	links: links('minerHint', [['medal']], SEARCH),
	inject: inject('coral_miner', ['medal'])
});
export const fmedalKingHintDialog = defineDialog({
	id: 'fmedal_king_hint',
	place: PlaceEnum.CHATEAU_DE_DINOVILLE,
	name: 'npc.king.names.king',
	cond: c(`${SEARCH}+scenario(king,6)`),
	pnj: pnj('roi', '1', 'content'),
	phases: phases('kingHint', [
		['roi', ['tresor'], { frame: 'blabla' }],
		['tresor', [], FAST]
	]),
	links: links('kingHint', [['roi'], ['tresor']], SEARCH),
	inject: inject('king_king', ['roi'])
});
export const fmedalGulomHintDialog = defineDialog({
	id: 'fmedal_gulom_hint',
	place: PlaceEnum.GOUFFRE,
	name: 'npc.gulom.name',
	cond: c(`${SEARCH}+fx(sylkey)`),
	pnj: pnj('survivor', '1', 'speak'),
	phases: phases('gulomHint', [['medal', []]]),
	links: links('gulomHint', [['medal']], SEARCH),
	inject: inject('gulom_dkchut', ['medal'])
});

// 8 a 10 — Fraguas: la herrera une los 7 fragmentos, cobra 10 000 de oro y tarda 3 horas.
export const FMEDAL_FRAGMENTS = [
	Item.FRAGMENT_A,
	Item.FRAGMENT_B,
	Item.FRAGMENT_C,
	Item.FRAGMENT_D,
	Item.FRAGMENT_E,
	Item.FRAGMENT_F,
	Item.FRAGMENT_G
] as const;
const ALL_FRAGMENTS = FMEDAL_FRAGMENTS.map(item => `hasobject(${itemList[item].name})`).join('+');
const FORGED = `(admin()|swait(${FMEDAL_SCENARIO_KEY},${FMEDAL_FORGE_WAIT_HOURS}))`;
const FORGE_ENTRY = ['medal', 'sou', 'nosou', 'collect', 'wait'];
const FORGE_PLACE = {
	place: PlaceEnum.FORGES_DU_GTC,
	name: 'npc.forgeSmith.name',
	pnj: pnj('forgeron', '1', 'speak')
};
const FORGE_STEPS = `(${step(STEP.FRAGMENTS)}|${step(STEP.PAYMENT)}|${step(STEP.FORGING)})`;
const forgePhases: Record<string, DialogPhaseDefinition> = {
	...phases('forge', [
		['medal', ['frag', 'nofrag']],
		[
			'frag',
			['sou', 'nosou'],
			{
				special: FMEDAL_FRAGMENTS.map(item => ({ type: 'useItem', itemId: itemList[item].itemId, count: 1 })),
				effects: [scenario(STEP.PAYMENT)]
			}
		],
		['nosou', []],
		['sou', [], { special: [{ type: 'useGold', amount: FMEDAL_FORGE_COST }], effects: [scenario(STEP.FORGING)] }]
	]),
	...phases('forgeDone', [
		[
			'collect',
			[],
			{
				textId: 'medal',
				effects: [{ type: 'collection', collection: 'fmedal' }, scenario(STEP.RITUAL)]
			}
		]
	]),
	...phases('forgeTooEarly', [['wait', []]])
};
const forgeLinks: Record<string, DialogLinkDefinition> = {
	...links('forge', [
		['medal', { cond: step(STEP.FRAGMENTS) }],
		['frag', { cond: `${step(STEP.FRAGMENTS)}+${ALL_FRAGMENTS}` }],
		['nofrag', { target: 'nosou', cond: step(STEP.FRAGMENTS) }],
		['sou', { cond: step(STEP.PAYMENT) }],
		['nosou', { cond: step(STEP.PAYMENT) }]
	]),
	...links('forgeDone', [['collect', { textId: 'medal', cond: `${step(STEP.FORGING)}+${FORGED}` }]]),
	...links('forgeTooEarly', [['wait', { cond: `${step(STEP.FORGING)}+!${FORGED}` }]])
};
export const fmedalForgeDialog = defineDialog({
	id: 'fmedal_forge',
	...FORGE_PLACE,
	// Con una pala rota la herrera ya está en las Fraguas: entonces se le habla a ella.
	cond: c(`${FORGE_STEPS}+!(fx(brkpel)|fx(brkpe2))`),
	first: 'begin',
	phases: { ...phases('forge', [['begin', FORGE_ENTRY]]), ...forgePhases },
	links: forgeLinks
});
export const fmedalForgeBrokenDialog = defineDialog({
	id: 'fmedal_forge_broken',
	...FORGE_PLACE,
	cond: c(FORGE_STEPS),
	phases: forgePhases,
	links: forgeLinks,
	inject: inject('forge_smith', FORGE_ENTRY)
});

// 11 — Casa de Bao Bob: el sacrificio que no era; hace falta un líquido rojo.
export const fmedalBobRitualDialog = defineDialog({
	id: 'fmedal_bob_ritual',
	...BAO_BOB,
	cond: c(step(STEP.RITUAL)),
	phases: phases('bobRitual', [
		['sang', ['how']],
		['how', ['yes', 'no']],
		['yes', ['accept', 'noready']],
		['no', []],
		['accept', ['noo'], { textId: 'ready' }],
		['noo', ['vin']],
		['vin', ['find']],
		['find', [], { ...FAST_STOP, effects: [scenario(STEP.WINE)] }]
	]),
	links: links(
		'bobRitual',
		[
			['sang'],
			['how'],
			['yes'],
			['no'],
			['accept', { textId: 'ready' }],
			['noready', { target: 'no' }],
			['noo'],
			['vin'],
			['find']
		],
		step(STEP.RITUAL)
	),
	inject: inject('bao_bob', ['sang'])
});

// 12 — Dinoplaza: una botella de vino por vez.
const BUY_WINE = `${step(STEP.WINE)}+!tag(${FMEDAL_WINE_TAG})`;
const wineSellerPhases: Array<[string, string[], PhaseExtra?]> = [
	['vin', ['rouge']],
	['rouge', ['out']],
	['out', [], { ...FAST, effects: [{ type: 'tag', name: FMEDAL_WINE_TAG }] }]
];
const wineSellerLinks = links('wineSeller', [['vin'], ['rouge'], ['out']], BUY_WINE);
const WINE_SELLER = {
	place: PlaceEnum.DINOPLAZA,
	name: `${NAMES}.wineSeller`,
	pnj: pnj('sommelier', '1', 'parle')
};
export const fmedalWineSellerDialog = defineDialog({
	id: 'fmedal_wine_seller',
	...WINE_SELLER,
	// En esos pasos de la Clínica y del Mahamuti el mismo vendedor ya está en la plaza.
	cond: c(`${BUY_WINE}+!scenario(clinik,3)+!scenario(alzaim,4)`),
	first: 'begin',
	phases: phases('wineSeller', [['begin', ['vin']], ...wineSellerPhases]),
	links: wineSellerLinks
});
export const fmedalWineSellerPresentDialog = defineDialog({
	id: 'fmedal_wine_seller_present',
	...WINE_SELLER,
	cond: c(BUY_WINE),
	phases: phases('wineSeller', wineSellerPhases),
	links: wineSellerLinks,
	inject: [...inject('clinic_wine_seller', ['vin']), ...inject('alzaim_wine_seller', ['vin'])]
});

// 12 — Verter el vino sobre el medallón: solo el Puesto de Guardia abre el portal.
const pourDialog = (id: string, key: string, place: PlaceEnum, background: number, effects: DialogEffect[] = []) =>
	defineDialog({
		id,
		place,
		name: `${NAMES}.useWine`,
		cond: c(`${step(STEP.WINE)}+tag(${FMEDAL_WINE_TAG})`),
		first: 'begin',
		pnj: pnj('garde_dnv', String(background), 'vide'),
		phases: phases(key, [
			['begin', ['search', 'nosearch'], FAST],
			['nosearch', [], FAST],
			['search', ['so'], FAST],
			['so', [], { ...FAST, effects: [{ type: 'removeTag', name: FMEDAL_WINE_TAG }, ...effects] }]
		]),
		links: links(key, [['search'], ['nosearch'], ['so']])
	});
export const fmedalPourRightDialog = pourDialog('fmedal_pour_right', 'pourRight', PlaceEnum.POSTE_DE_GARDE, 2, [
	scenario(STEP.PORTAL)
]);
/** Los otros 12 lugares del original, donde solo se gasta la botella, con su fondo. */
export const FMEDAL_WRONG_PLACES: ReadonlyArray<readonly [PlaceEnum, number]> = [
	[PlaceEnum.CIMETIERE, 5],
	[PlaceEnum.COLLINES_ESCARPEES, 6],
	[PlaceEnum.RUINES_ASHPOUK, 7],
	[PlaceEnum.GORGES_PROFONDES, 8],
	[PlaceEnum.CHUTES_MUTANTES, 9],
	[PlaceEnum.CHEMIN_GLAUQUE, 10],
	[PlaceEnum.CROISEE_DES_NOMADES, 11],
	[PlaceEnum.PYLONES_DE_MAGNETITES, 12],
	[PlaceEnum.CONFINS_DES_STEPPES, 13],
	[PlaceEnum.VILLA, 14],
	[PlaceEnum.CPORTE, 15],
	[PlaceEnum.CPUITS, 16]
];
const fmedalPourWrongDialogs = FMEDAL_WRONG_PLACES.map(([place, background]) =>
	pourDialog(`fmedal_pour_wrong_${background}`, 'pourWrong', place, background)
);

// 13 en adelante — Taller de Broc: vuelo al Templo Celeste con todo el grupo.
const TRAVEL = `scenario(${FMEDAL_SCENARIO_KEY},${STEP.PORTAL}+)`;
export const fmedalBrocDialog = defineDialog({
	id: 'fmedal_broc',
	place: PlaceEnum.ATELIER_BROC,
	name: 'npc.broc.name',
	cond: c(TRAVEL),
	pnj: pnj('broc', '5', 'speak'),
	phases: phases('broc', [
		['travel', ['yahoo', 'payahoo']],
		['payahoo', []],
		['yahoo', [], { ...FAST, effects: [{ type: 'moveRandom', places: [PlaceEnum.TEMPLE], all: true }] }]
	]),
	links: links('broc', [['travel'], ['yahoo'], ['payahoo']], TRAVEL),
	inject: inject('broc', ['travel'])
});

// 13 — Templo Celeste: Broc se despide.
export const fmedalTempleArrivalDialog = defineDialog({
	id: 'fmedal_temple_arrival',
	place: PlaceEnum.TEMPLE,
	name: 'npc.broc.name',
	cond: c(step(STEP.PORTAL)),
	first: 'begin',
	pnj: pnj('broc', '4', 'speak'),
	phases: phases('templeArrival', [
		['begin', ['tchao']],
		['tchao', [], { ...FAST_STOP, effects: [scenario(STEP.TEMPLE)] }]
	]),
	links: links('templeArrival', [['tchao']])
});

const RHUBARBE = (frame: string) => pnj('rhubarbe', '1', frame);
const SAGE = `${NAMES}.rhubarbe`;

// 14 — Rhubarbapapa despierta: hay que vencerlo (en grupo) con un Dino de nivel 51 o más.
export const fmedalAwakenDialog = defineDialog({
	id: 'fmedal_awaken',
	place: PlaceEnum.TEMPLE,
	name: `${NAMES}.unknown`,
	cond: c(step(STEP.TEMPLE)),
	first: 'begin',
	pnj: RHUBARBE('vide'),
	phases: phases('rhubarbeAwaken', [
		['begin', ['ohe'], FAST],
		['ohe', ['lvl', 'nolvl']],
		['nolvl', []],
		['lvl', ['yo']],
		['yo', ['limite'], { name: SAGE, frame: 'blabla' }],
		['limite', ['fight', 'nofight'], { name: SAGE, frame: 'blabla' }],
		['nofight', [], { name: SAGE, frame: 'blabla' }],
		['fight', [], { text: '', special: [{ type: 'fightGroup', monsters: ['rhubar'], friends: [] }] }],
		['fight_win', [], { textId: 'fight', name: SAGE, frame: 'blabla', effects: [scenario(STEP.INITIATION)] }]
	]),
	links: links('rhubarbeAwaken', [
		['ohe'],
		['nolvl', { cond: '!level(51)' }],
		['lvl', { cond: 'level(51)' }],
		['yo', { cond: 'level(51)' }],
		['limite', { cond: 'level(51)' }],
		['fight', { cond: 'level(51)' }],
		['nofight']
	])
});

// 15 — La iniciación: sus seis misiones, una vez por Dino.
export const fmedalMissionsDialog = defineDialog({
	id: 'fmedal_missions',
	place: PlaceEnum.TEMPLE,
	name: SAGE,
	cond: c(`${step(STEP.INITIATION)}+!mission(rhuba)`),
	first: 'begin',
	pnj: RHUBARBE('stop'),
	phases: phases('rhubarbeMissions', [
		['begin', ['yo'], FAST],
		['yo', ['mission'], { frame: 'blabla' }],
		['mission', [], { text: '', special: [{ type: 'missions', group: 'rhubar' }] }]
	]),
	links: links('rhubarbeMissions', [['yo'], ['mission']])
});

// Iniciación terminada — en el nivel 60 rompe el segundo límite del Dino (`lvlup2`: hasta el nivel 70).
export const fmedalLimitDialog = defineDialog({
	id: 'fmedal_limit',
	place: PlaceEnum.TEMPLE,
	name: SAGE,
	cond: c('mission(rhuba)+!fx(lvlup2)'),
	first: 'begin',
	pnj: RHUBARBE('blabla'),
	phases: phases('rhubarbeLimit', [
		['begin', ['oui', 'non', 'notyet']],
		['non', []],
		['oui', ['up']],
		['up', [], { frame: 'stop', effects: [{ type: 'effect', effect: 'lvlup2' }] }],
		['notyet', []]
	]),
	links: links('rhubarbeLimit', [
		['oui', { cond: 'level(60)' }],
		['non'],
		['notyet', { cond: '!level(60)' }],
		['up', { cond: 'level(60)' }]
	])
});
export const fmedalDoneDialog = defineDialog({
	id: 'fmedal_done',
	place: PlaceEnum.TEMPLE,
	name: SAGE,
	cond: c('fx(lvlup2)'),
	first: 'begin',
	pnj: RHUBARBE('stop'),
	phases: phases('rhubarbeDone', [
		['begin', ['yo'], FAST],
		['yo', [], { frame: 'blabla' }]
	]),
	links: links('rhubarbeDone', [['yo']])
});

// Epílogo: Mandrágora y Bao Bob felicitan al Dino que rompió su límite.
export const fmedalMandragoreAfterDialog = defineDialog({
	id: 'fmedal_mandragore_after',
	...MANDRAGORE,
	cond: c('fx(lvlup2)'),
	phases: phases('mandraAfter', [['lvlup', [], { frame: 'bla' }]]),
	links: links('mandraAfter', [['lvlup']], 'fx(lvlup2)'),
	inject: inject('nimba2_mandra_villa', ['lvlup'])
});
export const fmedalBobAfterDialog = defineDialog({
	id: 'fmedal_bob_after',
	...BAO_BOB,
	cond: c('fx(lvlup2)'),
	phases: phases('bobAfter', [
		['lvlup', ['run']],
		['run', [], FAST_STOP]
	]),
	links: links('bobAfter', [['lvlup'], ['run']], 'fx(lvlup2)'),
	inject: inject('bao_bob', ['lvlup'])
});

export const fmedalDialogs: DialogDefinition[] = [
	fmedalPistacheDialog,
	fmedalProfessorBookDialog,
	fmedalMenthosPalaceDialog,
	fmedalMenthosBookDialog,
	fmedalMenthosTranslatedDialog,
	fmedalMenthosTooEarlyDialog,
	fmedalProfessorPageDialog,
	fmedalMandragoreDeniesDialog,
	fmedalBobPageDialog,
	fmedalMandragoreCocktailDialog,
	fmedalNurseDialog,
	fmedalMandragoreKeyDialog,
	fmedalMandragoreReminderDialog,
	fmedalMenthosHintDialog,
	fmedalBobHintDialog,
	fmedalSofiaHintDialog,
	fmedalMinerHintDialog,
	fmedalKingHintDialog,
	fmedalGulomHintDialog,
	fmedalForgeDialog,
	fmedalForgeBrokenDialog,
	fmedalBobRitualDialog,
	fmedalWineSellerDialog,
	fmedalWineSellerPresentDialog,
	fmedalPourRightDialog,
	...fmedalPourWrongDialogs,
	fmedalBrocDialog,
	fmedalTempleArrivalDialog,
	fmedalAwakenDialog,
	fmedalMissionsDialog,
	fmedalLimitDialog,
	fmedalDoneDialog,
	fmedalMandragoreAfterDialog,
	fmedalBobAfterDialog
];
