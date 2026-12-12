import { Condition } from '@dinorpg/core/models/conditions/conditions.js';
import { DigTreasure } from '@dinorpg/core/models/dinoz/digTreasure.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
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
	fuegoDig('ice', PlaceEnum.GORGES_PROFONDES, 13)
];
