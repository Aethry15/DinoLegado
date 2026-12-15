import { beforeEach, describe, expect, it, vi } from 'vitest';

import { assertMessagingAccess } from '../../src/Messaging/Controller/messaging.access.js';
import { createThreadBodySchema } from '../../src/Messaging/Schema/messaging.schema.js';

const db = vi.hoisted(() => ({
	userRewards: { findFirst: vi.fn() },
	user: { findUnique: vi.fn() }
}));
vi.mock('../../src/prisma.js', () => ({ prisma: db }));

describe('private messaging with postal stamps', () => {
	beforeEach(() => {
		db.user.findUnique.mockResolvedValue({ mutedUntil: null });
		db.userRewards.findFirst.mockResolvedValue({ id: 1 });
	});

	it('checks the stamps of the authenticated player', async () => {
		await expect(assertMessagingAccess('sender')).resolves.toBeUndefined();
		expect(db.userRewards.findFirst).toHaveBeenCalledWith(
			expect.objectContaining({ where: { userId: 'sender', rewardId: 12 } })
		);
	});

	it('denies access without stamps', async () => {
		db.userRewards.findFirst.mockResolvedValue(null);
		await expect(assertMessagingAccess('sender')).rejects.toThrow();
	});

	it('honours a mute even with stamps', async () => {
		db.user.findUnique.mockResolvedValue({ mutedUntil: new Date(Date.now() + 60_000) });
		await expect(assertMessagingAccess('sender')).rejects.toThrow();
	});

	it('accepts a message without a subject but requires text and a recipient', () => {
		const body = { participantIds: ['11223344-5566-4788-9876-012345678901'], message: 'Hola' };
		expect(createThreadBodySchema.safeParse(body).success).toBe(true);
		expect(createThreadBodySchema.safeParse({ ...body, participantIds: [] }).success).toBe(false);
		expect(createThreadBodySchema.safeParse({ ...body, message: '  ' }).success).toBe(false);
	});
});
