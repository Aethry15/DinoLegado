import { describe, expect, it } from 'vitest';

import { GatherType } from '../../src/models/enums/GatherType.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { gatherListV2 } from '../../src/models/gather/gatherListV2.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';

describe('Caushemesh gathers', () => {
	it.each([
		[PlaceEnum.CPORTE, GatherType.SEEK],
		[PlaceEnum.CPUITS, GatherType.CUEILLE3],
		[PlaceEnum.CCRANE, GatherType.HUNT],
		[PlaceEnum.CEXTRA, GatherType.ENERGY1]
	])('place %s offers gather %s', (place, gather) => {
		expect(placeListv2[place].gathers).toEqual([gather]);
	});

	it('half of the Ethereal Well grids hold ethereal spores', () => {
		const spores = gatherListV2[GatherType.CUEILLE3].found.find(
			f => f.reward.kind === 'ingredient' && f.reward.keys.includes('spore_etheral')
		);
		expect(spores?.condition).toContain('random(2)');
		expect(spores?.count).toBe(5);
	});

	it('giant hunters find radioactive rock on Demon Skull Island', () => {
		const rock = gatherListV2[GatherType.HUNT].found.find(
			f => f.reward.kind === 'ingredient' && f.reward.keys.includes('roche_radio_active')
		);
		expect(rock?.condition).toContain('pos(ccrane)');
	});
});
