import { expect, it, vi } from 'vitest';
import DojoTest from '../../src/components/dojo/DojoTest.vue';

vi.mock('../../src/store/dinozStore.js', () => ({
	dinozStore: () => ({
		getDinozList: [null, 'resting', 'frozen', 'sacrificed', 'selling', 'unfreezing'].map((state, id) => ({
			state,
			id,
			level: id + 1
		}))
	})
}));
vi.mock('../../src/services/index.js', () => ({
	UserService: {
		getPublicProfile: async () => ({
			dinoz: [
				{ id: 7, isFrozen: false, isDojoActive: true },
				{ id: 8, isFrozen: true, isDojoActive: false },
				{ id: 9, isFrozen: false, isDojoActive: false }
			]
		})
	}
}));
vi.mock('../../src/fight/transpileFight.js', () => ({}));
vi.mock('../../src/components/dojo/SelectDinoz.vue', () => ({ default: {} }));
vi.mock('../../src/components/dojo/FightRecap.vue', () => ({ default: {} }));
vi.mock('../../src/components/fight/FightHeader.vue', () => ({ default: {} }));

it('filters training rosters for the owner, self-match and clan mate', async () => {
	const vm = {
		userStore: { id: 'me', getClanId: null },
		myDinoz: [] as { id: number }[],
		opponentDinoz: [] as { id: number }[]
	};
	await DojoTest.mounted!.call(vm as never);
	expect(vm.myDinoz.map(d => d.id)).toEqual([1, 0]);
	await DojoTest.methods!.selectPlayer.call(vm as never, 'me');
	expect(vm.opponentDinoz.map(d => d.id)).toEqual([1, 0]);
	await DojoTest.methods!.selectPlayer.call(vm as never, 'friend');
	expect(vm.opponentDinoz.map(d => d.id)).toEqual([7]);
});
