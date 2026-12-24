import { Action } from '@dinorpg/core/models/dinoz/dinozActions.js';
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DinozService } from '../../src/services/dinoz.service.js';
import { dinozStore } from '../../src/store/dinozStore.js';

const fiche = (goal: object | null, over: object = {}) =>
	({
		id: 7,
		followers: [],
		actions: [{ name: Action.MISSION }, { name: Action.FIGHT }],
		currentMission: { key: 'fish', progression: 2, tracking: 0, currentGoalIndex: 2, currentGoal: goal },
		...over
	}) as unknown as DinozFiche;
const at = { type: 'AT', place: PlaceEnum.DINOVILLE, hidden: false };
const talk = { type: 'TALK', place: PlaceEnum.DINOVILLE };

describe('misiones al día en el almacén de Dinoz', () => {
	beforeEach(() => setActivePinia(createPinia()));

	it('quita la misión en cuanto el servidor confirma que terminó', () => {
		const store = dinozStore();
		store.setDinozList([fiche(talk)]);
		store.settleMissionStep(7, true);
		expect(store.getDinoz(7)?.currentMission).toBeNull();
	});

	it('si solo terminó un paso conserva la misión sin el objetivo viejo', () => {
		const store = dinozStore();
		store.setDinozList([fiche(talk)]);
		store.settleMissionStep(7, false);
		expect(store.getDinoz(7)?.currentMission).toMatchObject({ key: 'fish', currentGoal: null });
	});

	it('al llegar retira el objetivo de lugar cumplido y los botones del lugar anterior', () => {
		const store = dinozStore();
		store.setDinozList([fiche(at)]);
		store.settleMissionOnArrival(7, [PlaceEnum.DINOVILLE]);
		expect(store.getDinoz(7)?.currentMission?.currentGoal).toBeNull();
		expect(store.getDinoz(7)?.actions?.map(action => action.name)).toEqual([Action.FIGHT]);
	});

	it('al llegar a otro lugar conserva el objetivo pendiente', () => {
		const store = dinozStore();
		store.setDinozList([fiche(at)]);
		store.settleMissionOnArrival(7, [PlaceEnum.PORT_DE_PRECHE]);
		expect(store.getDinoz(7)?.currentMission?.currentGoal).toEqual(at);
	});

	it('ignora una ficha pedida antes de completar y acepta la pedida después', () => {
		const store = dinozStore();
		store.setDinozList([fiche(talk)]);
		const before = store.startFicheRequest();
		store.settleMissionStep(7, true);
		expect(store.receiveFiche(fiche(talk), before)).toBe(false);
		expect(store.getDinoz(7)?.currentMission).toBeNull();
		expect(store.receiveFiche(fiche(at), store.startFicheRequest())).toBe(true);
		expect(store.getDinoz(7)?.currentMission?.currentGoal).toEqual(at);
	});

	it('ignora la respuesta más vieja de dos fichas que llegan cruzadas', () => {
		const store = dinozStore();
		const first = store.startFicheRequest();
		const second = store.startFicheRequest();
		expect(store.receiveFiche(fiche(talk), second)).toBe(true);
		expect(store.receiveFiche(fiche(at), first)).toBe(false);
		expect(store.getDinoz(7)?.currentMission?.currentGoal).toEqual(talk);
	});

	it('un menú pedido antes de completar no devuelve la misión', async () => {
		const store = dinozStore();
		store.setDinozList([fiche(talk)]);
		let answer!: (list: DinozFiche[]) => void;
		vi.spyOn(DinozService, 'getDinozMenu').mockReturnValue(new Promise(resolve => (answer = resolve)));
		const menu = store.refreshDinozMenu(undefined, { force: true });
		store.settleMissionStep(7, true);
		answer([fiche(talk), fiche(at, { id: 8 })]);
		await menu;
		expect(store.getDinoz(7)?.currentMission).toBeNull();
		expect(store.getDinoz(8)?.currentMission?.currentGoal).toEqual(at);
	});
});
