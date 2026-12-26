import { Prisma } from '../../../../prisma/index.js';
import { prisma } from '../../prisma.js';
import { lockAccount } from './accountSession.service.js';

// Clamp to the last UTC day of the destination month (e.g. August 31 -> February 28/29).
export function nextNicknameChange(changedAt: Date | null): Date | null {
	if (!changedAt) return null;
	const next = new Date(changedAt);
	next.setUTCMonth(next.getUTCMonth() + 7, 0);
	next.setUTCDate(Math.min(changedAt.getUTCDate(), next.getUTCDate()));
	return next;
}

// Serialize a claim with other renames and admission requests, even across API processes.
export async function lockNickname(tx: Prisma.TransactionClient, name: string) {
	await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(lower(btrim(${name})), 21821))`;
}

export async function nicknameTaken(tx: Prisma.TransactionClient, name: string, exceptId?: string) {
	const [row] = await tx.$queryRaw<{ taken: boolean }[]>`
		SELECT EXISTS (
			SELECT FROM "User" WHERE lower(btrim(name)) = lower(btrim(${name}))
			${exceptId ? Prisma.sql`AND id <> ${exceptId}::uuid` : Prisma.empty}
		) AS taken`;
	return row.taken;
}

export async function changeNickname(userId: string, name: string) {
	try {
		return await prisma.$transaction(async tx => {
			if (!(await lockAccount(tx, userId))) return { code: 'unavailable' } as const;
			const current = await tx.user.findUniqueOrThrow({
				where: { id: userId },
				select: { name: true, nicknameChangedAt: true }
			});
			if (current.name === name) return { code: 'unchanged' } as const;
			const availableAt = nextNicknameChange(current.nicknameChangedAt);
			await lockNickname(tx, name);
			const now = new Date();
			if (availableAt && now < availableAt) return { code: 'cooldown', availableAt } as const;
			if (await nicknameTaken(tx, name, userId)) return { code: 'taken' } as const;
			const [reservation] = await tx.$queryRaw<{ active: boolean }[]>`
				SELECT EXISTS (
					SELECT FROM "BetaAdmissionRequest" WHERE "consumedAt" IS NULL AND "expiresAt" > ${now}
						AND lower(btrim(name)) = lower(${name})
				) AS active`;
			if (reservation.active) return { code: 'taken' } as const;
			await tx.user.update({
				where: { id: userId },
				data: { name, nicknameChangedAt: now },
				select: { id: true }
			});
			return { code: 'changed', name, availableAt: nextNicknameChange(now) } as const;
		});
	} catch (error) {
		if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
			return { code: 'taken' } as const;
		throw error;
	}
}
