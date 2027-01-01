import { FastifyReply, FastifyRequest } from 'fastify';

import { hasMessagingAccess } from '../../Messaging/Controller/messaging.access.js';
import { countUnreadThreads } from '../../Messaging/Controller/read.controller.js';
import { prisma } from '../../prisma.js';

/** The numbers on the badges. Every open tab asks for them each minute, so they are counted, not loaded. */
export async function getCounters(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;
	const [counters] = await prisma.$queryRaw<[{ notifications: number; unreadThreads: number }]>`
		SELECT
			(SELECT count(*)::int FROM notification WHERE "userId" = ${userId}::uuid) AS notifications,
			(${countUnreadThreads(userId)}) AS "unreadThreads"
	`;

	// With nothing new, the usual case, it makes no difference whether the player may read it.
	if (counters.unreadThreads && !(await hasMessagingAccess(userId))) {
		counters.unreadThreads = 0;
	}

	return reply.send(counters);
}

export async function getUserNotifications(req: FastifyRequest, reply: FastifyReply) {
	try {
		const userId = req.user.id;
		if (!userId) {
			return reply.code(401).send({ message: 'Authentication required' });
		}

		const notifications = await prisma.notification.findMany({
			where: { userId }
		});

		return reply.send(notifications);
	} catch (err) {
		req.log.error(err);
		return reply.code(500).send({ message: 'Internal Server Error' });
	}
}

export async function deleteNotification(req: FastifyRequest, reply: FastifyReply) {
	try {
		const userId = req.user.id;
		if (!userId) {
			return reply.code(401).send({ message: 'Authentication required' });
		}

		const { id } = req.params as { id: string };

		// Verify the notification belongs to this user before deleting
		const notification = await prisma.notification.findFirst({
			where: { id, userId }
		});

		if (!notification) {
			return reply.code(404).send({ message: 'Notification not found' });
		}

		await prisma.notification.delete({
			where: { id }
		});

		return reply.send({ message: 'Notification deleted successfully' });
	} catch (err) {
		req.log.error(err);
		return reply.code(500).send({ message: 'Internal Server Error' });
	}
}

export async function deleteAllNotifications(req: FastifyRequest, reply: FastifyReply) {
	try {
		const userId = req.user.id;
		if (!userId) {
			return reply.code(401).send({ message: 'Authentication required' });
		}

		await prisma.notification.deleteMany({
			where: { userId }
		});

		return reply.send({ message: 'All notifications deleted successfully' });
	} catch (err) {
		req.log.error(err);
		return reply.code(500).send({ message: 'Internal Server Error' });
	}
}
