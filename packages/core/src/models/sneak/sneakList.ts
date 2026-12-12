import { PlaceEnum } from '../enums/PlaceEnum.js';
import { sneakLevel1 } from './levels/level1.js';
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
}

export const sneakList: Record<string, Sneak> = {
	sneaka: {
		key: 'sneaka',
		level: sneakLevel1,
		scenario: 'nimbao',
		step: 26,
		enter: PlaceEnum.PONT,
		fail: PlaceEnum.PONT,
		exit: PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR,
		monsters: ['cyclo']
	}
};

export const getSneaksAt = (place: PlaceEnum) => Object.values(sneakList).filter(s => s.enter === place);
