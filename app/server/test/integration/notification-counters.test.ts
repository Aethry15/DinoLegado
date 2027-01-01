import type { ThreadsBasic } from '@dinorpg/core/models/messaging/threadBasic.js';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Prisma } from '../../../prisma/index.js';
import { getThreads } from '../../src/Messaging/Controller/read.controller.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { MESSAGING_UNLOCK_REWARD_ID } from '../../src/utils/messaging/constants.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

/*
 * The badges used to load both lists to show how long they are. Now the database counts them, so here each number
 * is compared with the list it stands for, which the windows still load.
 */
const MINUTE = 60_000;
const lastMessageAt = new Date('2026-12-31T17:00:00.123Z');
const inMinutes = (minutes: number, from = new Date()) => new Date(from.getTime() + minutes * MINUTE);

let server: FastifyInstance;
let ana: { id: string; cookie: string };
let bruno: { id: string; cookie: string };

async function createPlayer() {
	const { id } = await createTestUser({ withTutorial: false });
	await prisma.userRewards.create({ data: { userId: id, rewardId: MESSAGING_UNLOCK_REWARD_ID } });
	return { id, cookie: await createFixturePlayerSession(id) };
}

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
	ana = await createPlayer();
	bruno = await createPlayer();
});

afterAll(() => server.close());

const request = (url: string, cookie?: string) =>
	server.inject({ method: 'GET', url, headers: cookie ? { cookie } : {} });

async function get<T>(cookie: string, url: string): Promise<T> {
	const response = await request(url, cookie);
	expect(response.statusCode, response.body).toBe(200);
	return response.json<T>();
}

const getCounters = (cookie: string) =>
	get<{ notifications: number; unreadThreads: number }>(cookie, '/api/notifications/counters');
const countUnread = (threads: { hasUnread: boolean }[]) => threads.filter(thread => thread.hasUnread).length;

/** What the badges showed when they loaded the lists. */
async function countLists(cookie: string) {
	const notifications = await get<unknown[]>(cookie, '/api/notifications/');
	const threads = await get<ThreadsBasic[]>(cookie, '/api/messaging/threads');
	return { notifications: notifications.length, unreadThreads: countUnread(threads) };
}

type Message = Partial<Prisma.MessageUncheckedCreateWithoutConversationInput>;
type Participation = Partial<Prisma.ParticipantUncheckedCreateWithoutConversationInput>;

/** A thread between Ana and Bruno. Of its messages only what matters here is given: who wrote them and when. */
const createThread = (messages: Message[], participation: Participation = {}) =>
	prisma.conversation.create({
		data: {
			participants: {
				create: [
					{ userId: ana.id, userNameSnapshot: 'Ana', ...participation },
					{ userId: bruno.id, userNameSnapshot: 'Bruno' }
				]
			},
			messages: {
				create: messages.map(message => ({ content: '', senderNameSnapshot: '', createdAt: lastMessageAt, ...message }))
			}
		}
	});

const notify = (userId: string, amount: number) =>
	prisma.notification.createMany({ data: Array.from({ length: amount }, () => ({ userId, type: 'newReward' })) });

