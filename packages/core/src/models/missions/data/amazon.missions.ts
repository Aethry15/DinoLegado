import { MapZone } from '../../enums/MapZone.js';
import { PlaceEnum } from '../../enums/PlaceEnum.js';
import type { MissionDefinition } from '../mission.js';
import type {
	MissionActionGoal,
	MissionAtGoal,
	MissionFightActionGoal,
	MissionKillGoal,
	MissionTalkDialogGoal,
	MissionTalkModalGoal,
	MissionUseIngredientGoal,
	MissionUseMoneyGoal,
	MissionValidateGoal,
	MissionWaitGoal
} from '../missionGoal.js';
import type { MissionMonsterKey } from '../missionKey.js';

/**
 * Las amazonas Casandra y Crisantema, guardianas del palais de Caushemesh: seis misiones (grupo `amazon`),
 * que se abren en el paso 25 de la búsqueda de Caushemesh. La última (`gifta`) es la que pide Sofía
 * para seguir con la búsqueda (paso 25 → 26).
 * Motion Twin, xml/{es,en,fr,de}/missions/amazones.xml (WebGamesArchives 8b8e2f20), claves MT sin cambios.
 *
 * Adaptaciones al motor actual:
 * - Los lugares de Caushemesh están en el mapa `ALL`: las bajas «en la zona 9» se cuentan con `MapZone.ALL`.
 *   Los monstruos solo aparecen en sus lugares de Caushemesh, así que en la práctica es lo mismo.
 * - El Winks Oscuro (`darki3`) es un jefe que no aparece en los encuentros: la baja que pedía «Segundo
 *   gesto» es un combate contra él en el Tecnodomo.
 * - Cada misión termina volviendo a ver a Casandra en la entrada de la Pirámide.
 */
export const AMAZON_MISSION_GROUP = 'amazon';

const k = (mission: string, path: string) => `missions.amazon.${mission}.${path}`;

const at = (place: PlaceEnum, hidden = false): MissionAtGoal => ({ type: 'AT', place, hidden });

const action = (mission: string, id: string, place: PlaceEnum): MissionActionGoal => ({
	type: 'ACTION',
	actionKey: `amazon_${mission}_${id}`,
	place,
	nameKey: k(mission, `${id}.name`),
	descriptionKey: k(mission, `${id}.text`)
});

/** MT `<action wait="N">`: tras la acción, el Dino espera N horas antes del siguiente objetivo. */
const wait = (hours: number): MissionWaitGoal => ({ type: 'WAIT', duration: hours * 3600 });

/** Mercaderes sin retrato propio: ventana de texto. */
const talkModal = (mission: string, id: string, place: PlaceEnum, name: string): MissionTalkModalGoal => ({
	type: 'TALK',
	npcKey: `amazon_${mission}_${id}`,
	place,
	nameKey: `missions.amazon.npc.${name}`,
	textKey: k(mission, `${id}.text`)
});

/** El vinatero de la Dinoplaza tiene su animación original (`sommelier`). */
const talk = (mission: string, id: string, place: PlaceEnum, name: string, gfx: string): MissionTalkDialogGoal => ({
	type: 'TALK',
	display: 'dialog',
	dialogId: '__mission__',
	npcKey: `amazon_${mission}_${id}`,
	npcNameKey: `missions.amazon.npc.${name}`,
	gfx,
	background: '1',
	place,
	nameKey: `missions.amazon.npc.${name}`,
	textKey: k(mission, `${id}.text`)
});

const kill = (mission: string, id: string, monsterKeys: MissionMonsterKey[], count: number): MissionKillGoal => ({
	type: 'KILL',
	kill: { monsterKeys, count, force: true, zone: MapZone.ALL, displayNameKey: k(mission, id) }
});

const fight = (
	mission: string,
	id: string,
	place: PlaceEnum,
	monsterKeys: MissionMonsterKey[],
	texts: { begin?: MissionMonsterKey; win?: boolean; lose?: boolean } = {}
): MissionFightActionGoal => ({
	type: 'FIGHT_ACTION',
	fightAction: {
		actionKey: `amazon_${mission}_${id}`,
		nameKey: k(mission, `${id}.name`),
		place,
		monsterKeys,
		allyKeys: [],
		...(texts.begin ? { beginText: k(mission, `${id}.begin`), beginMonsterKey: texts.begin } : {}),
		...(texts.win ? { winText: k(mission, `${id}.win`) } : {}),
		...(texts.lose ? { lostText: k(mission, `${id}.lose`) } : {})
	}
});

const pay = (mission: string, id: string, place: PlaceEnum, quantity: number): MissionUseMoneyGoal => ({
	type: 'USE_MONEY',
	place,
	moneyType: 'GOLD',
	quantity,
	nameKey: k(mission, `${id}.name`)
});

const give = (mission: string, id: string, ingredientKey: string, quantity: number): MissionUseIngredientGoal => ({
	type: 'USE_INGREDIENT',
	place: PlaceEnum.CPYRA1,
	ingredientKey,
	quantity,
	nameKey: k(mission, `${id}.name`)
});

