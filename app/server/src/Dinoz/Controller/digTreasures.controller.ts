import { Condition } from '@dinorpg/core/models/conditions/conditions.js';
import { DigTreasure } from '@dinorpg/core/models/dinoz/digTreasure.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { ALZAIM_SCENARIO_KEY, ALZAIM_SCENARIO_STEPS } from '@dinorpg/core/models/scenarios/data/alzaimScenario.js';
import { FMEDAL_SCENARIO_KEY, FMEDAL_SCENARIO_STEPS } from '@dinorpg/core/models/scenarios/data/fmedalScenario.js';
import { STAR_SCENARIO_KEY, STAR_SCENARIO_STEPS } from '@dinorpg/core/models/scenarios/data/starScenario.js';
import { parseCondition } from '@dinorpg/core/models/utils/conditions/parseConditions.js';

const c = (source: string): Condition => parseCondition(source);

/**
 * nimba2 steps 10 to 13: Don Fuego wants, in this order, sand from the Port, clay from the Mutant Falls,
 * lava salt from Fosselave and ice from the Deep Gorges (nimbao2.xml, dialogs at steps 9 to 14).
 */
const fuegoDig = (id: string, place: PlaceEnum, step: number): DigTreasure => ({
	id: `fuego_${id}`,
	place,
	cond: c(`scenario(nimba2,${step})`),
	rewards: [
		{ type: 'scenario', scenarioKey: 'nimba2', progression: step + 1, messageKey: `scenarios.nimba2.texts.dig_${id}` }
	]
});

/**
 * alzaim paso 1: la foto vieja de Papy José en los Pilares de Magnetita; paso 9: la sal de lava de
 * Fosalava para cocinar el pescado de Al Zeimuera. Cada excavación avanza un solo paso.
 */
const alzaimDig = (id: string, place: PlaceEnum, step: number): DigTreasure => ({
	id: `alzaim_${id}`,
	place,
	cond: c(`scenario(${ALZAIM_SCENARIO_KEY},${step})`),
	rewards: [
		{
			type: 'scenario',
			scenarioKey: ALZAIM_SCENARIO_KEY,
			progression: step + 1,
			messageKey: `scenarios.alzaim.texts.dig_${id}`
		}
	]
});

/**
 * fmedal paso 8: los 7 fragmentos del medallón de tres ojos (medalquest.xml), en cualquier orden y uno de
 * cada uno. medalquest.xml no da los lugares exactos de la tumba del Archidorogón ni del lago: son la
 * Puerta de Sylvenoire y las Cataratas del Nirvana (infosdinorpg.wordpress.com/quete-temple-celeste).
 */
const fragmentDig = (fragment: Item, place: PlaceEnum): DigTreasure => ({
	id: `fmedal_${itemList[fragment].name}`,
	place,
	cond: c(`scenario(${FMEDAL_SCENARIO_KEY},${FMEDAL_SCENARIO_STEPS.FRAGMENTS})+!hasobject(${itemList[fragment].name})`),
	rewards: [{ type: 'item', itemId: itemList[fragment].itemId, quantity: 1 }]
});

export const digTreasures: DigTreasure[] = [
	{
		id: 'basalt',
		place: PlaceEnum.PENTES_DE_BASALTE,
		cond: c('!fx(basalt)+!fx(gant)'),
		rewards: [{ type: 'status', statusId: DinozStatusId.BASALT_SHARD }]
	},
	{
		id: 'pure_water',
		place: PlaceEnum.FOUTAINE_DE_JOUVENCE,
		cond: c('!fx(wpure)+!fx(gant)'),
		rewards: [{ type: 'status', statusId: DinozStatusId.PURE_WATER }]
	},
	{
		id: 'swamp_mud',
		place: PlaceEnum.MARAIS_COLLANT,
		cond: c('!fx(marais)+!fx(gant)'),
		rewards: [{ type: 'status', statusId: DinozStatusId.SWAMP_MUD }]
	},
	{
		id: 'old_stone',
		place: PlaceEnum.RUINES_ASHPOUK,
		cond: c('!fx(astone)+!fx(totem)'),
		rewards: [{ type: 'status', statusId: DinozStatusId.OLD_STONE }]
	},
	{
		id: 'fourth_star',
		place: PlaceEnum.TUNNEL_SOUS_LA_BRANCHE,
		cond: c(`scenario(${STAR_SCENARIO_KEY},${STAR_SCENARIO_STEPS.DIG})`),
		rewards: [
			{
				type: 'scenario',
				scenarioKey: STAR_SCENARIO_KEY,
				progression: STAR_SCENARIO_STEPS.SKULLY,
				messageKey: 'scenarios.star.texts.digStarFound'
			},
			{
				type: 'item',
				itemId: itemList[Item.MAGIC_STAR].itemId,
				quantity: 1
			}
		]
	},
	fuegoDig('sand', PlaceEnum.PORT_DE_PRECHE, 10),
	fuegoDig('clay', PlaceEnum.CHUTES_MUTANTES, 11),
	fuegoDig('salt', PlaceEnum.FOSSELAVE, 12),
	fuegoDig('ice', PlaceEnum.GORGES_PROFONDES, 13),
	// Búsqueda del Mahamuti (alzaimeur.xml). Van detrás de las de nimba2: si un jugador está a la vez en
	// el paso 12 de nimba2 y en el 9 de alzaim, la primera pala en Fosalava da la sal de Don Fuego y la
	// siguiente la de Al Zeimuera; ninguna de las dos búsquedas se salta ni se bloquea.
	alzaimDig('photo', PlaceEnum.PYLONES_DE_MAGNETITES, ALZAIM_SCENARIO_STEPS.DIG_PHOTO),
	alzaimDig('salt', PlaceEnum.FOSSELAVE, ALZAIM_SCENARIO_STEPS.DIG_SALT),
	fragmentDig(Item.FRAGMENT_A, PlaceEnum.PORTE_DE_SYLVENOIRE),
	fragmentDig(Item.FRAGMENT_B, PlaceEnum.BAO_BOB),
	fragmentDig(Item.FRAGMENT_C, PlaceEnum.CPYRA2),
	fragmentDig(Item.FRAGMENT_D, PlaceEnum.MINES_DE_CORAIL),
	fragmentDig(Item.FRAGMENT_E, PlaceEnum.CHATEAU_DE_DINOVILLE),
	fragmentDig(Item.FRAGMENT_F, PlaceEnum.CHUTES_DE_NIRVANA),
	fragmentDig(Item.FRAGMENT_G, PlaceEnum.TOUR_SOMBRE)
];