describe('numbers of the badges', () => {
	it('count a thread as unread exactly when the list does', async () => {
		const earlier = { createdAt: inMinutes(-5, lastMessageAt) };
		const deleted = { deletedAt: lastMessageAt };
		const endings: Record<string, Message[]> = {
			'from Bruno': [{ senderId: ana.id, ...earlier }, { senderId: bruno.id }],
			'from a deleted account': [{ senderId: ana.id, ...earlier }, { senderId: null }],
			'from Bruno, and a later one deleted': [
				{ senderId: bruno.id, ...earlier },
				{ senderId: ana.id, ...deleted }
			],
			'from Ana': [{ senderId: bruno.id, ...earlier }, { senderId: ana.id }],
			'from Ana, and a later one deleted': [
				{ senderId: ana.id, ...earlier },
				{ senderId: bruno.id, ...deleted }
			],
			'all deleted': [{ senderId: bruno.id, ...deleted }],
			'no messages': []
		};
		const readings: Record<string, Date | null> = {
			'never read': null,
			'read before them': inMinutes(-9, lastMessageAt),
			'read between them': inMinutes(-1, lastMessageAt),
			'read with the last one': lastMessageAt,
			'read later': inMinutes(1, lastMessageAt)
		};
		const participations: Record<string, Participation> = {
			'': {},
			', muted': { isMuted: true },
			', archived': { isArchived: true },
			', left': { leftAt: lastMessageAt }
		};

		const unread: string[] = [];
		for (const [ending, messages] of Object.entries(endings))
			for (const [reading, lastReadAt] of Object.entries(readings))
				for (const [state, participation] of Object.entries(participations)) {
					const { id } = await createThread(messages, { lastReadAt, ...participation });
					const situation = `${ending}, ${reading}${state}`;
					const { unreadThreads } = await getCounters(ana.cookie);
					expect(unreadThreads, situation).toBe(countUnread(await getThreads(ana.id)));
					if (unreadThreads) unread.push(situation);
					await prisma.conversation.delete({ where: { id } });
				}

		// Muting a thread does not hide that there is something new in it; archiving or leaving it does.
		expect(unread).toEqual(
			[
				'from Bruno, never read',
				'from Bruno, read before them',
				'from Bruno, read between them',
				'from a deleted account, never read',
				'from a deleted account, read before them',
				'from a deleted account, read between them',
				'from Bruno, and a later one deleted, never read',
				'from Bruno, and a later one deleted, read before them'
			].flatMap(situation => [situation, `${situation}, muted`])
		);
	});

	it('are those of each player', async () => {
		const unread = [{ senderId: bruno.id }];
		await createThread(unread);
		await createThread(unread, { isMuted: true });
		await createThread(unread, { isArchived: true });
		await createThread([{ senderId: ana.id }]);
		await notify(ana.id, 12);
		await notify(bruno.id, 3);

		expect(await getCounters(ana.cookie)).toEqual({ notifications: 12, unreadThreads: 2 });
		expect(await getCounters(bruno.cookie)).toEqual({ notifications: 3, unreadThreads: 1 });
		for (const { cookie } of [ana, bruno]) expect(await getCounters(cookie)).toEqual(await countLists(cookie));
		expect((await request('/api/notifications/counters')).statusCode).toBe(401);
	});

	it('follow what the player reads and deletes', async () => {
		const { id } = await createThread([{ senderId: bruno.id }]);
		await notify(ana.id, 2);
		expect(await getCounters(ana.cookie)).toEqual({ notifications: 2, unreadThreads: 1 });

		await get(ana.cookie, `/api/messaging/threads/${id}`);
		const [{ id: notificationId }] = await get<{ id: string }[]>(ana.cookie, '/api/notifications/');
		const url = `/api/notifications/${notificationId}`;
		const response = await server.inject({ method: 'DELETE', url, headers: { cookie: ana.cookie } });
		expect(response.statusCode, response.body).toBe(200);

		expect(await getCounters(ana.cookie)).toEqual({ notifications: 1, unreadThreads: 0 });
		expect(await getCounters(ana.cookie)).toEqual(await countLists(ana.cookie));
	});

	it('leave the messages out for whoever cannot open them', async () => {
		await createThread([{ senderId: bruno.id }]);
		await notify(ana.id, 1);
		const readable = { notifications: 1, unreadThreads: 1 };
		const unreadable = { notifications: 1, unreadThreads: 0 };
		const mute = (mutedUntil: Date) => prisma.user.update({ where: { id: ana.id }, data: { mutedUntil } });
		const listStatus = async () => (await request('/api/messaging/threads', ana.cookie)).statusCode;

		await mute(inMinutes(1));
		expect(await getCounters(ana.cookie)).toEqual(unreadable);
		expect(await listStatus()).not.toBe(200);
		await mute(inMinutes(-1));
		expect(await getCounters(ana.cookie)).toEqual(readable);
		expect(await listStatus()).toBe(200);

		await prisma.userRewards.deleteMany({ where: { userId: ana.id } });
		expect(await getCounters(ana.cookie)).toEqual(unreadable);
		expect(await listStatus()).not.toBe(200);
	});

	it('cost the database the same however long the lists are', async () => {
		const countQueries = async () => {
			await getCounters(ana.cookie);
			const query = vi.spyOn(pg.Client.prototype, 'query');
			const counters = await getCounters(ana.cookie);
			const queries = query.mock.calls.length;
			query.mockRestore();
			return { counters, queries };
		};
		const add = async (amount: number, senderId: string) => {
			for (let i = 0; i < amount; i++) await createThread([{ senderId }]);
			await notify(ana.id, amount);
		};

		// All but one belong to the session, as in any other request.
		expect(await countQueries()).toEqual({ counters: { notifications: 0, unreadThreads: 0 }, queries: 8 });
		await add(20, ana.id);
		expect(await countQueries()).toEqual({ counters: { notifications: 20, unreadThreads: 0 }, queries: 8 });
		// Only with something new is it worth asking whether the player may read it.
		await add(1, bruno.id);
		expect(await countQueries()).toEqual({ counters: { notifications: 21, unreadThreads: 1 }, queries: 10 });
		await add(20, bruno.id);
		expect(await countQueries()).toEqual({ counters: { notifications: 41, unreadThreads: 21 }, queries: 10 });
	});
});
