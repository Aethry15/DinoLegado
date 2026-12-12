import { PlaceEnum } from '../enums/PlaceEnum.js';
import { sneakLevel1 } from './levels/level1.js';
import { sneakLevel2 } from './levels/level2.js';
import { sneakLevel3 } from './levels/level3.js';
import { sneakLevel4 } from './levels/level4.js';
import { sneakLevel5 } from './levels/level5.js';
import { sneakLevel6 } from './levels/level6.js';
import { sneakLevel7 } from './levels/level7.js';
import { sneakLevel8 } from './levels/level8.js';
import { sneakLevel9 } from './levels/level9.js';
import { sneakLevel10 } from './levels/level10.js';
import { sneakLevel11 } from './levels/level11.js';
import type { SneakLevelData } from './sneakLevel.js';

/**
 * Infiltrations of the Nimbao quest (original `sneaks.xml`). Each one starts at `enter`, sends the
 * Dino back to `fail` when it loses a fight, and opens `exit` for good when the Dino reaches the
 * right edge of the level. It is available while the scenario is exactly at `step`, and moves it to `step + 1`.
 */
export interface Sneak {
	key: string;
	level: SneakLevelData;
	scenario: string;
	enter: PlaceEnum;
	fail: PlaceEnum;
	exit: PlaceEnum;
	step: number;
	/** Monster keys fought when a guard catches the Dino. */
	monsters: string[];
	/** Combat drawing (smonster) of the guards walking the level: the original `enemy _class` of the level. */
	guard: string;
}

const nimbaoSneak = (
	key: string,
	level: SneakLevelData,
	step: number,
	enter: PlaceEnum,
	exit: PlaceEnum,
	monsters: string[],
	guard = 'cyclo'
): Sneak => ({ key, level, scenario: 'nimbao', step, enter, fail: enter, exit, monsters, guard });

/** Second Nimbao quest (`nimba2`): the prison escape, the sewers and the palace. */
const nimba2Sneak = (
	key: string,
	level: SneakLevelData,
	step: number,
	place: PlaceEnum,
	exit: PlaceEnum,
	monsters: string[],
	guard = 'cyclo'
) => ({
	...nimbaoSneak(key, level, step, place, exit, monsters, guard),
	scenario: 'nimba2'
});

export const sneakList: Record<string, Sneak> = {
	sneaka: nimbaoSneak('sneaka', sneakLevel1, 26, PlaceEnum.PONT, PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR, ['cyclo']),
	sneakb: nimbaoSneak('sneakb', sneakLevel2, 27, PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR, PlaceEnum.CITE_ARBORIS, [
		'cyclo',
		'cyclo'
	]),
	sneakc: nimbaoSneak('sneakc', sneakLevel3, 30, PlaceEnum.CITE_ARBORIS, PlaceEnum.LAC_CELESTE, ['cyclo', 'cyclo']),
	sneakd: nimbaoSneak('sneakd', sneakLevel4, 31, PlaceEnum.LAC_CELESTE, PlaceEnum.CHUTES_DE_NIRVANA, [
		'cyclo',
		'cyclo'
	]),
	sneake: nimbaoSneak('sneake', sneakLevel5, 32, PlaceEnum.CHUTES_DE_NIRVANA, PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR, [
		'cyclo',
		'cyclo'
	]),
	sneakf: nimbaoSneak('sneakf', sneakLevel6, 36, PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR, PlaceEnum.PLAINES_ENNEIGEES, [
		'cyclo',
		'cyclo'
	]),
	sneakg: nimbaoSneak('sneakg', sneakLevel7, 37, PlaceEnum.PLAINES_ENNEIGEES, PlaceEnum.BOIS_GIVRES, [
		'cyclo',
		'cyclo'
	]),
	sneakh: nimbaoSneak('sneakh', sneakLevel8, 38, PlaceEnum.BOIS_GIVRES, PlaceEnum.MONT_SACRE_D_EVEROUEST, [
		'cyclo',
		'cyclo'
	]),
	// Priranese: the escape starts and ends in the prison (the dialog with Mandragore follows).
	sneaki: nimba2Sneak('sneaki', sneakLevel9, 24, PlaceEnum.PRIRANESE, PlaceEnum.PRIRANESE, ['cyclo', 'cyclo2']),
	// The pillar under the palace (sewers) and the palace itself, guarded by Dorogons (`enemy _class="_doro"`).
	sneakj: nimba2Sneak(
		'sneakj',
		sneakLevel10,
		45,
		PlaceEnum.EGOUTS_DU_PALAIS,
		PlaceEnum.CHEMIN_VERS_PALAIS,
		['doro2', 'dorolu'],
		'doro'
	),
	sneakk: nimba2Sneak(
		'sneakk',
		sneakLevel11,
		47,
		PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
		PlaceEnum.PALAIS_DE_L_ARCHIDOROGON,
		['doro2', 'dorolu'],
		'doro'
	)
};

/** The infiltration that starts at this place for this step of its scenario, if any. */
export const findSneak = (place: PlaceEnum, progression: (scenario: string) => number) =>
	Object.values(sneakList).find(s => s.enter === place && progression(s.scenario) === s.step);
