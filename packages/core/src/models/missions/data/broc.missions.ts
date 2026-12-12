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
	MissionUseMoneyGoal
} from '../missionGoal.js';
import type { MissionMonsterKey } from '../missionKey.js';

/**
 * Taller de Broc — seis misiones.
 * Motion Twin, xml/{es,en,fr,de}/missions/broc.xml (WebGamesArchives 8b8e2f2), claves MT inchangées.
 *
 * Adaptaciones al motor actual:
 * - Las excavaciones (<dig>) son acciones: el motor no admite el objetivo DIG.
 * - Sin BRANCH: «Invento caliente» cobra siempre 1500 de oro (el original rebajaba
 *   el precio para el 2.º y 3.er Dino de la cuenta) y «Análisis reveladores» recorre
 *   siempre el camino completo de la lente.
 * - Las 10 Rascafandras eran monstruos normales en el original; aquí la Rascafandra es un
 *   jefe que no aparece en los encuentros, así que se combate contra ellas en las Cataratas.
 */
export const BROC_MISSION_GROUP = 'broc';

/** Animación original de Broc: `public/swf/broc.swf`. */
const BROC_GFX = 'broc';

const k = (mission: string, path: string) => `missions.broc.${mission}.${path}`;

const at = (place: PlaceEnum, hidden = false): MissionAtGoal => ({ type: 'AT', place, hidden });

const action = (mission: string, id: string, place: PlaceEnum | null, waitHours?: number): MissionActionGoal => ({
	type: 'ACTION',
	actionKey: `broc_${mission}_${id}`,
	place,
	nameKey: k(mission, `${id}.name`),
	descriptionKey: k(mission, `${id}.text`),
	...(waitHours ? { waitSeconds: waitHours * 3600 } : {})
});

const talk = (
	mission: string,
	id: string,
	place: PlaceEnum,
	npcNameKey: string,
	gfx: string,
	background = '1'
): MissionTalkDialogGoal => ({
	type: 'TALK',
	display: 'dialog',
	dialogId: '__mission__',
	npcKey: `broc_${mission}_${id}`,
	npcNameKey,
	gfx,
	background,
	place,
	nameKey: npcNameKey,
	textKey: k(mission, `${id}.text`)
});

/** Personaje sin retrato propio: ventana de texto. `name` es la clave del nombre. */
const talkModal = (
	mission: string,
	id: string,
	place: PlaceEnum,
	name: string,
	npcKey?: string
): MissionTalkModalGoal => ({
	type: 'TALK',
	npcKey: npcKey ?? `broc_${mission}_${id}`,
	place,
	nameKey: `missions.broc.npc.${name}`,
	textKey: k(mission, `${id}.text`)
});

const brocTalk = (mission: string, id: string) => talk(mission, id, PlaceEnum.ATELIER_BROC, 'npc.broc.name', BROC_GFX);

const fight = (
	mission: string,
	id: string,
	place: PlaceEnum,
	monsterKeys: MissionMonsterKey[],
	texts: { begin?: boolean; win?: boolean; beginMonsterKey?: MissionMonsterKey } = {}
): MissionFightActionGoal => ({
	type: 'FIGHT_ACTION',
	fightAction: {
		actionKey: `broc_${mission}_${id}`,
		nameKey: k(mission, `${id}.name`),
		place,
		monsterKeys,
		allyKeys: [],
		...(texts.begin ? { beginText: k(mission, `${id}.begin`) } : {}),
		...(texts.beginMonsterKey ? { beginMonsterKey: texts.beginMonsterKey } : {}),
		...(texts.win ? { winText: k(mission, `${id}.win`) } : {})
	}
});

const kill = (
	mission: string,
	id: string,
	monsterKeys: MissionMonsterKey[],
	count: number,
	zone: MapZone
): MissionKillGoal => ({
	type: 'KILL',
	kill: { monsterKeys, count, force: true, zone, displayNameKey: k(mission, id) }
});

