import { DinozState, Prisma } from '../../../../prisma/index.js';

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

	if (dinoz.state !== DinozState.unfreezing) {
		return dinoz;
	}

	if (!dinoz.stateTimer) {
		return dinoz;
	}

	// Legacy timers were set to request time + 24h, on the correct UTC date.
	const deadline = new Date(dinoz.stateTimer.getTime());
	deadline.setUTCHours(0, 0, 0, 0);
	const ready = deadline.getTime() <= Date.now();
	if (!ready && deadline.getTime() === dinoz.stateTimer.getTime()) {
		return dinoz;
	}

	await tx.dinoz.updateMany({
		where: { id: dinoz.id, state: DinozState.unfreezing, stateTimer: dinoz.stateTimer },
		data: ready ? { state: null, stateTimer: null } : { stateTimer: deadline }
	});
	return tx.dinoz.findUnique({
		where: { id: dinoz.id },
		select: { id: true, state: true, stateTimer: true }
	});
}
