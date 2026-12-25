import { Item } from '@dinorpg/core/models/items/itemList.js';
import { describe, expect, it, vi } from 'vitest';

import { setDinozName } from '../../src/Dinoz/Service/setDinozName.service.js';
import { useItemUnlocked } from '../../src/Inventory/Service/useItem.service.js';

const db = vi.hoisted(() => ({ findUnique: vi.fn(), update: vi.fn(), removeItem: vi.fn() }));
vi.mock('../../src/prisma.js', () => ({ prisma: { dinoz: db } }));
vi.mock('../../src/Inventory/Controller/removeItem.controller.js', () => ({ removeItem: db.removeItem }));
vi.mock('../../src/Clan/Service/championshipOccupation.js', () => ({ assertFreeForWorld: vi.fn() }));
vi.mock('../../src/Stats/stats.service.js', () => ({ incrementUserStat: vi.fn() }));
vi.mock('../../src/Tutorial/Controller/tutorial.controller.js', () => ({ handleTutorialEvent: vi.fn() }));

describe('Amnesic rice', () => {
	it.each([
		{ level: 1, experience: 100 },
		{ level: 1, experience: 0 },
		{ level: 30, experience: 387 }
	])('allows one rename and resets $experience XP at level $level', async ({ level, experience }) => {
		const user = { id: 'owner', items: [{ itemId: Item.AMNESIC_RICE, quantity: 1 }] };
		const initial = {
			id: 12,
			user,
			name: 'Before',
			canRename: false,
			level,
			experience,
			life: 32,
			order: 14,
			nbrUpLightning: 4,
			nextUpElementId: 3,
			seed: 'unchanged',
			skills: [{ skillId: 42 }]
		};
		const dino = structuredClone(initial);
		db.findUnique.mockResolvedValue(dino);
		db.update.mockImplementation(async ({ data }) => Object.assign(dino, data));
		const reply = { send: vi.fn() } as never;
		const result = await useItemUnlocked(
			{ user, params: { dinozId: '12', itemId: String(Item.AMNESIC_RICE) } } as never,
			reply
		);
		expect(result.effects).toMatchObject([{ effect: 'rice', value: 'amnesic_rice', quantity: 1 }]);
		expect(db.removeItem).toHaveBeenCalledExactlyOnceWith(user.id, Item.AMNESIC_RICE, 1);
		expect(dino).toEqual({ ...initial, experience: 0, name: '?', canRename: true });
		const rename = { user, params: { id: '12' }, body: { name: 'After' } } as never;
		const tooLong = { user, params: { id: '12' }, body: { name: '1234567890123' } } as never;
		await expect(setDinozName(tooLong, reply)).rejects.toThrow('OnlyLettersAndNumbers');
		expect(dino).toEqual({ ...initial, experience: 0, name: '?', canRename: true });
		await setDinozName(rename, reply);
		expect(dino).toEqual({ ...initial, experience: 0, name: 'After' });
		await expect(setDinozName(rename, reply)).rejects.toThrow("Can't update dinoz name");
		expect(db.update).toHaveBeenCalledTimes(2);
	});
});
