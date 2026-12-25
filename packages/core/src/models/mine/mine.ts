import { GatherType } from '../enums/GatherType.js';
import { MapZone } from '../enums/MapZone.js';
import { PlaceEnum } from '../enums/PlaceEnum.js';
import { placeListv2 } from '../place/placeListv2.js';
import { Skill } from '../skills/skillList.js';

/**
 * La mina de las Minas de Coral: el jugador manda a un Dino a recolectar a una zona del mapa durante
 * jornadas de 24 horas. Cada jornada gasta las acciones del día del Dino y da ingredientes y oro, nunca
 * experiencia. Mientras dura, el Dino no puede hacer nada más. Se le puede sacar en cualquier momento, con lo
 * recolectado hasta entonces, y no vuelve a entrar hasta el cambio de día.
 */
export const MINE_FEATURE = 'mine';
export const MINE_PLACE = PlaceEnum.MINES_DE_CORAIL;

export const MINE_SHIFT_HOURS = 24;
export const MINE_SHIFT_MS = MINE_SHIFT_HOURS * 60 * 60 * 1000;
/** Acciones del día que gasta cada jornada: cada una es una recolección en la zona elegida. */
export const MINE_ACTIONS_PER_SHIFT = 3;
/** Botín de oro de cada jornada. Provisional: el valor definitivo está por decidir. */
export const MINE_GOLD_PER_SHIFT = 1500;

/** Lo que lleva hecho la jornada en curso: el oro según el tiempo y una recolección cada 8 horas cumplidas. */
export function mineShiftPart(shiftEndsAt: Date, now: Date): { gold: number; actions: number } {
	const elapsed = Math.min(MINE_SHIFT_MS, Math.max(0, now.getTime() - (shiftEndsAt.getTime() - MINE_SHIFT_MS)));
	return {
		gold: Math.floor((MINE_GOLD_PER_SHIFT * elapsed) / MINE_SHIFT_MS),
		actions: Math.floor((MINE_ACTIONS_PER_SHIFT * elapsed) / MINE_SHIFT_MS)
	};
}

/** Tope de jornadas que se cobran de una vez, por si un Dino se queda meses en la mina. */
export const MINE_MAX_SHIFTS_PER_SETTLEMENT = 60;

/**
 * La habilidad más alta de recolección de cada rama abre su tipo de recolección en la mina. El Dino
 * necesita al menos una; con varias, recolecta de todos sus tipos.
 */
export const MINE_SKILLS: readonly { skill: Skill; gathers: readonly GatherType[] }[] = [
	{ skill: Skill.CHASSEUR_DE_DRAGON, gathers: [GatherType.HUNT] },
	{ skill: Skill.ARCHEOLOGUE, gathers: [GatherType.SEEK] },
	{ skill: Skill.MAITRE_PECHEUR, gathers: [GatherType.FISH] },
	{ skill: Skill.FISSION_ELEMENTAIRE, gathers: [GatherType.ENERGY1, GatherType.ENERGY2] },
	{
		skill: Skill.OEIL_DE_LYNX,
		gathers: [GatherType.CUEILLE1, GatherType.CUEILLE2, GatherType.CUEILLE3, GatherType.CUEILLE4]
	}
];

export type MineZoneKey = 'dinoland' | 'jungle' | 'iles' | 'gtc' | 'steppe' | 'nimbao' | 'caush';

export interface MineZone {
	key: MineZoneKey;
	/** Nivel mínimo del Dino que se manda. */
	minLevel: number;
	/** Búsqueda que la cuenta tiene que haber terminado, con cualquiera de sus Dinos. */
	condition?: string;
	/** Lugares de la zona: sus puntos de recolección son los que la mina reparte. */
	places: readonly PlaceEnum[];
}

function placesOfMap(map: MapZone): PlaceEnum[] {
	return Object.values(placeListv2)
		.filter(place => place.map === map)
		.map(place => place.placeId);
}

function placesNamed(names: readonly string[]): PlaceEnum[] {
	return Object.values(placeListv2)
		.filter(place => names.includes(place.name))
		.map(place => place.placeId);
}

/**
 * Dinoeste y la Isla Monstruo no tienen puntos de recolección en el juego, así que no se ofrecen; el
 * Mundo Sombra tampoco: su único punto solo se abre con una misión. Los lugares de Caushemesh están
 * en la zona común del mapa y se nombran uno a uno.
 */
