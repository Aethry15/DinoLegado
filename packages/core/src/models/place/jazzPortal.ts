/**
 * El paso entre los dos Pantanos Pegajosos: el de las Islas Atlanteínas (hoy) y el de la Isla de Jazz,
 * unos mil años antes. Es el mismo pantano: lo único de la isla que no cambió con la caída.
 */

/** Función de juego que abre la isla. Mientras no esté en `activeFeatures`, nadie puede cruzar. */
export const JAZZ_FEATURE = 'jazz';

/**
 * Ida: cualquier día menos los de inundación (jueves y sábado, `SWAMP_FLOODED_DAYS`). Pide el Templo
 * Celeste terminado, que ya exige Nimbao y Caushemesh completos. No pide nivel: cruza cualquier Dino
 * de la cuenta.
 *
 * La vuelta no lleva condición a propósito: ni el día ni apagar la función pueden dejar a un Dino
 * encerrado en el pasado.
 */
export const JAZZ_PORTAL_CONDITION = `active(${JAZZ_FEATURE})+scenario(fmedal,15+)+!day(thursday)+!day(saturday)`;
