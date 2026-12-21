import { PlaceEnum } from '../../enums/PlaceEnum.js';
import type { MissionDefinition } from '../mission.js';
import type {
	MissionActionGoal,
	MissionAtGoal,
	MissionFightActionGoal,
	MissionGoal,
	MissionUseItemGoal,
	MissionValidateGoal
} from '../missionGoal.js';
import type { MissionMonsterKey } from '../missionKey.js';

/**
 * Iniciación del Sabio Rhubarbapapa en el Templo Celeste (grupo `rhubar`): al terminar `rhuba`, el Dino
 * puede romper su segundo límite (nivel 60 → 70).
 * Motion Twin: DinoRPG/xml/<idioma>/missions/rhubarbe.xml (WebGamesArchives 8b8e2f20), claves sin cambios.
 * Como en el resto del juego, cada misión se cierra hablando con quien la dio. No hay objetivos «ir al
 * templo»: se llega volando con Broc y `AT` solo se cumple caminando; la ficha ya indica el lugar.
 */
export const RHUBARBE_MISSION_GROUP = 'rhubar';

/** «Meditación»: 10 horas reales (`<action wait="10">`). El Dino puede moverse, como en las otras esperas. */
export const RHUBARBE_MEDITATION_HOURS = 10;

const k = (mission: string, path: string) => `missions.rhubar.${mission}.${path}`;

const at = (place: PlaceEnum): MissionAtGoal => ({ type: 'AT', place, hidden: false });

const action = (mission: string, id: string, place: PlaceEnum): MissionActionGoal => ({
	type: 'ACTION',
	actionKey: `rhubar_${mission}_${id}`,
	place,
	nameKey: k(mission, `${id}.name`),
	descriptionKey: k(mission, `${id}.text`)
});

const fight = (
	mission: string,
	id: string,
	place: PlaceEnum,
	monsterKey: MissionMonsterKey
): MissionFightActionGoal => ({
	type: 'FIGHT_ACTION',
	fightAction: {
		actionKey: `rhubar_${mission}_${id}`,
		nameKey: k(mission, `${id}.name`),
		place,
		monsterKeys: [monsterKey],
		allyKeys: [],
		beginText: k(mission, `${id}.begin`),
		beginMonsterKey: monsterKey,
		winText: k(mission, `${id}.win`)
	}
});

const give = (itemKey: string): MissionUseItemGoal => ({
	type: 'USE_ITEM',
	place: PlaceEnum.TEMPLE,
	itemKey,
	quantity: 1,
	nameKey: k('rhub4', `give.${itemKey}`)
});

const validate = (): MissionValidateGoal => ({
	type: 'VALIDATE',
	npcKey: 'rhubarbe',
	place: PlaceEnum.TEMPLE,
	nameKey: 'npc.fmedal.names.rhubarbe'
});

const mission = (
	key: string,
	condition: string,
	goals: MissionGoal[],
	rewards: MissionDefinition['rewards']
): MissionDefinition => ({
	key,
	group: RHUBARBE_MISSION_GROUP,
	nameKey: k(key, 'name'),
	beginKey: k(key, 'begin'),
	endKey: k(key, 'end'),
	condition,
	goals: [...goals, validate()],
	rewards,
	labels: {}
});

/** Un objeto de cada mundo, en el orden del original. */
const DINOLAND_ITEMS = [
	'potion_irma',
	'meat_pie',
	'fight_ration',
	'goblin_merguez',
	'sos_helmet',
	'monochromatic',
	'danger_detector',
	'devil_ointment',
	'land_of_ashes',
	'amnesic_rice'
];

export const rhubarbeMissions: MissionDefinition[] = [
	// ¿Un pequeño cojín?
	mission(
		'rhub1',
		'level(30)',
		[
			at(PlaceEnum.COLLINES_HANTEES),
			action('rhub1', 'latex', PlaceEnum.COLLINES_HANTEES),
			at(PlaceEnum.GORGES_PROFONDES),
			action('rhub1', 'ice', PlaceEnum.GORGES_PROFONDES),
			fight('rhub1', 'arcadu', PlaceEnum.GORGES_PROFONDES, 'arcadu')
		],
		[
			{ type: 'TREASURE_TICKET', value: 20 },
			{ type: 'INGREDIENT', ingredientKey: 'vieil_anneau_precieux', quantity: 1 },
			{ type: 'INGREDIENT', ingredientKey: 'calice_cisele', quantity: 1 }
		]
	),
	// ¿Una gotita de éter?
	mission(
		'rhub2',
		'mission(rhub1)+level(40)',
		[
			at(PlaceEnum.CEXTRA),
			action('rhub2', 'extract', PlaceEnum.CEXTRA),
			fight('rhub2', 'serpe', PlaceEnum.CEXTRA, 'serpe')
		],
		[
			{ type: 'TREASURE_TICKET', value: 30 },
			{ type: 'INGREDIENT', ingredientKey: 'collier_karat', quantity: 1 }
		]
	),
	// Trozo de magnetita.
	mission(
		'rhub3',
		'mission(rhub2)+collec(magnet)+level(50)',
		[
			at(PlaceEnum.PYLONES_DE_MAGNETITES),
			action('rhub3', 'place', PlaceEnum.PYLONES_DE_MAGNETITES),
			fight('rhub3', 'behemu', PlaceEnum.PYLONES_DE_MAGNETITES, 'behemu'),
			action('rhub3', 'fossilize', PlaceEnum.TEMPLE)
		],
		[
			{ type: 'INGREDIENT', ingredientKey: 'broche_en_parfait_etat', quantity: 1 },
			{ type: 'INGREDIENT', ingredientKey: 'superbe_couronne_royale', quantity: 1 }
		]
	),
	// ¿Qué fue de Dinoland?
	mission('rhub4', 'mission(rhub3)+level(50)', DINOLAND_ITEMS.map(give), [
		{ type: 'INGREDIENT', ingredientKey: 'graine_de_devoreuse', quantity: 1 }
	]),
	// Meditación.
	mission(
		'rhub5',
		'mission(rhub4)+level(50)',
		[action('rhub5', 'meditate', PlaceEnum.TEMPLE), { type: 'WAIT', duration: RHUBARBE_MEDITATION_HOURS * 3600 }],
		[{ type: 'XP', value: 80 }]
	),
	// Combate espiritual.
	mission(
		'rhuba',
		'mission(rhub5)+level(50)',
		[fight('rhuba', 'spirit', PlaceEnum.TEMPLE, 'rhubar')],
		[{ type: 'TREASURE_TICKET', value: 50 }]
	)
];
