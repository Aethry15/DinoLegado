import { PlaceEnum } from '../../enums/PlaceEnum.js';
import type { MissionDefinition } from '../mission.js';
import type { MissionTalkGoal, MissionUseIngredientGoal, MissionValidateGoal } from '../missionGoal.js';

/**
 * Misiones de Gulom en el Mundo Sombra, que terminan en el Trozo de Orbe Oscuro.
 *
 * Las claves `ouestu`, `truci2`, `monte` y `lumi` son las del original: el mapa ya las usa
 * para abrir la Isla de la Condena (`fake`) y la subida a la Torre Sombra.
 */
export const GULOM_GROUP = 'gulom';

const k = (mission: string, path: string) => `missions.gulom.${mission}.${path}`;

const gulomValidateGoal = (): MissionValidateGoal => ({
	type: 'VALIDATE',
	npcKey: 'gulom',
	place: PlaceEnum.GOUFFRE,
	nameKey: 'npc.gulom.name'
});

const talkToGulom = (mission: string, id: string, place: PlaceEnum): MissionTalkGoal => ({
	type: 'TALK',
	npcKey: 'gulom',
	place,
	nameKey: k(mission, `${id}.name`),
	textKey: k(mission, `${id}.text`)
});

const giveFireEnergy = (id: string, place: PlaceEnum): MissionUseIngredientGoal => ({
	type: 'USE_INGREDIENT',
	place,
	ingredientKey: 'energie_feu',
	quantity: 1,
	nameKey: k('lumi', `${id}.name`)
});

export const gulomMissions: MissionDefinition[] = [
	{
		key: 'truci',
		group: GULOM_GROUP,
		nameKey: k('truci', 'name'),
		beginKey: k('truci', 'begin'),
		endKey: k('truci', 'end'),
		goals: [
			{
				type: 'KILL',
				kill: {
					monsterKeys: ['piraos', 'pirao2'],
					count: 10,
					force: true,
					place: PlaceEnum.GOUFFRE,
					displayNameKey: k('truci', 'kill.piraos')
				}
			},
			{ type: 'AT', place: PlaceEnum.TOUR_SOMBRE, hidden: false },
			{
				type: 'KILL',
				kill: {
					monsterKeys: ['piraos', 'pirao2'],
					count: 10,
					force: true,
					place: PlaceEnum.TOUR_SOMBRE,
					displayNameKey: k('truci', 'kill.piraos')
				}
			},
			{ type: 'AT', place: PlaceEnum.PORTAIL, hidden: false },
			{
				type: 'KILL',
				kill: {
					monsterKeys: ['garouz'],
					count: 5,
					force: true,
					place: PlaceEnum.PORTAIL,
					displayNameKey: k('truci', 'kill.garouz')
				}
			},
			gulomValidateGoal()
		],
		rewards: [{ type: 'XP', value: 40 }],
		labels: {}
	},
	{
		key: 'ouestu',
		group: GULOM_GROUP,
		nameKey: k('ouestu', 'name'),
		beginKey: k('ouestu', 'begin'),
		endKey: k('ouestu', 'end'),
		condition: 'mission(truci)',
		goals: [
			{ type: 'AT', place: PlaceEnum.PORTAIL, hidden: false },
			talkToGulom('ouestu', 'portal', PlaceEnum.PORTAIL),
			{ type: 'AT', place: PlaceEnum.TOUR_SOMBRE, hidden: false },
			talkToGulom('ouestu', 'tower', PlaceEnum.TOUR_SOMBRE),
			{ type: 'AT', place: PlaceEnum.DARK_FAKE, hidden: false },
			talkToGulom('ouestu', 'island', PlaceEnum.DARK_FAKE),
			gulomValidateGoal()
		],
		rewards: [{ type: 'GOLD', value: 1000 }],
		labels: {}
	},
	{
		key: 'truci2',
		group: GULOM_GROUP,
		nameKey: k('truci2', 'name'),
		beginKey: k('truci2', 'begin'),
		endKey: k('truci2', 'end'),
		condition: 'mission(ouestu)',
		goals: [
			{ type: 'AT', place: PlaceEnum.DARK_FAKE, hidden: false },
			{
				type: 'KILL',
				kill: {
					monsterKeys: ['amanpe', 'amanp2'],
					count: 10,
					force: true,
					place: PlaceEnum.DARK_FAKE,
					displayNameKey: k('truci2', 'kill')
				}
			},
			gulomValidateGoal()
		],
		rewards: [
			{ type: 'XP', value: 40 },
			{ type: 'GOLD', value: 500 }
		],
		labels: {}
	},
	{
		key: 'monte',
		group: GULOM_GROUP,
		nameKey: k('monte', 'name'),
		beginKey: k('monte', 'begin'),
		endKey: k('monte', 'end'),
		condition: 'mission(truci2)',
		goals: [
			{ type: 'AT', place: PlaceEnum.TOUR_SOMBRE_DONJON_1, hidden: false },
			{
				type: 'FIGHT_ACTION',
				fightAction: {
					actionKey: 'gulom_summit',
					nameKey: k('monte', 'fight.name'),
					place: PlaceEnum.TOUR_SOMBRE_DONJON_1,
					monsterKeys: ['upgrd'],
					allyKeys: [],
					beginText: k('monte', 'fight.begin'),
					winText: k('monte', 'fight.win'),
					lostText: k('monte', 'fight.lost')
				}
			},
			{
				type: 'TALK',
				npcKey: 'upgrd',
				place: PlaceEnum.TOUR_SOMBRE_DONJON_1,
				nameKey: k('monte', 'guardian.name'),
				textKey: k('monte', 'guardian.text')
			},
			{
				type: 'ACTION',
				actionKey: 'gulom_helmet',
				place: PlaceEnum.TOUR_SOMBRE_DONJON_1,
				nameKey: k('monte', 'helmet.name'),
				descriptionKey: k('monte', 'helmet.text')
			},
			gulomValidateGoal()
		],
		rewards: [
			{ type: 'XP', value: 50 },
			{ type: 'GOLD', value: 2000 }
		],
		labels: {}
	},
	{
		key: 'lumi',
		group: GULOM_GROUP,
		nameKey: k('lumi', 'name'),
		beginKey: k('lumi', 'begin'),
		endKey: k('lumi', 'end'),
		condition: 'mission(monte)',
		goals: [
			{ type: 'AT', place: PlaceEnum.TOUR_SOMBRE, hidden: false },
			giveFireEnergy('tower', PlaceEnum.TOUR_SOMBRE),
			{ type: 'AT', place: PlaceEnum.PORTAIL, hidden: false },
			giveFireEnergy('portal', PlaceEnum.PORTAIL),
			{ type: 'AT', place: PlaceEnum.DARK_FAKE, hidden: false },
			giveFireEnergy('island', PlaceEnum.DARK_FAKE),
			gulomValidateGoal()
		],
		rewards: [
			{ type: 'XP', value: 60 },
			{ type: 'GOLD', value: 6000 }
		],
		labels: {}
	}
];
