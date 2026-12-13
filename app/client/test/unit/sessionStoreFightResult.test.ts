import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { sessionStore } from '../../src/store/sessionStore.js';

const baseFight: FightResult = {
	fighters: [],
	history: [],
	result: true,
	goldEarned: 0,
	xpEarned: 0,
	levelUp: false,
	totalHpLost: 0,
	hpLost: [],
	itemsUsed: [],
	place: PlaceEnum.DINOVILLE
};

describe('sessionStore.setFightResult', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	it('no arrastra los textos ni el fondo de un combate de misión al combate siguiente', () => {
		const session = sessionStore();
		session.setFightResult({
			...baseFight,
			source: 'mission',
			background: 'c_porte',
			startText: { type: 'talk', text: 'missions.amazon.gift4.protect.begin', speakerFid: -1 },
			endText: { type: 'message', text: 'missions.amazon.gift4.protect.win' }
		});

		const ordinary: FightResult = { ...baseFight, place: PlaceEnum.CPUITS };
		session.setFightResult(ordinary);

		const stored = session.getFightResult;
		expect(stored?.place).toBe(PlaceEnum.CPUITS);
		expect(stored?.startText).toBeUndefined();
		expect(stored?.endText).toBeUndefined();
		expect(stored?.background).toBeUndefined();
		expect(stored?.source).toBeUndefined();
	});

	it('guarda y limpia el enlace del recibo junto con el combate', () => {
		const session = sessionStore();
		const binding = { userId: 'owner', hash: '#fight-receipt=ordinary:1:abc' };
		session.setFightResult(baseFight, binding);
		expect(session.peekFightReceipt('owner', binding.hash)).toEqual(baseFight);

		session.setFightResult(undefined, binding);
		expect(session.getFightResult).toBeUndefined();
		expect(session.peekFightReceipt('owner', binding.hash)).toBeUndefined();
	});
});
