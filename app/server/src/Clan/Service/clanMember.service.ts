import { clanMemberOnlineSince } from '@dinorpg/core/models/clan/memberPresence.js';
import { ClanHistoryType } from '@dinorpg/core/models/enums/ClanHistoryType.js';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { FastifyReply, FastifyRequest } from 'fastify';

import { getActiveGameEvents } from '../../GameEvent/Service/gameEvent.service.js';
import { prisma } from '../../prisma.js';
import { isLeader } from '../Controller/isLeader.controller.js';
import { isMember } from '../Controller/isMember.controller.js';
import { memberHasRight } from '../Controller/memberHasRight.controller.js';
import {
	clanIdParamSchema,
	clanMemberIdSchema,
	clanMemberOfficerBodySchema,
	updateClanMemberRequestBodySchema
} from '../Schema/clan.schema.js';
import { assertClanMembershipOpen } from './clanChampionship.service.js';
import { clanChampionshipTotals } from './clanChampionshipTotals.service.js';

export async function getMemberHasRight(req: FastifyRequest, reply: FastifyReply) {
	try {
		const { clanId, right } = req.params as { clanId: number; right: ClanMemberRight };
		return reply.send(await memberHasRight(req.user.id, clanId, right));
	} catch (err) {
		return reply.status(400).send({ error: 'Invalid request' });
	}
}

export async function getClanMember(req: FastifyRequest, reply: FastifyReply) {
	const { clanId, memberId } = clanIdParamSchema.merge(clanMemberIdSchema).parse(req.params);

	if (!(await isMember(req.user.id, clanId))) {
		throw new ExpectedError('Access denied');
	}

	const member = await prisma.clanMember.findUnique({
		where: { id: memberId },
		select: {
			id: true,
			clanId: true,
			nickname: true,
			rights: true,
			officer: true,
			user: {
				select: {
					name: true,
					id: true
				}
			}
		}
	});

	if (!member || member.clanId !== clanId) {
		throw new ExpectedError('Member not found');
	}

	const { clanId: _clanId, ...response } = member;
	return reply.send(response);
}

export async function updateClanMember(req: FastifyRequest, reply: FastifyReply) {
	const params = clanIdParamSchema.parse(req.params);
	const body = updateClanMemberRequestBodySchema.parse(req.body);

	if (!(await memberHasRight(req.user.id, params.clanId, ClanMemberRight.MEMBER_EDIT))) {
		throw new ExpectedError('Permission denied');
	}

	const target = await prisma.clanMember.findUnique({
		where: { id: body.clanMember.id },
		select: { clanId: true, userId: true, rights: true, officer: true, clan: { select: { leaderId: true } } }
	});
	if (!target || target.clanId !== params.clanId) {
		throw new ExpectedError('Member not found');
	}

	const actorIsLeader = target.clan.leaderId === req.user.id;
	const targetIsLeader = target.clan.leaderId === target.userId;
	// Only the leader may touch the leader or an officer.
	if (!actorIsLeader && (targetIsLeader || target.officer)) {
		throw new ExpectedError('Permission denied');
	}

	// The leader and the officers always hold every right, and nobody but the leader can change their own.
	let rights: string[] = body.clanMember.rights;
	if (targetIsLeader || target.officer) {
		rights = Object.values(ClanMemberRight);
	} else if (target.userId === req.user.id) {
		rights = target.rights;
	}

	await prisma.clanMember.update({
		where: { id: body.clanMember.id },
		data: {
			nickname: body.clanMember.nickname,
			rights
		}
	});
	return reply.send({ success: true });
}

/** Names a member officer, or takes the post away. Only the leader may do it. */
export async function setClanMemberOfficer(req: FastifyRequest, reply: FastifyReply) {
	const { clanId, memberId } = clanIdParamSchema.merge(clanMemberIdSchema).parse(req.params);
	const { officer } = clanMemberOfficerBodySchema.parse(req.body);

	await prisma.$transaction(async tx => {
		// A leader transfer updates the same clan row before changing its members.
		const [clan] = await tx.$queryRaw<{ leaderId: string }[]>`
			SELECT "leaderId" FROM "Clan" WHERE "id" = ${clanId} FOR UPDATE`;
		if (clan?.leaderId !== req.user.id) throw new ExpectedError('Permission denied');

		const target = await tx.clanMember.findUnique({
			where: { id: memberId, clanId },
			select: { userId: true, officer: true, user: { select: { name: true } } }
		});
		if (!target) throw new ExpectedError('Member not found');
		if (target.userId === req.user.id) throw new ExpectedError('The leader cannot be an officer');
		if (target.officer === officer) return;

		await tx.clanMember.update({
			where: { id: memberId, clanId },
			data: {
				officer,
				rights: officer ? Object.values(ClanMemberRight) : []
			}
		});
		await tx.clanHistory.create({
			data: {
				clanId,
				authorId: req.user.id,
				type: officer ? ClanHistoryType.OFFICER_APPOINTED : ClanHistoryType.OFFICER_REMOVED,
				authorMessage: target.user.name
			}
		});
	});

	return reply.send({ success: true, officer });
}