const pay = (mission: string, id: string, place: PlaceEnum, quantity: number): MissionUseMoneyGoal => ({
	type: 'USE_MONEY',
	place,
	moneyType: 'GOLD',
	quantity,
	nameKey: k(mission, `${id}.name`)
});

const mission = (
	key: string,
	condition: string | null,
	goals: MissionDefinition['goals'],
	rewards: MissionDefinition['rewards']
): MissionDefinition => ({
	key,
	group: BROC_MISSION_GROUP,
	nameKey: k(key, 'name'),
	beginKey: k(key, 'begin'),
	endKey: k(key, 'end'),
	...(condition ? { condition } : {}),
	goals,
	rewards,
	labels: {}
});

export const brocMissions: MissionDefinition[] = [
	mission(
		'bcasse',
		null,
		[
			at(PlaceEnum.BAO_BOB),
			talk('bcasse', 'baobob', PlaceEnum.BAO_BOB, 'npc.baoBob.name', 'bob'),
			action('bcasse', 'helm', PlaceEnum.BAO_BOB),
			at(PlaceEnum.DOME_SOULAFLOTTE),
			fight('bcasse', 'belt', PlaceEnum.DOME_SOULAFLOTTE, ['borg', 'anguil', 'kazka'], { begin: true, win: true }),
			action('bcasse', 'beltTake', PlaceEnum.DOME_SOULAFLOTTE),
			at(PlaceEnum.MARAIS_COLLANT),
			talkModal('bcasse', 'collector', PlaceEnum.MARAIS_COLLANT, 'collector'),
			action('bcasse', 'dig1', PlaceEnum.MARAIS_COLLANT),
			action('bcasse', 'dig2', PlaceEnum.MARAIS_COLLANT),
			talkModal('bcasse', 'collector2', PlaceEnum.MARAIS_COLLANT, 'collector'),
			action('bcasse', 'dig3', PlaceEnum.MARAIS_COLLANT),
			at(PlaceEnum.CHUTES_MUTANTES),
			talkModal('bcasse', 'fisher', PlaceEnum.CHUTES_MUTANTES, 'extremeFisher'),
			at(PlaceEnum.ATELIER_BROC, true),
			brocTalk('bcasse', 'broc')
		],
		[
			{ type: 'GOLD', value: 3000 },
			{ type: 'XP', value: 40 }
		]
	),
	mission(
		'bchaud',
		'mission(bcasse)',
		[
			at(PlaceEnum.UNIVERSITE),
			action('bchaud', 'search', PlaceEnum.UNIVERSITE, 1),
			action('bchaud', 'found', PlaceEnum.UNIVERSITE),
			at(PlaceEnum.DINOVILLE),
			talkModal('bchaud', 'seyche', PlaceEnum.DINOVILLE, 'seyche', 'madame_seyche'),
			action('bchaud', 'turntable', PlaceEnum.DINOVILLE),
			at(PlaceEnum.PLACE_DU_MARCHE),
			action('bchaud', 'battery', PlaceEnum.PLACE_DU_MARCHE),
			talkModal('bchaud', 'antique', PlaceEnum.PLACE_DU_MARCHE, 'antiqueDealer'),
			pay('bchaud', 'deal', PlaceEnum.PLACE_DU_MARCHE, 1500),
			action('bchaud', 'deal', PlaceEnum.PLACE_DU_MARCHE),
			at(PlaceEnum.PENTES_DE_BASALTE),
			action('bchaud', 'bolts', PlaceEnum.PENTES_DE_BASALTE)
		],
		[
			// MT también fijaba la variable «brocan»; el servidor no admite USER_VAR,
			// así que quien la necesite debe usar la condición `mission(bchaud)`.
			{ type: 'GOLD', value: 2500 }
		]
	),
	mission(
		'trapkg',
		'mission(bchaud)+fx(palmes)',
		[
			action('trapkg', 'plan', PlaceEnum.ATELIER_BROC),
			at(PlaceEnum.PORT_DE_PRECHE, true),
			talk('trapkg', 'joveboze', PlaceEnum.PORT_DE_PRECHE, 'npc.joveboze.name', 'joveboze'),
			kill('trapkg', 'killFish', ['pira', 'kazka'], 60, MapZone.ILES),
			kill('trapkg', 'killAnguil', ['anguil'], 10, MapZone.ILES),
			at(PlaceEnum.CHUTES_MUTANTES),
			fight('trapkg', 'rasca', PlaceEnum.CHUTES_MUTANTES, ['rasca', 'rasca', 'rasca']),
			at(PlaceEnum.PORT_DE_PRECHE),
			talk('trapkg', 'joveboze2', PlaceEnum.PORT_DE_PRECHE, 'npc.joveboze.name', 'joveboze'),
			action('trapkg', 'thread', PlaceEnum.PORT_DE_PRECHE),
			at(PlaceEnum.ATELIER_BROC),
			brocTalk('trapkg', 'broc1'),
			kill('trapkg', 'killCobra', ['cobra'], 10, MapZone.GTOUTCHAUD),
			action('trapkg', 'venom', null),
			at(PlaceEnum.ATELIER_BROC),
			brocTalk('trapkg', 'broc2'),
			at(PlaceEnum.JUNGLE_SAUVAGE),
			talk('trapkg', 'dian1', PlaceEnum.JUNGLE_SAUVAGE, 'npc.dian.name', 'dian'),
			action('trapkg', 'wait', PlaceEnum.JUNGLE_SAUVAGE, 2),
			action('trapkg', 'paralyze', PlaceEnum.JUNGLE_SAUVAGE),
			talk('trapkg', 'dian2', PlaceEnum.JUNGLE_SAUVAGE, 'npc.dian.name', 'dian'),
			action('trapkg', 'carry', PlaceEnum.JUNGLE_SAUVAGE),
			at(PlaceEnum.CAMP_KORGON),
			talk('trapkg', 'dian3', PlaceEnum.CAMP_KORGON, 'npc.dian.name', 'dian'),
			at(PlaceEnum.ATELIER_BROC),
			brocTalk('trapkg', 'broc3')
		],
		[{ type: 'GOLD', value: 3000 }]
	),
	mission(
		'leakjb',
		'mission(trapkg)',
		[
			at(PlaceEnum.PORT_DE_PRECHE),
			talkModal('leakjb', 'fisher1', PlaceEnum.PORT_DE_PRECHE, 'fisher', 'pecheur'),
			at(PlaceEnum.ITOTEM),
			action('leakjb', 'inspect', PlaceEnum.ITOTEM),
			talkModal('leakjb', 'fisher2', PlaceEnum.ITOTEM, 'fisher', 'pecheur'),
			at(PlaceEnum.ATELIER_BROC),
			brocTalk('leakjb', 'broc1'),
			at(PlaceEnum.FORGES_DU_GTC, true),
			talkModal('leakjb', 'manager', PlaceEnum.FORGES_DU_GTC, 'manager'),
			at(PlaceEnum.ATELIER_BROC),
			brocTalk('leakjb', 'broc2'),
			at(PlaceEnum.PLACE_DU_MARCHE),
			talkModal('leakjb', 'breeder', PlaceEnum.PLACE_DU_MARCHE, 'breeder'),
			action('leakjb', 'silence', PlaceEnum.PLACE_DU_MARCHE),
			talkModal('leakjb', 'breeder2', PlaceEnum.PLACE_DU_MARCHE, 'breederGagged'),
			pay('leakjb', 'eggs', PlaceEnum.PLACE_DU_MARCHE, 1000),
			at(PlaceEnum.ITOTEM),
			action('leakjb', 'repair', PlaceEnum.ITOTEM)
		],
		[
			{ type: 'XP', value: 50 },
			{ type: 'GOLD', value: 2000 }
		]
	),
	mission(
		'airpur',
		'mission(leakjb)',
		[
			at(PlaceEnum.CAMP_KORGON),
			talk('airpur', 'dian1', PlaceEnum.CAMP_KORGON, 'npc.dian.name', 'dian'),
			fight('airpur', 'defend', PlaceEnum.CAMP_KORGON, ['ksudbs', 'ksudbs', 'korven']),
			talk('airpur', 'dian2', PlaceEnum.CAMP_KORGON, 'npc.dian.name', 'dian'),
			kill('airpur', 'killKorgon', ['korgon'], 20, MapZone.JUNGLE),
			at(PlaceEnum.UNIVERSITE),
			talk('airpur', 'eugene1', PlaceEnum.UNIVERSITE, 'npc.eugene.name', 'professor'),
			action('airpur', 'wait1', PlaceEnum.UNIVERSITE, 1),
			talk('airpur', 'eugene2', PlaceEnum.UNIVERSITE, 'npc.eugene.name', 'professor'),
			at(PlaceEnum.ATELIER_BROC, true),
			brocTalk('airpur', 'broc1'),
			action('airpur', 'wait2', PlaceEnum.ATELIER_BROC, 1),
			brocTalk('airpur', 'broc2'),
			action('airpur', 'lens', PlaceEnum.ATELIER_BROC),
			at(PlaceEnum.UNIVERSITE),
			action('airpur', 'give', PlaceEnum.UNIVERSITE, 1),
			talk('airpur', 'eugene3', PlaceEnum.UNIVERSITE, 'npc.eugene.name', 'professor'),
			at(PlaceEnum.FLEUVE_JUMIN),
			action('airpur', 'watch', PlaceEnum.FLEUVE_JUMIN),
			fight('airpur', 'cervel', PlaceEnum.FLEUVE_JUMIN, ['cervel'], {
				begin: true,
				win: true,
				beginMonsterKey: 'cervel'
			})
		],
		[
			{ type: 'GOLD', value: 5000 },
			// Variable «airpur» de MT: usar la condición `mission(airpur)` (sin USER_VAR en el servidor).
			{ type: 'XP', value: 90 }
		]
	),
	mission(
		'suppel',
		'mission(airpur)',
		[
			at(PlaceEnum.MINES_DE_CORAIL),
			talk('suppel', 'miner', PlaceEnum.MINES_DE_CORAIL, 'npc.coralMiner.name', 'mineur'),
			action('suppel', 'pick1', PlaceEnum.MINES_DE_CORAIL),
			at(PlaceEnum.FORGES_DU_GTC),
			talkModal('suppel', 'smith1', PlaceEnum.FORGES_DU_GTC, 'smith'),
			at(PlaceEnum.RUINES_ASHPOUK),
			fight('suppel', 'thieves', PlaceEnum.RUINES_ASHPOUK, ['vol1', 'vol1', 'vol1'], { win: true }),
			at(PlaceEnum.FORGES_DU_GTC),
			talkModal('suppel', 'smith2', PlaceEnum.FORGES_DU_GTC, 'smith'),
			action('suppel', 'pick2', PlaceEnum.FORGES_DU_GTC),
			at(PlaceEnum.FOSSELAVE, true),
			action('suppel', 'lava', PlaceEnum.FOSSELAVE),
			at(PlaceEnum.GORGES_PROFONDES),
			talk('suppel', 'spelele', PlaceEnum.GORGES_PROFONDES, 'npc.speleleologue.name', 'spelele'),
			action('suppel', 'show', PlaceEnum.GORGES_PROFONDES),
			action('suppel', 'nitro', PlaceEnum.GORGES_PROFONDES),
			action('suppel', 'pick3', PlaceEnum.GORGES_PROFONDES),
			action('suppel', 'standUp', PlaceEnum.GORGES_PROFONDES)
		],
		[
			{ type: 'REMOVE_EFFECT', effectKey: 'brkpel' },
			{ type: 'REMOVE_EFFECT', effectKey: 'pelle' },
			{ type: 'EFFECT', effectKey: 'pelle2' }
		]
	)
];
