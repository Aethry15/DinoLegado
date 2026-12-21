import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const modulePath = '/@eternaltwin/dinorpg_animations/src/gfx/references.js';
const version = '1.0.10';
const sourceSha256 = 'f5b5b23b8c6cd6f5d0a72ddee7835c485eb6a8e7ddefc394dcb8aabc17991e40';
const expectedFonts = ['drpg-arial.bold', 'drpg-impact.bold', 'drpg-verdana.bold', 'drpg-verdana.normal'];

export function stripAnimationFonts(): Plugin {
	return {
		name: 'dinolegado:strip-animation-fonts',
		enforce: 'pre',
		transform(code, id) {
			const path = id.replaceAll('\\', '/').split('?', 1)[0];
			if (!path.endsWith(modulePath)) return;
			const packagePath = path.slice(0, -'/src/gfx/references.js'.length) + '/package.json';
			const digest = createHash('sha256').update(code).digest('hex');
			if (JSON.parse(readFileSync(packagePath, 'utf8')).version !== version || digest !== sourceSha256) {
				this.error('El módulo de animaciones cambió. Revisar LIC-FONT-FIX-01 antes de compilar.');
			}
			const ast = this.parse(code);
			for (const statement of ast.body) {
				if (statement.type !== 'ExportNamedDeclaration' || statement.declaration?.type !== 'VariableDeclaration') continue;
				for (const variable of statement.declaration.declarations) {
					if (variable.id.type !== 'Identifier' || variable.id.name !== 'ref' || variable.init?.type !== 'ObjectExpression') continue;
					for (const property of variable.init.properties) {
						if (property.type !== 'Property' || property.key.type !== 'Identifier' || property.key.name !== 'fonts' || property.value.type !== 'ObjectExpression') continue;
						const keys = property.value.properties.flatMap(family => {
							if (family.type !== 'Property' || family.key.type !== 'Literal' || typeof family.key.value !== 'string' || family.value.type !== 'ObjectExpression') return ['invalid'];
							const familyName = family.key.value;
							return family.value.properties.map(weight => {
								if (weight.type !== 'Property' || weight.key.type !== 'Identifier') return 'invalid';
								return `${familyName}.${weight.key.name}`;
							});
						}).sort();
						if (keys.join('\n') !== expectedFonts.join('\n')) this.error('Las fuentes incrustadas difieren de LIC-FONT-FIX-01.');
						return { code: code.slice(0, property.value.start) + '{}' + code.slice(property.value.end), map: null };
					}
				}
			}
			this.error('No se encontró ref.fonts en el módulo de animaciones fijado.');
		}
	};
}
