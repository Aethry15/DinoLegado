import { afterEach, describe, expect, it, vi } from 'vitest';

const flags = vi.hoisted(() => ({ isProduction: false }));
vi.mock('../../src/context.js', () => ({
	GLOBAL: {
		config: {
			get isProduction() {
				return flags.isProduction;
			}
		}
	}
}));

async function loadConfig(isProduction: boolean, publicBeta: boolean) {
	vi.resetModules();
	flags.isProduction = isProduction;
	vi.stubEnv('DINOLEGADO_PUBLIC_BETA', publicBeta ? '1' : '0');
	return (await import('../../src/config/game.config.js')).default;
}

afterEach(() => {
	vi.unstubAllEnvs();
	vi.resetModules();
	flags.isProduction = false;
});

describe('MONISL deployment feature', () => {
	it('adds only MONISL to the production feature list', async () => {
		const beta = await loadConfig(true, true);
		const production = await loadConfig(true, false);
		expect(production.world.activeFeatures).toEqual([...beta.world.activeFeatures, 'monisl']);
		expect(production.general).toEqual(beta.general);
		expect(production.dinoz).toEqual(beta.dinoz);
	});
	it('keeps development and both beta environment modes unchanged', async () => {
		for (const [isProduction, publicBeta] of [
			[false, false],
			[true, true],
			[false, true]
		]) {
			const config = await loadConfig(isProduction, publicBeta);
			expect(config.world.activeFeatures).not.toContain('monisl');
		}
	});
});
