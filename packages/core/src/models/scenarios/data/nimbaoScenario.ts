import { defineScenario } from '../scenario.js';

/**
 * Motion Twin: DinoRPG/xml/fr/scenarios.xml («L'Île de Nimbao») y dialogs/nimbao.xml, broc.xml.
 * Los números son los del XML original para poder seguir usando sus condiciones tal cual.
 */
export const NIMBAO_SCENARIO_KEY = 'nimbao';

export const NIMBAO_SCENARIO_STEPS = {
	NOT_STARTED: 0,
	MET_AT_PORT: 1,
	SAW_BAO_AND_MASTER: 2,
	BAO_SILENT: 3,
	BEATEN_BY_LUCETTE: 4,
	HEALED_AT_VILLA: 5,
	NURSE_IN_DINOVILLE: 6,
	BAO_FAN: 7,
	BAO_MASTER: 8,
	VENERABLE_DREAM: 9,
	MISS_BAO: 10,
	ELEMENTAL_MASTER: 11,
	BAO_QUARREL: 12,
	MORG_AMBUSH: 13,
	VENERABLE_HURT: 14,
	MANDRAGORE_COMES: 15,
	MANDRAGORE_LEFT: 16,
	SEEK_A_WAY: 17,
	TAVERN: 18,
	FIND_BROC: 19,
	BROKY_CHARGED: 20,
	/** 21 no se usa en el original. */
	LANDED_ON_NIMBAO: 22,
	ON_NIMBAO: 23,
	MET_OLD_ROBOT: 24,
	SAW_BRIDGE_GUARD: 25,
	CAN_SNEAK: 26,
	/** 27–28 y 30–33: infiltraciones 1 a 5 (sneakList.ts); 29 no se usa en el original. */
	ARBORIS_WORD: 34,
	SEEK_THE_MOUNTAIN: 35,
	/** 36–38: infiltraciones 6 a 8; 39: Morg en la cima (40 no se usa); 41: buscar el Elixir. */
	PART_ONE_DONE: 42
} as const;

export const nimbaoScenario = defineScenario({
	key: NIMBAO_SCENARIO_KEY,
	sid: 12,
	nameKey: 'scenarios.nimbao.name',
	maxProgression: NIMBAO_SCENARIO_STEPS.PART_ONE_DONE
});
