import { describe, expect, it } from 'vitest';

// The lock script lives at the repository root (scripts/nimbao-bloqueo.mjs). See NIMBAO-BLOQUEADO.md.
const script = new URL('../../../../scripts/nimbao-bloqueo.mjs', import.meta.url).href;

describe('Nimbao bloqueado', () => {
	it('no tiene cambios sin desbloquear', async () => {
		const { comprobarBloqueo } = (await import(script)) as { comprobarBloqueo: () => string[] };
		const cambios = comprobarBloqueo();
		expect(
			cambios,
			[
				'Nimbao está bloqueado y estos archivos o textos cambiaron.',
				'Si el cambio es a propósito: node scripts/nimbao-bloqueo.mjs desbloquear (pide confirmar dos veces).',
				'Si no, deshaz los cambios. Ver NIMBAO-BLOQUEADO.md.'
			].join('\n')
		).toEqual([]);
	});
});
