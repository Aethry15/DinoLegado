import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import DungeonPage from '../../../src/pages/DungeonPage.vue';
import { DinozService } from '../../../src/services/dinoz.service.js';
import { MtDungeonService } from '../../../src/services/mtDungeon.service.js';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('/dungeon/mt/interf_irma.png', () => ({ default: '/dungeon/mt/interf_irma.png' }));
vi.mock('/dungeon/mt/interf_arrow.png', () => ({ default: '/dungeon/mt/interf_arrow.png' }));
vi.mock('/dungeon/mt/interf_stair_up.png', () => ({ default: '/dungeon/mt/interf_stair_up.png' }));
vi.mock('/dungeon/mt/interf_stair_down.png', () => ({ default: '/dungeon/mt/interf_stair_down.png' }));
vi.mock('vue-router', () => ({
	useRoute: () => ({ params: { id: '42' }, query: {} }),
	useRouter: () => ({ push })
}));
vi.mock('../../../src/store/userStore.js', () => ({ userStore: () => ({ id: 'player' }) }));
vi.mock('../../../src/store/sessionStore', () => ({ sessionStore: () => ({ setFightResult: vi.fn() }) }));
vi.mock('../../../src/utils/fightReceiptRecovery.js', () => ({
	rememberFightReceipt: async () => true,
	fightReceiptHash: () => '#receipt'
}));
vi.mock('../../../src/components/dungeon/MtOriginalDungeonCanvas.vue', () => ({ default: { template: '<div />' } }));
vi.mock('../../../src/services/dinoz.service.js', () => ({
	DinozService: { getDinozFiche: vi.fn() }
}));
vi.mock('../../../src/services/mtDungeon.service.js', () => ({
	MtDungeonService: {
		getSession: vi.fn(),
		getView: vi.fn(),
		getEncounter: vi.fn(),
		getIntroduction: vi.fn(),
		getJournal: vi.fn(),
		move: vi.fn(),
		prepareGuardianFight: vi.fn(),
		resolveGuardianFight: vi.fn()
	}
}));

async function mountPendingGuardian() {
	const pending = {
		mapId: 'katak_0',
		position: { x: 4, y: 5, l: 2 },
		revision: 18,
		keyIds: [],
		locked: true,
		suspended: false,
		pending: { kind: 'guardian' },
		boundaryAction: null
	} as const;
	vi.mocked(MtDungeonService.getSession).mockResolvedValue(
		pending as Awaited<ReturnType<typeof MtDungeonService.getSession>>
	);
	vi.mocked(MtDungeonService.getView).mockResolvedValue({
		...pending,
		tower: false,
		scene: { features: [], viewport: { ix: 0, iy: 0 } },
		guardianSprites: []
	} as unknown as Awaited<ReturnType<typeof MtDungeonService.getView>>);
	vi.mocked(MtDungeonService.getEncounter).mockResolvedValue({
		encounter: { kind: 'guardian', status: 'pending', mapId: pending.mapId, revision: pending.revision }
	});
	vi.mocked(MtDungeonService.getIntroduction).mockResolvedValue({
		dungeonId: 'katak',
		name: 'Katakumbas',
		text: '',
		languageUsed: 'es'
	});
	vi.mocked(MtDungeonService.getJournal).mockResolvedValue({ entries: [], languageUsed: 'es' });
	vi.mocked(DinozService.getDinozFiche).mockResolvedValue({
		id: 42,
		name: 'Test',
		display: '',
		life: 100,
		fight: true,
		remaining: 1,
		followers: []
	} as Awaited<ReturnType<typeof DinozService.getDinozFiche>>);
	vi.mocked(MtDungeonService.prepareGuardianFight).mockResolvedValue({ token: 'test-token' });
	vi.mocked(MtDungeonService.resolveGuardianFight).mockResolvedValue(
		{} as Awaited<ReturnType<typeof MtDungeonService.resolveGuardianFight>>
	);
	const wrapper = mount(DungeonPage, {
		global: {
			stubs: ['TitleHeader', 'DZDisclaimer', 'RouterLink'],
			plugins: [
				createI18n({
					legacy: false,
					locale: 'es',
					messages: { es: { dungeon: { fight: 'Combatir', pendingCombat: 'Combate pendiente' } } },
					missingWarn: false,
					fallbackWarn: false
				})
			]
		}
	});
	await flushPromises();
	return wrapper;
}

describe('Returning to Katakumbas with a pending encounter', () => {
	it('shows a fight action while keeping movement locked until the guardian is resolved', async () => {
		const wrapper = await mountPendingGuardian();
		try {
			expect(wrapper.get('[role="dialog"]').text()).toContain('Combate pendiente');
			expect(wrapper.get('.mt-test__original-up').attributes()).toHaveProperty('disabled');
			expect(MtDungeonService.prepareGuardianFight).not.toHaveBeenCalled();
			await wrapper.get('[role="dialog"] button').trigger('click');
			await flushPromises();
			expect(MtDungeonService.prepareGuardianFight).toHaveBeenCalledExactlyOnceWith(42, 18);
			expect(MtDungeonService.resolveGuardianFight).toHaveBeenCalledExactlyOnceWith(42, 'test-token');
			expect(push).toHaveBeenCalledWith(expect.objectContaining({ name: 'FightPage' }));
			expect(MtDungeonService.move).not.toHaveBeenCalled();
		} finally {
			wrapper.unmount();
		}
	});

	it('leaves the fight action available after a failed preparation', async () => {
		const wrapper = await mountPendingGuardian();
		try {
			vi.mocked(MtDungeonService.prepareGuardianFight).mockRejectedValueOnce(new Error('Connection lost'));
			await wrapper.get('[role="dialog"] button').trigger('click');
			await flushPromises();
			expect(MtDungeonService.getSession).toHaveBeenCalledTimes(2);
			expect(MtDungeonService.resolveGuardianFight).not.toHaveBeenCalled();
			await wrapper.get('[role="dialog"] button').trigger('click');
			await flushPromises();
			expect(MtDungeonService.resolveGuardianFight).toHaveBeenCalledExactlyOnceWith(42, 'test-token');
		} finally {
			wrapper.unmount();
		}
	});
});
