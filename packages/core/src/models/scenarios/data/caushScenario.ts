import { defineScenario } from '../scenario.js';

/**
 * «L'ère de Caushemesh» (escenario `caush`), la continuación de la Magnetita.
 * Motion Twin: DinoRPG/xml/<idioma>/dialogs/caushemesh.xml y scenarios.xml (WebGamesArchives 8b8e2f20).
 */
export const CAUSH_SCENARIO_KEY = 'caush';

export const CaushProgression = {
	/** El Rey de los Rokkys habla de la bruma (requiere magnet 13 e intro 6). */
	START: 0,
	STEPPES_FOG: 1,
	TEAM_W_CAPTAIN: 2,
	KING_FOG: 3,
	/** Bao Bob, Papy Joe y Broc en su taller. */
	FIND_INVENTOR: 4,
	/** Broc instala la bomba: acción de clan `pompe`. */
	PUMP_FOG: 5,
	/** Puertas de Caushemesh: el Merodeador Extraño. */
	PROWLER_GATE: 6,
	PROWLER_BRACELET: 7,
	/** El Merodeador se lleva la magnetita (1 h de espera). */
	MAGNETITE_STOLEN: 8,
	MAGNETITE_NOTE: 9,
	KING_RECHARGE: 10,
	KING_PYLONS: 11,
	PYLONS: 12,
	/** La esquirla se recarga en los pilones (24 h de espera). */
	PYLONS_WAIT: 13,
	OPEN_GATE: 14,
	KING_FORCE: 15,
	/** Hay que reunir 14 Dinos frente a la puerta (acción «union»). */
	PUSH_GATE: 16,
	/** La puerta cayó: Caushemesh queda abierta. */
	GATE_OPEN: 17,
	FIND_GIRL: 18,
	GIRL_FOUND: 19,
	LECHTON_THANKS: 20,
	/** Cassandra ya tiene su joya; Chrysantina deja pasar. */
	JEWEL_GIVEN: 21,
	PALACE_OPEN: 22,
	PROWLER_BEATEN: 23,
	SOFIA_MET: 24,
	/** Las seis misiones de las amazonas. */
	AMAZON_MISSIONS: 25,
	/** Complejo de Extracción: el Viejo Égard. */
	FIND_MASTER: 26,
	/** El Maestro caído sube el caudal de la bruma: combate contra el Behemotin. */
	FALLEN_MASTER: 27,
	/** Tres Colosos sueltos: cada uno que cae suma un paso (28, 29, 30). Ver caushColossus.ts. */
	HUNT_COLOSSI: 28,
	COLOSSI_DEFEATED: 31,
	/** Sofía confiesa que busca a su marido, Mandrágora. */
	FIND_MANDRAGORE: 32,
	/** Mandrágora pierde el combate y acompaña al Dino hacia Caushemesh. */
	MANDRAGORE_COMING: 33,
	/** Ante la pirámide, Mandrágora quiere un regalo para Sofía. */
	MANDRAGORE_AT_PYRAMID: 34,
	/** Hay que llevarle una flaureola (flor de Nimbao). */
	FIND_FLOWER: 35,
	/** El reencuentro con Sofía en la sala del trono. */
	REUNION: 36,
	/** Sofía y Mandrágora juntos de nuevo; la parte 5 empieza al día siguiente. */
	REUNITED: 37,
	/** Las amazonas cuentan la noche de jaleo (24 h de espera desde el paso 37). */
	NIGHT_AFTER: 38,
	/** Sofía le pone un collar de Nimbao a Mandrágora. */
	MANDRAGORE_COLLARED: 39,
	/** Sofía siente ondas negativas: hay que ir al Complejo de Extracción. */
	DARK_WAVES: 40,
	/** Belius vencido; aparece Taurus. */
	BELIUS_BEATEN: 41,
	/** Belius y Taurus vencidos con Mandrágora y Sofía. */
	BELIUS_TAURUS_BEATEN: 42,
	/** Caushemesh a salvo (colección `belius`): Sofía se va a la Villa. */
	CAUSHEMESH_SAVED: 43,
	/** Final de la búsqueda: Sofía regala el objeto del palacio (colección `caush`). */
	COMPLETED: 44
} as const;

export const caushScenario = defineScenario({
	key: CAUSH_SCENARIO_KEY,
	sid: 13,
	nameKey: 'scenarios.caush.name',
	maxProgression: CaushProgression.COMPLETED
});
