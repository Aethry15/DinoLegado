import { Prisma } from '../../../../prisma/index.js';
import { prisma } from '../../prisma.js';
import { withGameplaySlot } from './connectionSlots.js';

type GameplayLockTransaction = Pick<Prisma.TransactionClient, '$executeRaw'>;

const transactionLocks = new WeakMap<object, Map<string, Promise<unknown>>>();

/** Acquire the same account lock using an already-open transaction. */
export async function lockUserGameplayTransaction(tx: GameplayLockTransaction, userId: string): Promise<void> {
	const lockKey = `gameplay:${userId}`;
	let locks = transactionLocks.get(tx);
	if (!locks) {
		locks = new Map();
		transactionLocks.set(tx, locks);
	}
	const existingLock = locks.get(lockKey);
	if (existingLock) {
		await existingLock;
		return;
	}

	const acquisition = tx.$executeRaw`
		SELECT pg_advisory_xact_lock(
			hashtextextended(
				${lockKey},
				0::bigint
			)
		)
	`;
	locks.set(lockKey, acquisition);
	try {
		await acquisition;
	} catch (error) {
		locks.delete(lockKey);
		if (locks.size === 0) transactionLocks.delete(tx);
		throw error;
	}
}

/**
 * A clash with another transaction found while committing arrives as a raw driver error. Give it the code Prisma
 * uses for the rest of them, so the callers that retry on P2034 also retry this one.
 */
function toRetryableConflict(error: unknown): unknown {
	const cause = error instanceof Error && error.name === 'DriverAdapterError' ? error.cause : undefined;
	if (!cause || typeof cause !== 'object' || !('kind' in cause) || cause.kind !== 'TransactionWriteConflict')
		return error;
	return new Prisma.PrismaClientKnownRequestError('Transaction write conflict', {
		code: 'P2034',
		clientVersion: Prisma.prismaVersion.client
	});
}

/** Start a transaction, acquire the account lock, and pass that same client to the operation. */
export async function withUserGameplayTransaction<T>(
	userId: string,
	callback: (tx: Prisma.TransactionClient) => Promise<T>,
	options?: { isolationLevel?: Prisma.TransactionIsolationLevel }
): Promise<T> {
	try {
		return await withGameplaySlot(userId, () =>
			prisma.$transaction(
				async tx => {
					await lockUserGameplayTransaction(tx, userId);
					return callback(tx);
				},
				{
					maxWait: 5_000,
					timeout: 30_000,
					...options
				}
			)
		);
	} catch (error) {
		throw toRetryableConflict(error);
	}
}

export async function withUserGameplayLock<T>(userId: string, callback: () => Promise<T>): Promise<T> {
	return withGameplaySlot(userId, () =>
		prisma.$transaction(
			async tx => {
				await lockUserGameplayTransaction(tx, userId);
				return callback();
			},
			{
				maxWait: 5_000,
				timeout: 30_000
			}
		)
	);
}
