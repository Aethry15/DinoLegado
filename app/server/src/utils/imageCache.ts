/**
 * Cuánto puede guardar el navegador una imagen cuya dirección lleva su versión (`?v=`). Si es la versión actual, para
 * siempre: cuando la imagen cambie, la página pedirá otra dirección. Si no lo es, lo que diga `otherwise`.
 *
 * Solo la guarda el navegador del jugador (`private`). Un intermediario que no mirase la versión podría dar más tarde
 * la imagen vieja.
 */
export function imageCache(query: unknown, version: string | number | null, otherwise: 'no-cache' | 'no-store') {
	return (query as { v?: unknown }).v === String(version) ? 'private, max-age=31536000, immutable' : otherwise;
}
