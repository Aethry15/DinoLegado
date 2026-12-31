import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const animationSource = '/@eternaltwin/dinorpg_animations/src/';
const clientConfig = fileURLToPath(new URL('./vite.config.ts', import.meta.url));
const rendererModules = new Map([
	['fight/Fight.js', "import { Renderer } from 'pixi.js';"],
	['display/ImageExtractor.js', "import { Filter, Rectangle, Renderer } from 'pixi.js';"]
]);

export function animationRendererFallback(): Plugin {
	return {
		name: 'dinolegado:animation-renderer-fallback',
		enforce: 'pre',
		resolveId(source, importer) {
			if (source !== 'pixi.js' || !importer?.replaceAll('\\', '/').includes(animationSource)) return;
			// Canvas extends the Pixi prototypes used by the animation library.
			return this.resolve('pixi.js-legacy', clientConfig, { skipSelf: true });
		},
		transform(code, id) {
			const path = id.replaceAll('\\', '/').split('?', 1)[0];
			const index = path.lastIndexOf(animationSource);
			if (index < 0) return;
			if (path.endsWith('/display/PreloadData.js')) {
				const upload = 'renderer.texture.bind(element.texture.baseTexture);';
				if (!code.includes(upload)) this.error('Revisar la precarga de texturas para Canvas.');
				return { code: code.replace(upload, 'renderer.texture?.bind(element.texture.baseTexture);'), map: null };
			}
			if (path.endsWith('/display/ImageExtractor.js')) {
				code = code.replaceAll('.gl.isContextLost()', '.gl?.isContextLost()');
			}
			const originalImport = rendererModules.get(path.slice(index + animationSource.length));
			if (!originalImport) return;
			if (!code.includes(originalImport) || !code.includes('new Renderer(')) {
				this.error('Cambió la creación del renderizador de DinoRPG Animations. Revisar la compatibilidad con Canvas.');
			}
			return {
				code: code
					.replace(originalImport, originalImport.replace('Renderer', 'autoDetectRenderer'))
					.replace('new Renderer(', 'autoDetectRenderer('),
				map: null
			};
		}
	};
}
