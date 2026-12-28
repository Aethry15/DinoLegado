import { PlaceEnum } from '../../enums/PlaceEnum.js';
import type { MissionDefinition } from '../mission.js';
import type {
	MissionActionGoal,
	MissionAtGoal,
	MissionDigGoal,
	MissionFightActionGoal,
	MissionGoal,
	MissionTalkDialogGoal,
	MissionUseIngredientGoal,
	MissionValidateGoal
} from '../missionGoal.js';
import type { MissionMonsterKey } from '../missionKey.js';

/**
 * Misiones de Al Zeimuera en la Casa de Papy José (grupo `alzaim`), al terminar la búsqueda del Mahamuti.
 * Motion Twin: DinoRPG/xml/<idioma>/missions/alzaimeur.xml (WebGamesArchives 8b8e2f20), claves sin cambios.
 * Textos: missions.alzaim.* generados desde esos XML por qa/mt-original/generar-textos-misiones-al.mjs.
 * Como en el resto del juego, cada misión se cierra volviendo con quien la dio.
 */
export const ALZAIM_MISSION_GROUP = 'alzaim';

/** «Permiso de medianoche»: 1 hora real bailando (`<action wait="1">`). */
export const ALZAIM_PARTY_HOURS = 1;

const k = (mission: string, path: string) => `missions.alzaim.${mission}.${path}`;

/** `hidden`: el `hide="1"` del original; la ficha no dice el lugar, hay que encontrarlo. */
const at = (place: PlaceEnum, hidden = false): MissionAtGoal => ({ type: 'AT', place, hidden });

/** `<talk>` del original: retrato y fondo del personaje. */
const talk = (
	mission: string,
	id: string,
	place: PlaceEnum,
	npcNameKey: string,
	gfx: string
): MissionTalkDialogGoal => ({
	type: 'TALK',
	display: 'dialog',
	dialogId: '__mission__',
	npcKey: `alzaim_${mission}_${id}`,
	npcNameKey,
	gfx,
	background: '1',
	place,
	nameKey: npcNameKey,
	textKey: k(mission, `${id}.text`)
});

/** `place` null: se puede hacer en cualquier sitio, como una `<action>` del original sin `<goto>` antes. */
const action = (mission: string, id: string, place: PlaceEnum | null): MissionActionGoal => ({
	type: 'ACTION',
	actionKey: `alzaim_${mission}_${id}`,
	place,
	nameKey: k(mission, `${id}.name`),
	descriptionKey: k(mission, `${id}.text`)
});

/** `<actfight>` del original: solo el texto del botón. */
const fight = (
	mission: string,
	id: string,
	place: PlaceEnum,
	monsterKeys: MissionMonsterKey[]
): MissionFightActionGoal => ({
	type: 'FIGHT_ACTION',
	fightAction: {
		actionKey: `alzaim_${mission}_${id}`,
		nameKey: k(mission, `${id}.name`),
		place,
		monsterKeys,
		allyKeys: []
	}
});

const give = (
	mission: string,
	id: string,
	place: PlaceEnum,
	ingredientKey: string,
	quantity: number
): MissionUseIngredientGoal => ({
	type: 'USE_INGREDIENT',
	place,
	ingredientKey,
	quantity,
	nameKey: k(mission, `${id}.name`)
});

/** `<dig>` del original: se hace con «Excavar», gastando la pala. */
const dig = (mission: string, id: string, place: PlaceEnum): MissionDigGoal => ({
	type: 'DIG',
	place,
	messageKey: k(mission, `${id}.text`)
});

const returnToAl = (): MissionValidateGoal => ({
	type: 'VALIDATE',
	npcKey: 'al_zaimeur',
	place: PlaceEnum.PAPY_JOE,
	nameKey: 'npc.alzaim.names.al'
});

const mission = (
	key: string,
	condition: string | null,
	goals: MissionGoal[],
	rewards: MissionDefinition['rewards']
): MissionDefinition => ({
	key,
	group: ALZAIM_MISSION_GROUP,
	nameKey: k(key, 'name'),
	beginKey: k(key, 'begin'),
	endKey: k(key, 'end'),
	...(condition ? { condition } : {}),
	goals: [...goals, returnToAl()],
	rewards,
	labels: {}
});

const MERGUEZ = (id: string) => talk('mcrame', id, PlaceEnum.RUINES_ASHPOUK, 'npc.merguez.name', 'merguez');

