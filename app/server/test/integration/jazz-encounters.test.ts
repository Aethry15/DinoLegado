import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeAll, describe, expect, it } from 'vitest';

import { generateMonsterList } from '../../src/Fight/Service/fight.service.js';
import { cleanDatabase } from '../helpers/database.js';

beforeAll(() => cleanDatabase());

/** What comes out in many encounters of a team in that place. */
async function encounters(placeId: PlaceEnum, levels: number[]) {
	const team = levels.map((level, i) => ({ id: i + 1, level, placeId }));
	const seen = new Set<string>();
	for (let i = 0; i < 60; i++) {
		const names = (await generateMonsterList(team, placeId)).map(({ name }) => name);
		seen.add(['wistiti', 'cocodrino', 'mosquito'].map(name => names.filter(other => other === name).length).join('-'));
	}
	return [...seen].sort();
}

const WISTITIS = ['3-0-0', '4-0-0'];
const CROCODILE = ['0-1-1', '0-1-2'];

describe('Encuentros de la Isla de Jazz', () => {
	it.each([[[12]], [[67]], [[70]], [[80]], [[70, 70]]])(
		'en la jungla sale una manada de Wistitis o el Cocodrino con sus mosquitos: nivel %j',
		async levels => {
			expect(await encounters(PlaceEnum.JJUNGL, levels)).toEqual([...CROCODILE, ...WISTITIS]);
		}
	);

	it('en la caverna solo hay manadas de Wistitis', async () => {
		expect(await encounters(PlaceEnum.JCAVER, [70])).toEqual(WISTITIS);
	});

	it('en el pantano sale el mosquito o una manada de Wistitis', async () => {
		expect(await encounters(PlaceEnum.JMARAI, [70])).toEqual(['0-0-1', ...WISTITIS]);
	});
});
