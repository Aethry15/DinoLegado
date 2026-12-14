/**
 * DinoLegado ticket valuation, version 1, levels 1–80.
 * Documented points are preserved. Missing points are geometric interpolation,
 * rounded to the nearest integer; 71–80 extend the 64–70 growth ratio.
 * The inferred levels are a DinoLegado balance decision, not archival data.
 */
export const DEMON_TICKET_VALUES = [
	1, 2, 3, 4, 5, 7, 8, 10, 12, 14,
	17, 19, 22, 25, 28, 31, 35, 39, 43, 48,
	53, 58, 64, 70, 77, 84, 92, 101, 110, 120,
	131, 142, 155, 168, 183, 199, 216, 234, 254, 275,
	298, 323, 350, 379, 410, 444, 479, 520, 563, 608,
	657, 710, 768, 830, 897, 969, 1047, 1131, 1222, 1320,
	1425, 1539, 1662, 1795, 1938, 2092, 2259, 2438, 2632, 2842,
	3068, 3312, 3576, 3861, 4168, 4500, 4858, 5244, 5662, 6113
] as const;

export const DEMON_TICKET_ESTIMATED_LEVELS = [
	52, 53, 56, 63, 65, 66, 67, 68, 69, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80
] as const;

export function demonTicketValue(level: number): number | undefined {
	return Number.isInteger(level) && level >= 1 && level <= DEMON_TICKET_VALUES.length
		? DEMON_TICKET_VALUES[level - 1]
		: undefined;
}
