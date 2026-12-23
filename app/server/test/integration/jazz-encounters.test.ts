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
		seen.add(
			['wistiti', 'cocodrino', 'mosquito', 'pacifica']
				.map(name => names.filter(other => other === name).length)
				.join('-')
		);
	}
	return [...seen].sort();
}

const WISTITIS = ['3-0-0-0', '4-0-0-0'];
const CROCODILE = ['0-1-1-0', '0-1-2-0'];
const PLANT = '0-0-0-1';

describe('Encuentros de la Isla de Jazz', () => {
	it.each([[[12]], [[67]], [[70]], [[80]]])(
		'en la jungla sale la planta, una manada de Wistitis o el Cocodrino con sus mosquitos: nivel %j',
		async levels => {
			expect(await encounters(PlaceEnum.JJUNGL, levels)).toEqual([PLANT, ...CROCODILE, ...WISTITIS]);
		}
	);

	it('ante un equipo, la planta viene con otra o con uno de los grupos enteros', async () => {
		const seen = await encounters(PlaceEnum.JJUNGL, [70, 70]);
		expect(seen).toContain(CROCODILE[0]);
		expect(seen).toContain('0-0-0-2');
	});

	it('en la Fuente Cantante solo sale la planta', async () => {
		expect(await encounters(PlaceEnum.JFOUNT, [70])).toEqual([PLANT]);
		expect(await encounters(PlaceEnum.JFOUNT, [70, 70])).toEqual(['0-0-0-2']);
	});

	it('en la caverna solo hay manadas de Wistitis', async () => {
		expect(await encounters(PlaceEnum.JCAVER, [70])).toEqual(WISTITIS);
	});

	it('en el pantano sale el mosquito o una manada de Wistitis', async () => {
		expect(await encounters(PlaceEnum.JMARAI, [70])).toEqual(['0-0-1-0', ...WISTITIS]);
	});
});
