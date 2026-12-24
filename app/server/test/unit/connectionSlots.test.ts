import { describe, expect, it } from 'vitest';

import { DATABASE_POOL_SIZE, GAMEPLAY_LOCK_SLOTS, OTHER_TRANSACTION_SLOTS } from '../../src/config/database.js';
import { createSlots, withGameplaySlot, withTransactionSlot } from '../../src/utils/database/connectionSlots.js';

const pause = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms));

/** Counts how many jobs run at the same time. */
function meter() {
	const state = { now: 0, max: 0 };
	const job = async () => {
		state.max = Math.max(state.max, ++state.now);
		await pause();
		state.now--;
	};
	return { state, job };
}

describe('reparto de conexiones', () => {
	it('siempre queda una conexión libre para las consultas sueltas', () => {
		expect(2 * GAMEPLAY_LOCK_SLOTS + OTHER_TRANSACTION_SLOTS).toBeLessThan(DATABASE_POOL_SIZE);
		expect(OTHER_TRANSACTION_SLOTS).toBeGreaterThan(0);
	});

	it('no deja pasar más trabajos de los permitidos y los atiende todos', async () => {
		const slots = createSlots(3);
		const { state, job } = meter();
		await Promise.all(Array.from({ length: 20 }, () => slots(job)));
		expect(state).toEqual({ now: 0, max: 3 });
	});

	it('limita las acciones de cuentas distintas y las demás transacciones', async () => {
		const actions = meter();
		const others = meter();
		await Promise.all([
			...Array.from({ length: 20 }, (_, i) => withGameplaySlot(`cuenta-${i}`, actions.job)),
			...Array.from({ length: 20 }, () => withTransactionSlot(others.job))
		]);
		expect(actions.state.max).toBe(GAMEPLAY_LOCK_SLOTS);
		expect(others.state.max).toBe(OTHER_TRANSACTION_SLOTS);
	});

	it('las acciones de una misma cuenta van de una en una y en orden', async () => {
		const { state, job } = meter();
		const order: number[] = [];
		await Promise.all(
			Array.from({ length: 8 }, (_, i) =>
				withGameplaySlot('misma', async () => {
					order.push(i);
					await job();
				})
			)
		);
		expect(state.max).toBe(1);
		expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
	});

	it('una cuenta que insiste no ocupa el turno de las demás', async () => {
		const done: string[] = [];
		const spam = Array.from({ length: 30 }, () => withGameplaySlot('insistente', () => pause()));
		const other = withGameplaySlot('otra', async () => void done.push('otra'));
		void Promise.all(spam).then(() => done.push('insistente'));
		await other;
		expect(done).toEqual(['otra']);
		await Promise.all(spam);
	});

	it('una acción puede abrir sus propias transacciones aunque no queden turnos', async () => {
		const results = await Promise.all(
			Array.from({ length: 12 }, (_, i) =>
				withGameplaySlot(`doble-${i}`, () => withTransactionSlot(() => withTransactionSlot(async () => i)))
			)
		);
		expect(results).toHaveLength(12);
	});

	it('un fallo devuelve el turno', async () => {
		const fail = () => Promise.reject(new Error('fallo'));
		const tries = Array.from({ length: 12 }, (_, i) => withGameplaySlot(i % 2 ? 'a' : 'b', fail));
		expect((await Promise.allSettled(tries)).every(result => result.status === 'rejected')).toBe(true);
		await expect(withGameplaySlot('a', async () => 'bien')).resolves.toBe('bien');
	});
});
