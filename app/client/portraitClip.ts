import type { Plugin } from 'vite';

// Slot masks are rectangular. Canvas ignores SpriteMaskFilter, so use the
// geometry of slot_mask.svg (including the Asset offset) in both renderers.
export function portraitClip(): Plugin {
	return {
		name: 'dinolegado:portrait-clip',
		enforce: 'pre',
		transform(code, id) {
			const path = id.replaceAll('\\', '/').split('?')[0];
			if (!path.endsWith('/@eternaltwin/dinorpg_animations/src/fight/Slot.js')) return;
			const mask = 'new Asset(ref.scene.slot_mask)';
			const filter = 'masked.filters = [new SpriteMaskFilter(mask)];';
			if (!code.includes(mask) || !code.includes(filter) || !code.includes('SpriteMaskFilter, Texture')) {
				this.error('Revisar el recorte de los retratos de combate tras actualizar las animaciones.');
			}
			return {
				code: code.replace('SpriteMaskFilter, Texture', 'Graphics, Texture')
					.replace(mask, 'new Graphics().beginFill(0xffffff).drawRect(2, 1.85, 32.1, 32.1).endFill()')
					.replace(filter, 'masked.mask = mask;'),
				map: null
			};
		}
	};
}
