import { describe, expect, it } from 'vitest';

import { installMonsterFraming, MONSTER_FRAMING_SHIFT } from '../../src/utils/monsterFraming.js';

class FakeMonster {
	applied: object[][] = [];
	type = '';
	init(type: string) {
		this.type = type;
	}
	setBodyTransforms(transforms: object[]) {
		this.applied.push(transforms);
	}
}

describe('monsters drawn cut on one side', () => {
	it('move the ultimate Grizorg so that the cut of its back stays behind the frame', () => {
		installMonsterFraming({ smonster: FakeMonster });
		const grizorg = new FakeMonster();
		grizorg.init('grizo3');
		expect(grizorg.type).toBe('grizo3');
		expect(grizorg.applied).toEqual([[MONSTER_FRAMING_SHIFT.grizo3]]);
	});

	it('leave the other monsters where the package puts them', () => {
		const other = new FakeMonster();
		other.init('grizo2');
		expect(other.applied).toEqual([]);
	});

	it('leave a package without monsters as it is', () => {
		expect(() => installMonsterFraming({})).not.toThrow();
	});
});