const validate = (): MissionValidateGoal => ({
	type: 'VALIDATE',
	npcKey: 'cassandre',
	place: PlaceEnum.CPYRA1,
	nameKey: 'npc.caush.names.cassandre'
});

const mission = (
	key: string,
	condition: string | null,
	goals: MissionDefinition['goals'],
	rewards: MissionDefinition['rewards']
): MissionDefinition => ({
	key,
	group: AMAZON_MISSION_GROUP,
	nameKey: k(key, 'name'),
	beginKey: k(key, 'begin'),
	endKey: k(key, 'end'),
	...(condition ? { condition } : {}),
	goals: [...goals, validate()],
	rewards,
	labels: {}
});

export const amazonMissions: MissionDefinition[] = [
	// Primer gesto: limpiar el Pozo de éter y volver a poner en marcha la bomba.
	mission(
		'gift1',
		null,
		[
			at(PlaceEnum.CPUITS),
			kill('gift1', 'kill1', ['groule', 'roking'], 3),
			action('gift1', 'pump', PlaceEnum.CPUITS),
			wait(1),
			kill('gift1', 'kill2', ['groule', 'roking'], 9)
		],
		[
			{ type: 'XP', value: 50 },
			{ type: 'GOLD', value: 3000 }
		]
	),
	// Segundo gesto: frenar a los Dinos oscuros que salen del Tecnodomo.
	mission(
		'gift2',
		'mission(gift1)',
		[
			at(PlaceEnum.CTECNO),
			kill('gift2', 'kill1', ['darki4', 'darki5'], 2),
			kill('gift2', 'kill2', ['darkia', 'darkib'], 3),
			fight('gift2', 'winks', PlaceEnum.CTECNO, ['darki3'])
		],
		[
			{ type: 'XP', value: 30 },
			{ type: 'GOLD', value: 5000 }
		]
	),
	// Tercer gesto: las compras del palacio (Acrópolis, Fosselave y el vinatero de la Dinoplaza).
	mission(
		'gift3',
		'mission(gift2)',
		[
			at(PlaceEnum.CACROP),
			talkModal('gift3', 'acrop', PlaceEnum.CACROP, 'acropMerchant'),
			pay('gift3', 'pay1', PlaceEnum.CACROP, 2000),
			action('gift3', 'sort', PlaceEnum.CACROP),
			wait(1),
			at(PlaceEnum.FOSSELAVE),
			talkModal('gift3', 'fosse', PlaceEnum.FOSSELAVE, 'fosseMerchant'),
			pay('gift3', 'pay2', PlaceEnum.FOSSELAVE, 4000),
			at(PlaceEnum.DINOPLAZA),
			talk('gift3', 'wine', PlaceEnum.DINOPLAZA, 'wineMerchant', 'sommelier'),
			pay('gift3', 'pay3', PlaceEnum.DINOPLAZA, 5000)
		],
		[
			{ type: 'XP', value: 60 },
			{ type: 'GOLD', value: 18000 }
		]
	),
	// Cuarto gesto: recargar la pila de la piscina en los Pilones.
	mission(
		'gift4',
		'mission(gift3)',
		[
			at(PlaceEnum.CPYRA2),
			action('gift4', 'take', PlaceEnum.CPYRA2),
			at(PlaceEnum.PYLONES_DE_MAGNETITES, true),
			action('gift4', 'charge1', PlaceEnum.PYLONES_DE_MAGNETITES),
			wait(2),
			fight('gift4', 'protect', PlaceEnum.PYLONES_DE_MAGNETITES, ['baraba', 'baratr'], {
				begin: 'baraba',
				win: true,
				lose: true
			}),
			action('gift4', 'charge2', PlaceEnum.PYLONES_DE_MAGNETITES),
			wait(3),
			at(PlaceEnum.CPYRA2),
			action('gift4', 'put', PlaceEnum.CPYRA2)
		],
		[
			{ type: 'XP', value: 50 },
			{ type: 'GOLD', value: 3000 }
		]
	),
	// Quinto gesto: hacer la guardia en la entrada de la Pirámide mientras ellas se bañan.
	mission(
		'gift5',
		'mission(gift4)',
		[
			at(PlaceEnum.CPYRA1),
			action('gift5', 'guard1', PlaceEnum.CPYRA1),
			wait(9),
			fight('gift5', 'guardFight', PlaceEnum.CPYRA1, ['darki5', 'darkia']),
			action('gift5', 'guard2', PlaceEnum.CPYRA1),
			wait(1)
		],
		[
			{ type: 'XP', value: 20 },
			{ type: 'GOLD', value: 1000 }
		]
	),
	// Sexto gesto: los ingredientes del perfume de Caushemesh.
	mission(
		'gifta',
		'mission(gift5)',
		[
			at(PlaceEnum.CPYRA1),
			give('gifta', 'orchid', 'orchidee_fantasque', 1),
			give('gifta', 'air', 'energie_air', 1),
			give('gifta', 'rock', 'roche_radio_active', 2),
			give('gifta', 'spore', 'spore_etheral', 5)
		],
		[
			{ type: 'XP', value: 40 },
			{ type: 'GOLD', value: 6000 }
		]
	)
];
