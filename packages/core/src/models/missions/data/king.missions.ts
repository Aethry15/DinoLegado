import { PlaceEnum } from '../../enums/PlaceEnum.js';
import type { MissionDefinition } from '../mission.js';
import type {
	MissionActionGoal,
	MissionAtGoal,
	MissionFightActionGoal,
	MissionKillGoal,
	MissionTalkDialogGoal,
	MissionUseIngredientGoal
} from '../missionGoal.js';
import type { MissionMonsterKey } from '../missionKey.js';

/**
 * Misiones del Rey de Dinovilla: las da la Capitana de la Guardia en el castillo (grupo `roi`).
 * Motion Twin: DinoRPG/xml/<idioma>/missions/roi.xml (WebGamesArchives 8b8e2f20), claves MT sin cambios.
 * Textos: missions.roi.* generados desde esos XML por qa/mt-original/generar-textos-rey.mjs.
 *
 * Parte 1: las tres primeras (roia, roib y roic), que no pisan el Mundo Sombra. Las tres
 * siguientes (roid, roie y roif) transcurren allí y llegarán cuando Gulom esté activo.
 */
export const KING_MISSION_GROUP = 'roi';

const k = (mission: string, path: string) => `missions.roi.${mission}.${path}`;

const at = (place: PlaceEnum): MissionAtGoal => ({ type: 'AT', place, hidden: false });

const kill = (mission: string, place: PlaceEnum, monsterKeys: MissionMonsterKey[], count: number): MissionKillGoal => ({
	type: 'KILL',
	kill: { monsterKeys, count, force: true, place, displayNameKey: k(mission, 'kill') }
});

const action = (mission: string, id: string, place: PlaceEnum): MissionActionGoal => ({
	type: 'ACTION',
	actionKey: `roi_${mission}_${id}`,
	place,
	nameKey: k(mission, `${id}.name`),
	descriptionKey: k(mission, `${id}.text`)
});

/** `<talk>` del original: retrato, fondo y pose (`frame`) del personaje. */
const talk = (
	mission: string,
	id: string,
	place: PlaceEnum,
	npcNameKey: string,
	gfx: string,
	background = '1',
	frame?: string
): MissionTalkDialogGoal => ({
	type: 'TALK',
	display: 'dialog',
	dialogId: '__mission__',
	npcKey: `roi_${mission}_${id}`,
	npcNameKey,
	gfx,
	background,
	...(frame ? { frame } : {}),
	place,
	nameKey: npcNameKey,
	textKey: k(mission, `${id}.text`)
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

const fight = (
	mission: string,
	id: string,
	place: PlaceEnum,
	monsterKeys: MissionMonsterKey[]
): MissionFightActionGoal => ({
	type: 'FIGHT_ACTION',
	fightAction: {
		actionKey: `roi_${mission}_${id}`,
		nameKey: k(mission, `${id}.name`),
		place,
		monsterKeys,
		allyKeys: [],
		beginText: k(mission, `${id}.begin`),
		beginMonsterKey: monsterKeys[0],
		winText: k(mission, `${id}.win`)
	}
});

const mission = (
	key: string,
	condition: string | null,
	goals: MissionDefinition['goals'],
	rewards: MissionDefinition['rewards']
): MissionDefinition => ({
	key,
	group: KING_MISSION_GROUP,
	nameKey: k(key, 'name'),
	beginKey: k(key, 'begin'),
	endKey: k(key, 'end'),
	...(condition ? { condition } : {}),
	goals,
	rewards,
	labels: {}
});

const NAMES = 'npc.king.names';
const BROC = (id: string) => talk('roib', id, PlaceEnum.ATELIER_BROC, 'npc.broc.name', 'broc', '5');
/** El liquen y la Capitana: `garde_dnv` con la pose de la poción (`pouf`) o hablando (`talk`). */
const lichen = (id: string, place: PlaceEnum, background: string) =>
	talk('roic', id, place, `${NAMES}.lichen`, 'garde_dnv', background, 'pouf');

export const kingMissions: MissionDefinition[] = [
	// Los baúles están locos: mímicos escapados del salón de los tesoros.
	mission(
		'roia',
		null,
		[
			at(PlaceEnum.DINOVILLE),
			kill('roia', PlaceEnum.DINOVILLE, ['mimic'], 2),
			at(PlaceEnum.PAPY_JOE),
			kill('roia', PlaceEnum.PAPY_JOE, ['mimic'], 4),
			at(PlaceEnum.PORT_DE_PRECHE),
			kill('roia', PlaceEnum.PORT_DE_PRECHE, ['mimic'], 6)
		],
		[{ type: 'XP', value: 50 }]
	),
	// Fuga de maná: Broc repara los barriles del castillo.
	mission(
		'roib',
		'mission(roia)',
		[
			at(PlaceEnum.ATELIER_BROC),
			BROC('broc1'),
			give('roib', 'fish', PlaceEnum.ATELIER_BROC, 'merou_lujidane', 4),
			BROC('broc2'),
			give('roib', 'lightning', PlaceEnum.ATELIER_BROC, 'energie_foudre', 2),
			BROC('broc3'),
			at(PlaceEnum.CHATEAU_DE_DINOVILLE)
		],
		[{ type: 'XP', value: 80 }]
	),
	// Liquen mana-activo: otra vez las pociones del Chamán y del Venerable.
	mission(
		'roic',
		'mission(roib)',
		[
			at(PlaceEnum.FOSSELAVE),
			talk('roic', 'shaman', PlaceEnum.FOSSELAVE, 'npc.shamanMou.name', 'shaman'),
			action('roic', 'blue', PlaceEnum.FOSSELAVE),
			at(PlaceEnum.REPAIRE_DU_VENERABLE),
			fight('roic', 'venerable', PlaceEnum.REPAIRE_DU_VENERABLE, ['vener4']),
			action('roic', 'red', PlaceEnum.REPAIRE_DU_VENERABLE),
			at(PlaceEnum.POSTE_DE_GARDE),
			lichen('lichen1', PlaceEnum.POSTE_DE_GARDE, '2'),
			talk('roic', 'captain', PlaceEnum.POSTE_DE_GARDE, `${NAMES}.captainShort`, 'garde_dnv', '2', 'talk'),
			at(PlaceEnum.DINOVILLE),
			lichen('lichen2', PlaceEnum.DINOVILLE, '3'),
			at(PlaceEnum.FORCEBRUT),
			lichen('lichen3', PlaceEnum.FORCEBRUT, '4')
		],
		[{ type: 'XP', value: 100 }]
	)
];
