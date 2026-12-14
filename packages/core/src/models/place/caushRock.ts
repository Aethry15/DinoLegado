/**
 * Peñasco de la Gravedad de Caushemesh: gira cada 15 minutos entre cuatro destinos y en una hora
 * pasa por todos. Las condiciones `caushrock(n)` de placeListv2 usan estos índices:
 * 0 = Tecnodomo, 1 = Pozo Etéreo, 2 = Entrada de la Pirámide, 3 = Acrópolis.
 *
 * El orden de cada día sale del horario original recogido por la comunidad (Rianon's DinoRPG).
 * Se usa la hora local del servidor, igual que la condición `day(...)`.
 */
export const CAUSH_ROCK_TECNO = 0;
export const CAUSH_ROCK_PUITS = 1;
export const CAUSH_ROCK_PYRA = 2;
export const CAUSH_ROCK_ACROP = 3;

const T = CAUSH_ROCK_TECNO;
const W = CAUSH_ROCK_PUITS;
const P = CAUSH_ROCK_PYRA;
const A = CAUSH_ROCK_ACROP;

/** Por día de la semana (Date.getDay(): 0 = domingo), el destino de cada cuarto de hora. */
const SCHEDULE_BY_DAY: readonly (readonly [number, number, number, number])[] = [
	[W, A, T, P], // domingo
	[A, P, W, T], // lunes
	[P, W, T, A], // martes
	[W, T, P, A], // miércoles
	[W, T, A, P], // jueves
	[A, W, P, T], // viernes
	[W, P, A, T] // sábado
];

export function getCaushRockDirection(now: Date): number {
	const quarter = Math.floor(now.getMinutes() / 15);
	return SCHEDULE_BY_DAY[now.getDay()][quarter];
}
