import { RaceEnum } from '../enums/Race.js';

/**
 * Razas por clave de la condición `race(...)` de los XML de Motion Twin (p. ej. `race(casti)`).
 * Las razas demonio cuentan como su raza: sus competencias de raza (como las invocaciones) también
 * las aceptan.
 */
export const raceIdsByConditionKey: Readonly<Record<string, readonly RaceEnum[]>> = {
	mouef: [RaceEnum.MOUEFFE, RaceEnum.MOUEFFE_DEMON],
	pigmou: [RaceEnum.PIGMOU, RaceEnum.PIGMOU_DEMON],
	winks: [RaceEnum.WINKS, RaceEnum.WINKS_DEMON],
	plan: [RaceEnum.PLANAILLE, RaceEnum.PLANAILLE_DEMON],
	casti: [RaceEnum.CASTIVORE],
	rocky: [RaceEnum.ROCKY],
	pteroz: [RaceEnum.PTEROZ],
	nuagoz: [RaceEnum.NUAGOZ],
	sirain: [RaceEnum.SIRAIN],
	hippo: [RaceEnum.HIPPOCLAMP],
	gorill: [RaceEnum.GORILLOZ, RaceEnum.GORILLOZ_DEMON],
	wanwan: [RaceEnum.WANWAN, RaceEnum.WANWAN_DEMON],
	santaz: [RaceEnum.SANTAZ],
	feross: [RaceEnum.FEROSS],
	kabuki: [RaceEnum.KABUKI, RaceEnum.KABUKI_DEMON],
	mahamu: [RaceEnum.MAHAMUTI],
	soufle: [RaceEnum.SOUFFLET],
	toufu: [RaceEnum.TOUFUFU],
	quetzu: [RaceEnum.QUETZU],
	smog: [RaceEnum.SMOG],
	trice: [RaceEnum.TRICERAGNON]
};

/** Nombres completos de raza aceptados también en `race(...)` (p. ej. `race(moueffe)`). */
const raceKeyAliases: Readonly<Record<string, string>> = {
	moueffe: 'mouef',
	planaille: 'plan',
	castivore: 'casti',
	gorilloz: 'gorill',
	hippoclamp: 'hippo',
	mahamuti: 'mahamu',
	soufflet: 'soufle',
	toufufu: 'toufu',
	triceragnon: 'trice'
};

/** ¿La raza del Dino cumple `race(key)`? Lanza un error con una clave desconocida, para no ocultar erratas. */
export function matchesRaceCondition(key: string, raceId: number): boolean {
	const normalized = key.toLowerCase();
	const raceIds = raceIdsByConditionKey[raceKeyAliases[normalized] ?? normalized];
	if (!raceIds) throw new Error(`Unknown race key "${key}" in condition`);
	return raceIds.includes(raceId as RaceEnum);
}
