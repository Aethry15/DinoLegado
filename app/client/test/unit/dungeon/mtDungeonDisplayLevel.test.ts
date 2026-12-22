import { mcuzcoDungeon } from '@dinorpg/core/models/dungeon/definitions/mcuzco.js';
import { decodeMtDungeon } from '@dinorpg/core/models/dungeon/dungeon.codec.js';
import { MT_DUNGEON_MAPS_ENCODED } from '@dinorpg/core/models/dungeon/dungeon.mtData.js';
import { expect, it } from 'vitest';

import { mtDungeonDisplayLevel } from '../../../src/components/dungeon/mtDungeonDisplayLevel.js';

it('numbers all twelve Cuzcús floors continuously across the original maps', () => {
	const floors = mcuzcoDungeon.maps.flatMap(file => {
		const mapId = file.replace(/\.xml$/, '');
		const { levels } = decodeMtDungeon(MT_DUNGEON_MAPS_ENCODED[file]).structure;
		return levels.map((_, level) => mtDungeonDisplayLevel(mapId, level));
	});
	expect(floors).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

it.each(['mbegin_0', 'mquetz_0', 'stepp_1', 'stepp_2', 'labo_0', 'katak_0'])('keeps local numbering in %s', mapId => {
	expect(mtDungeonDisplayLevel(mapId, 0)).toBe(1);
});
