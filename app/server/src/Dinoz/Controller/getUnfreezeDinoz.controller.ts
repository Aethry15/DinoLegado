import { Dinoz, DinozState, Prisma } from '../../../../prisma/index.js';

/** What the thaw has to write now, if anything: most of the time the Dinoz just waits. */
export function pendingUnfreezeUpdate(dinoz: Pick<Dinoz, 'state' | 'stateTimer'>) {
	if (dinoz.state !== DinozState.unfreezing || !dinoz.stateTimer) return null;
	// Legacy timers were set to request time + 24h, on the correct UTC date.
	const deadline = new Date(dinoz.stateTimer.getTime());
	deadline.setUTCHours(0, 0, 0, 0);
	if (deadline.getTime() <= Date.now()) return { state: null, stateTimer: null };
	return deadline.getTime() === dinoz.stateTimer.getTime() ? null : { stateTimer: deadline };
}

export async function applyUnfreezeIfNeeded(tx: Prisma.TransactionClient, dinozId: number) {
	const dinoz = await tx.dinoz.findUnique({
		where: { id: dinozId },
		select: {
			id: true,
			state: true,
			stateTimer: true
		}
	});

	if (!dinoz) {
		return null;
	}

	const data = pendingUnfreezeUpdate(dinoz);
	if (!data) {
		return dinoz;
	}

	await tx.dinoz.updateMany({
		where: { id: dinoz.id, state: DinozState.unfreezing, stateTimer: dinoz.stateTimer },
		data
	});
	return tx.dinoz.findUnique({
		where: { id: dinoz.id },
		select: { id: true, state: true, stateTimer: true }
	});
}