export async function excludeClanMember(req: FastifyRequest, reply: FastifyReply) {
	const { clanId, memberId } = clanIdParamSchema.merge(clanMemberIdSchema).parse(req.params);

	if (!(await memberHasRight(req.user.id, clanId, ClanMemberRight.MEMBER_EXCLUDE))) {
		throw new ExpectedError('Permission denied');
	}

	const member = await prisma.clanMember.findUnique({
		where: { id: memberId },
		select: {
			clanId: true,
			userId: true,
			officer: true,
			user: { select: { name: true } },
			clan: { select: { leaderId: true } }
		}
	});

	if (!member || member.clanId !== clanId) {
		throw new ExpectedError('Member not found');
	}

	if (member.clan.leaderId === member.userId) {
		throw new ExpectedError('Cannot exclude the leader');
	}

	// Officers answer only to the leader.
	if (member.officer && member.clan.leaderId !== req.user.id) {
		throw new ExpectedError('Permission denied');
	}

	await prisma.$transaction(async tx => {
		await assertClanMembershipOpen(clanId, tx);
		const removed = await tx.clanMember.deleteMany({
			where: { id: memberId, clanId }
		});
		// Un doble clic manda dos expulsiones a la vez: la segunda ya no tiene nada que hacer.
		if (removed.count === 0) return;
		await tx.user.update({
			where: { id: member.userId },
			data: { clanId: null }
		});
		await tx.clanHistory.create({
			data: {
				clanId: clanId,
				authorId: req.user.id,
				type: ClanHistoryType.PLAYER_EXCLUSION,
				authorMessage: member.user.name
			}
		});
	});

	return reply.send({ success: true });
}

export async function leaveClanSelf(req: FastifyRequest, reply: FastifyReply) {
	const userId = req.user.id;

	const member = await prisma.clanMember.findUnique({
		where: { userId: userId },
		select: {
			id: true,
			clanId: true,
			clan: { select: { leaderId: true } }
		}
	});

	if (!member) {
		throw new ExpectedError('You are not in a clan');
	}

	if (member.clan.leaderId === userId) {
		throw new ExpectedError('Leader cannot leave');
	}

	await prisma.$transaction(async tx => {
		await assertClanMembershipOpen(member.clanId, tx);
		await tx.clanMember.delete({
			where: { id: member.id }
		});
		await tx.user.update({
			where: { id: userId },
			data: { clanId: null }
		});
		await tx.clanHistory.create({
			data: {
				clanId: member.clanId,
				authorId: userId,
				type: ClanHistoryType.PLAYER_LEAVE,
				authorMessage: req.user.name
			}
		});
	});

	return reply.send({ success: true });
}

export async function getClanMembersList(req: FastifyRequest, reply: FastifyReply) {
	const params = clanIdParamSchema.parse(req.params);
	const activeEvents = getActiveGameEvents();
	const currentEventId = activeEvents.length > 0 ? activeEvents[0].event : undefined;

	const membersList = await prisma.clanMember.findMany({
		where: {
			clanId: params.clanId
		},
		select: {
			id: true,
			nickname: true,
			rights: true,
			officer: true,
			donation: true,
			userId: true,
			user: {
				select: {
					id: true,
					name: true,
					leaderOf: {
						select: {
							id: true
						}
					},
					lastLogin: true,
					userEventTrackings: currentEventId
						? {
								where: { eventId: currentEventId },
								select: { total: true, daily: true }
							}
						: false
				}
			},
			clan: {
				select: {
					id: true
				}
			}
		},
		orderBy: {
			id: 'asc'
		}
	});

	// Only the clan's own members get to see who is connected.
	if (!membersList.some(member => member.userId === req.user.id)) {
		return reply.send(membersList);
	}

	// Every authenticated request refreshes its session's lastSeenAt; a logout revokes it.
	const onlineSessions = await prisma.accountSession.findMany({
		where: {
			userId: { in: membersList.map(member => member.userId) },
			revokedAt: null,
			lastSeenAt: { gte: clanMemberOnlineSince(new Date()) }
		},
		select: { userId: true },
		distinct: ['userId']
	});
	const onlineUserIds = new Set(onlineSessions.map(session => session.userId));

	const totals = await clanChampionshipTotals(params.clanId, new Date());

	return reply.send(
		membersList.map(member => ({
			...member,
			online: onlineUserIds.has(member.userId),
			...(totals ? { championship: totals.get(member.userId) ?? { dealt: 0, lost: 0 } } : {})
		}))
	);
}

export async function updateClanLeader(req: FastifyRequest, reply: FastifyReply) {
	const { clanId, id } = req.params as { clanId: number; id: string };
	const userId = id;

	if (!(await isLeader(req.user.id, clanId))) {
		throw new ExpectedError('Permission denied');
	}

	const futureLeader = await prisma.clanMember.findUnique({ where: { userId }, select: { clanId: true } });
	if (!futureLeader || futureLeader.clanId !== clanId || userId === req.user.id) {
		throw new ExpectedError('Member not found');
	}

	const newLeader = await prisma.$transaction(async tx => {
		await tx.clan.update({
			where: {
				id: clanId
			},
			data: {
				leaderId: userId
			}
		});

		await tx.clanMember.update({
			where: {
				userId: req.user.id
			},
			data: {
				rights: [],
				officer: false
			}
		});

		await tx.clanMember.update({
			where: {
				userId: userId
			},
			data: {
				rights: Object.values(ClanMemberRight),
				officer: false
			}
		});

		await tx.clanHistory.create({
			data: {
				clanId: clanId,
				authorId: userId,
				type: ClanHistoryType.NEW_LEADER,
				authorMessage: req.user.name
			}
		});
	});
	return reply.send(newLeader);
}
