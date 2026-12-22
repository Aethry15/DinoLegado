/**
 * El paso entre los dos Pantanos Pegajosos: el de las Islas Atlanteínas (hoy) y el de la Isla de Jazz,
 * unos mil años antes. Es el mismo pantano: lo único de la isla que no cambió con la caída.
 */

/** Función de juego que abre la isla. Mientras no esté en `activeFeatures`, nadie puede cruzar. */
export const JAZZ_FEATURE = 'jazz';

/** Nivel que necesita cada Dino que cruza. */
export const JAZZ_PORTAL_LEVEL = 70;

/**
 * Ida: solo los días de niebla (domingo y miércoles, `SWAMP_FOG_DAYS`), cuando el pantano no tiene
 * monstruos. Pide el final del Templo Celeste, que ya exige Nimbao y Caushemesh completos.
 *
 * La vuelta no lleva condición a propósito: ni el día, ni el nivel, ni apagar la función pueden dejar a
 * un Dino encerrado en el pasado.
 */
export const JAZZ_PORTAL_CONDITION = `active(${JAZZ_FEATURE})+level(${JAZZ_PORTAL_LEVEL})+scenario(fmedal,15+)+(day(sunday)|day(wednesday))`;