export const mineZones: readonly MineZone[] = [
	{ key: 'dinoland', minLevel: 1, places: placesOfMap(MapZone.DINOLAND) },
	{ key: 'jungle', minLevel: 10, places: placesOfMap(MapZone.JUNGLE) },
	{ key: 'iles', minLevel: 15, places: placesOfMap(MapZone.ILES) },
	{ key: 'gtc', minLevel: 15, places: placesOfMap(MapZone.GTOUTCHAUD) },
	{ key: 'steppe', minLevel: 20, places: placesOfMap(MapZone.STEPPE) },
	{
		key: 'nimbao',
		minLevel: 30,
		condition: 'scenario(nimbao,42+)+scenario(nimba2,52+)',
		places: placesOfMap(MapZone.NIMBAO)
	},
	{
		key: 'caush',
		minLevel: 40,
		condition: 'scenario(caush,44+)',
		places: placesNamed(['cporte', 'cpuits', 'ccrane', 'cextra'])
	}
];

export function getMineZone(key: string): MineZone | undefined {
	return mineZones.find(zone => zone.key === key);
}

/** Tipos de recolección que abren las habilidades del Dino. */
export function mineGatherTypes(skillIds: Iterable<number>): GatherType[] {
	const owned = new Set(skillIds);
	return MINE_SKILLS.filter(entry => owned.has(entry.skill)).flatMap(entry => entry.gathers);
}

export interface MineSpot {
	placeId: PlaceEnum;
	type: GatherType;
}

/** Puntos de recolección de la zona que el Dino puede trabajar con sus habilidades. */
export function mineSpots(zone: MineZone, gatherTypes: readonly GatherType[]): MineSpot[] {
	const spots: MineSpot[] = [];
	for (const placeId of zone.places) {
		const place = Object.values(placeListv2).find(entry => entry.placeId === placeId);
		for (const type of place?.gathers ?? []) {
			if (gatherTypes.includes(type)) spots.push({ placeId, type });
		}
	}
	return spots;
}

/** Por qué no se puede elegir una zona: nivel, búsqueda sin terminar o sin habilidad para recolectar allí. */
export type MineLock = 'level' | 'quest' | 'skill';

export function mineZoneLocks(
	zone: MineZone,
	dinoz: { level: number; skillIds: Iterable<number> },
	questDone: boolean
): MineLock[] {
	const locks: MineLock[] = [];
	if (dinoz.level < zone.minLevel) locks.push('level');
	if (!questDone) locks.push('quest');
	if (mineSpots(zone, mineGatherTypes(dinoz.skillIds)).length === 0) locks.push('skill');
	return locks;
}

/** Por qué el Dino no puede entrar ahora, elija la zona que elija. */
export type MineStartBlock = 'feature' | 'place' | 'dead' | 'busy' | 'group' | 'actions' | 'cooldown';

/** La mina vista desde un Dino (GET /api/mine/:id). */
export interface MineView {
	dinozId: number;
	mining: boolean;
	mine: {
		zone: string;
		startedAt: string | Date;
		shiftEndsAt: string | Date;
		shifts: number;
		/** Lo guardado de las jornadas terminadas, que se cobra al salir. */
		pendingGold: number;
		pendingIngredients: unknown;
		lastReport: unknown;
		endedAt: string | Date | null;
	} | null;
	blocks: MineStartBlock[];
	zones: { key: MineZoneKey; minLevel: number; quest: boolean; locks: MineLock[] }[];
	gatherTypes: GatherType[];
	rules: { shiftHours: number; actionsPerShift: number; goldPerShift: number };
}

/**
 * Lo recolectado en la mina. Mientras el Dino sigue dentro (`paid: false`) es lo que lleva guardado; al salir
 * (`paid: true`) es lo que se cobró de toda la estancia.
 */
export interface MineShiftReport {
	zone: MineZoneKey;
	/** Jornadas completas: en esta lectura si no se cobró; de toda la estancia si se cobró. */
	shifts: number;
	paid: boolean;
	gold: number;
	ingredients: { ingredientId: number; quantity: number }[];
	/** Ingredientes que no cupieron en el inventario al cobrar y se perdieron. */
	lost: number;
}

/** Lee los ingredientes guardados en la mina ({ ingredientId: cantidad }) como lista ordenada. */
export function minePendingIngredients(value: unknown): { ingredientId: number; quantity: number }[] {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
	return Object.entries(value as Record<string, unknown>)
		.map(([id, quantity]) => ({ ingredientId: Number(id), quantity: Number(quantity) }))
		.filter(entry => Number.isInteger(entry.ingredientId) && entry.quantity > 0)
		.sort((a, b) => a.ingredientId - b.ingredientId);
}