export const alzaimMissions: MissionDefinition[] = [
	// La fiesta de Al: siete invitados.
	mission(
		'fiesta',
		null,
		[
			at(PlaceEnum.PLACE_DU_MARCHE),
			talk('fiesta', 'isabella', PlaceEnum.PLACE_DU_MARCHE, 'npc.invoc.names.isabella', 'isabella'),
			at(PlaceEnum.DINOVILLE),
			talk('fiesta', 'nurse', PlaceEnum.DINOVILLE, 'npc.clinic.name', 'infirmiere'),
			at(PlaceEnum.FOSSELAVE),
			talk('fiesta', 'shaman', PlaceEnum.FOSSELAVE, 'npc.shamanMou.name', 'shaman'),
			at(PlaceEnum.REPAIRE_DU_VENERABLE),
			talk('fiesta', 'bao', PlaceEnum.REPAIRE_DU_VENERABLE, 'npc.alzaim.names.bao', 'baobabe'),
			at(PlaceEnum.GORGES_PROFONDES),
			talk('fiesta', 'spelele', PlaceEnum.GORGES_PROFONDES, 'npc.speleleologue.name', 'spelele'),
			at(PlaceEnum.AUREE_DE_LA_FORET),
			talk('fiesta', 'hulot', PlaceEnum.AUREE_DE_LA_FORET, 'npc.nicolasHulot.name', 'hulot'),
			at(PlaceEnum.CAMP_KORGON),
			talk('fiesta', 'dian', PlaceEnum.CAMP_KORGON, 'npc.dian.name', 'dian')
		],
		[
			{ type: 'XP', value: 80 },
			{ type: 'GOLD', value: 3000 }
		]
	),
	// Salchichas o nada: los ladrones del puesto, primero 3 y luego toda la banda.
	mission(
		'mcrame',
		'mission(fiesta)',
		[
			at(PlaceEnum.RUINES_ASHPOUK),
			MERGUEZ('ask'),
			action('mcrame', 'thieves', PlaceEnum.RUINES_ASHPOUK),
			fight('mcrame', 'attack', PlaceEnum.RUINES_ASHPOUK, ['vol1', 'vol1', 'vol1']),
			action('mcrame', 'gang', PlaceEnum.RUINES_ASHPOUK),
			fight('mcrame', 'chase', PlaceEnum.RUINES_ASHPOUK, ['vol1', 'vol1', 'vol1', 'vol1', 'vol1', 'vol1', 'vol1']),
			MERGUEZ('thanks')
		],
		[
			{ type: 'XP', value: 40 },
			{ type: 'GOLD', value: 1000 }
		]
	),
	// Al cool: agua, sirope de lava y un bloque de hielo excavado con la pala.
	mission(
		'alcool',
		'mission(fiesta)',
		[
			at(PlaceEnum.FOUTAINE_DE_JOUVENCE),
			action('alcool', 'water', PlaceEnum.FOUTAINE_DE_JOUVENCE),
			at(PlaceEnum.FOSSELAVE),
			talk('alcool', 'shaman', PlaceEnum.FOSSELAVE, 'npc.shamanMou.name', 'shaman'),
			give('alcool', 'flint', PlaceEnum.FOSSELAVE, 'silex_taille', 3),
			action('alcool', 'syrup', PlaceEnum.FOSSELAVE),
			at(PlaceEnum.GORGES_PROFONDES, true),
			talk('alcool', 'spelele', PlaceEnum.GORGES_PROFONDES, 'npc.speleleologue.name', 'spelele'),
			dig('alcool', 'ice', PlaceEnum.GORGES_PROFONDES)
		],
		[
			{ type: 'XP', value: 40 },
			{ type: 'GOLD', value: 1000 }
		]
	),
	// Permiso de medianoche: sobrevivir a la fiesta.
	mission(
		'minuit',
		'mission(mcrame)+mission(alcool)',
		[action('minuit', 'party', null), { type: 'WAIT', duration: ALZAIM_PARTY_HOURS * 3600 }],
		[{ type: 'XP', value: 20 }]
	),
	// Exceso de magnetismo: los Caparrapaces de las Estepas han llegado a la ciudad.
	mission(
		'magne',
		'mission(minuit)',
		[at(PlaceEnum.DINOVILLE), fight('magne', 'kill', PlaceEnum.DINOVILLE, ['rapac2', 'rapac2'])],
		[
			{ type: 'XP', value: 100 },
			{ type: 'GOLD', value: 1000 }
		]
	)
];
