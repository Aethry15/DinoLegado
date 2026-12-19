import { describe, expect, it } from 'vitest';

// The lock script lives at the repository root (scripts/bloqueo-busquedas.mjs). See BUSQUEDAS-BLOQUEADAS.md.
const script = new URL('../../../../scripts/bloqueo-busquedas.mjs', import.meta.url).href;

type Candado = {
	BUSQUEDAS: Record<string, { nombre: string }>;
	comprobarBloqueo: (id: string) => string[];
};

describe('búsquedas bloqueadas', async () => {
	const { BUSQUEDAS, comprobarBloqueo } = (await import(script)) as Candado;

	for (const [id, { nombre }] of Object.entries(BUSQUEDAS)) {
		it(`${nombre} no tiene cambios sin desbloquear`, () => {
			expect(
				comprobarBloqueo(id),
				[
					`${nombre} está bloqueado y estos archivos o textos cambiaron.`,
					`Si el cambio es a propósito: node scripts/bloqueo-busquedas.mjs desbloquear ${id} (pide confirmar dos veces).`,
					'Si no, deshaz los cambios. Ver BUSQUEDAS-BLOQUEADAS.md.'
				].join('\n')
			).toEqual([]);
		});
	}
});
