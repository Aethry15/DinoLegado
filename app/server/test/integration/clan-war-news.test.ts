import { clanWarSeasonDates } from '@dinorpg/core/models/clan/clanWar.js';
import type { PublicGameConfig } from '@dinorpg/core/models/game/publicGameConfig.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { advanceClanWar, createClanWarSeason } from '../../src/Clan/Service/clanWar.service.js';
import { clanWarEndCopy, clanWarStartCopy, clanWarTeaserCopy } from '../../src/Clan/Service/clanWarNews.service.js';
import gameConfig from '../../src/config/game.config.js';
import { editorialLanguage } from '../../src/News/Schema/officialNews.schema.js';
import { dispatchNewsAlerts } from '../../src/News/Service/newsAlerts.service.js';
import { listOfficialNews, setOfficialNewsLike } from '../../src/News/Service/officialNewsPublic.service.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The first edition: announced 14 days before, two days of truce and 28 days in all. */
const START = new Date('2027-02-01T20:00:00Z');
const { endAt: END } = clanWarSeasonDates(START);
const at = (ms: number) => new Date(START.getTime() + ms);
const published = () =>
	prisma.news.findMany({ select: { slug: true, type: true, publishedAt: true }, orderBy: { id: 'asc' } });
const story = async (type: 'clan_war_teaser' | 'clan_war_start' | 'clan_war_end', lang: 'ES' | 'EN' = 'ES') =>
	(await prisma.newsTranslation.findMany({ where: { lang, news: { type } } }))[0];

/** The admin gives an edition its date, outside the calendar. */
const announce = async (startAt: Date) => {
	const reply = { send: (value: unknown) => value } as unknown as FastifyReply;
	await createClanWarSeason({ body: { startAt: startAt.toISOString() } } as unknown as FastifyRequest, reply);
};

async function createClan(name: string, seasonId: number, mana: number) {
	const { id: leaderId } = await createTestUser({ withTutorial: false });
	const clan = await prisma.clan.create({ data: { name, leaderId, langs: [] } });
	await prisma.clanWarCastle.create({
		data: {
			seasonId,
			clanId: clan.id,
			placeId: 1,
			life: 300,
			maxLife: 300,
			// The news tells whole mana.
			castleMana: mana + 0.5,
			settledAt: END
		}
	});
	return { id: clan.id, leaderId };
}

beforeEach(cleanDatabase);
afterEach(() => vi.useRealTimers());

describe('the teaser of the clan war', () => {
	it('comes out with the announcement, 14 days before, and only once', async () => {
		await advanceClanWar(at(-14 * DAY - 1));
		expect(await published()).toEqual([]);
		const onTime = at(-14 * DAY);
		expect(onTime).toEqual(new Date('2027-01-18T15:00:00-05:00'));
		for (const moment of [onTime, at(-13 * DAY), at(-1)]) await advanceClanWar(moment);
		expect(await published()).toEqual([
			{ slug: expect.stringMatching(/teaser-\d+$/), type: 'clan_war_teaser', publishedAt: onTime }
		]);
		const translations = await prisma.newsTranslation.findMany();
		expect(translations.map(({ lang }) => lang).sort()).toEqual(['DE', 'EN', 'ES', 'FR']);
	});

	it('also announces the edition an admin dates, and moving its date does not repeat it', async () => {
		vi.useFakeTimers({ now: at(-3 * DAY), toFake: ['Date'] });
		await announce(START);
		await announce(at(DAY));
		expect(await published()).toMatchObject([{ type: 'clan_war_teaser', publishedAt: at(-3 * DAY) }]);
		expect(await prisma.clanWarSeason.findMany()).toMatchObject([{ startAt: at(DAY) }]);
	});

	it('hints at something without telling what: neither the war, nor its prizes, nor its date', () => {
		const wars = { ES: /guerra/i, EN: /\bwar\b/i, FR: /guerre/i, DE: /krieg/i };
		for (const lang of editorialLanguage.options) {
			const text = clanWarTeaserCopy(lang).join('\n');
			expect(text, lang).not.toMatch(wars[lang]);
			expect(text, lang).not.toMatch(/man[aá]\b|napodino|\d/i);
			expect(text.match(/^## /gm), lang).toHaveLength(1);
		}
	});
});

describe('the news that opens the war', () => {
	it('comes out at its time, once however many times the job passes, and uses up no number of the news', async () => {
		const season = await prisma.clanWarSeason.create({ data: { startAt: START } });
		await advanceClanWar(at(-1));
		expect(await published()).toEqual([]);
		for (const minutes of [0, 1, 2, 3, 60, 47 * 60]) await advanceClanWar(at(minutes * 60_000));
		expect(await published()).toEqual([
			{ slug: expect.stringMatching(new RegExp(`start-${season.id}$`)), type: 'clan_war_start', publishedAt: START }
		]);
		const [{ id }] = await prisma.news.findMany();
		expect((await prisma.news.create({ data: { slug: 'next', type: 'update' } })).id).toBe(id + 1);
	});

	it('does not come out once the truce is over', async () => {
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		await advanceClanWar(at(2 * DAY));
		expect(await published()).toEqual([]);
	});

	it('tells in every language what the winning clan gets', () => {
		for (const lang of editorialLanguage.options) {
			const [, content] = clanWarStartCopy(lang);
			expect(content.replace(/[.,\s\u00a0\u202f’]/g, ''), lang).toContain('650000');
			expect(content, lang).toMatch(/\b3 \S* ?Napodinos/i);
			expect(content, lang).toContain('325');
		}
	});
});

describe('the news that closes the war', () => {
	it('names the first clans by their mana and those who did the most damage, never how many players there were', async () => {
		const season = await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clans = [];
		for (const [name, mana] of [
			['Bravo', 2_000],
			['Alpha', 12_345],
			['Foxtrot', 1],
			['Charlie', 1_500],
			['Echo', 20],
			['Delta', 300]
		] as const)
			clans.push(await createClan(name, season.id, mana));
		const [bravo, alpha] = clans;
		const war = await prisma.clanWar.create({
			data: {
				seasonId: season.id,
				attackerClanId: bravo.id,
				defenderClanId: alpha.id,
				startAt: at(3 * DAY),
				endAt: at(5 * DAY),
				finishedAt: at(5 * DAY),
				result: 'held'
			}
		});
		const raid = (userId: string | null, damage: number) =>
			prisma.clanWarAssault.create({
				data: {
					warId: war.id,
					side: 'attacker',
					archiveId: crypto.randomUUID(),
					won: damage > 0,
					leader: 'Rex',
					userId,
					attackers: 1,
					defenders: 1,
					damage,
					mana: 0
				}
			});
		for (const [userId, damage] of [
			[bravo.leaderId, 30],
			[alpha.leaderId, 50],
			[bravo.leaderId, 40],
			[clans[2].leaderId, 0],
			[null, 900]
		] as const)
			await raid(userId, damage);
		const name = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).name;

		await advanceClanWar(new Date(END.getTime() + HOUR));
		await advanceClanWar(new Date(END.getTime() + 2 * HOUR));
		expect(await published()).toEqual([
			{ slug: expect.stringMatching(new RegExp(`end-${season.id}$`)), type: 'clan_war_end', publishedAt: END }
		]);
		const { title, content } = await story('clan_war_end');
		expect(title).toBe('¡Alpha gana la guerra de clanes!');
		const list = (heading: string) => content!.split(`## ${heading}\n\n`)[1].split('\n\n')[0].split('\n');
		expect(list('Los clanes con más maná')).toEqual([
			'1. Alpha: 12.345',
			'2. Bravo: 2000',
			'3. Charlie: 1500',
			'4. Delta: 300',
			'5. Echo: 20'
		]);
		expect(list('Los que más daño hicieron a las murallas')).toEqual([
			`1. ${await name(bravo.leaderId)}: 70`,
			`2. ${await name(alpha.leaderId)}: 50`
		]);
		expect((await story('clan_war_end', 'EN')).title).toBe('Alpha wins the clan war!');
	});

	it('leaves the raiders out when there was no damage, and is not written when nobody raised a castle', async () => {
		for (const lang of editorialLanguage.options) {
			const [, content] = clanWarEndCopy(lang, { clans: [{ name: 'Alpha', mana: 7 }], raiders: [] });
			expect(content.match(/^## /gm), lang).toHaveLength(2);
		}
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		await advanceClanWar(END);
		expect((await prisma.clanWarSeason.findFirstOrThrow()).finishedAt).toEqual(END);
		expect(await published()).toEqual([]);
	});
});

describe('on the page', () => {
	const { clanWarEnabled } = gameConfig.world;
	// These two tables of the news are made by hand on the real server: no migration creates them.
	const handMadeTables = {
		game_news_image: '"newsId" integer PRIMARY KEY, image bytea, digest bytea',
		news_alert_delivery: 'campaign text PRIMARY KEY'
	};
	const madeHere: string[] = [];
	let server: FastifyInstance;
	beforeAll(async () => {
		server = await buildServer({ startBackgroundJobs: false });
		await server.ready();
		for (const [table, columns] of Object.entries(handMadeTables)) {
			const [{ exists }] = await prisma.$queryRaw<{ exists: boolean }[]>`
				SELECT to_regclass(${`public.${table}`}) IS NOT NULL AS exists`;
			if (exists) continue;
			await prisma.$executeRawUnsafe(`CREATE TABLE public.${table} (${columns})`);
			madeHere.push(table);
		}
	});
	afterAll(async () => {
		gameConfig.world.clanWarEnabled = clanWarEnabled;
		for (const table of madeHere) await prisma.$executeRawUnsafe(`DROP TABLE public.${table}`);
		await server.close();
	});

	it('shows each one in the official news, above the one before, with its alert and its likes', async () => {
		const { id: userId } = await createTestUser();
		const start = new Date(Date.now() - 1_000);
		const season = await prisma.clanWarSeason.create({ data: { startAt: at(-60 * DAY), finishedAt: at(-30 * DAY) } });
		const old = clanWarSeasonDates(season.startAt).endAt;
		vi.useFakeTimers({ now: new Date(start.getTime() - DAY), toFake: ['Date'] });
		await announce(start);
		vi.useRealTimers();
		expect(old < start).toBe(true);
		expect(await listOfficialNews(1, 'ES', [])).toMatchObject([
			{ type: 'clan_war_teaser', category: 'event', title: 'Hogueras en las colinas', thumbnail: null }
		]);
		expect(await dispatchNewsAlerts([])).toBe(1);
		await advanceClanWar();
		const [opening, teaser] = await listOfficialNews(1, 'ES', []);
		expect([opening.type, teaser.type]).toEqual(['clan_war_start', 'clan_war_teaser']);
		expect(await dispatchNewsAlerts([])).toBe(1);
		for (const { id } of [opening, teaser])
			expect(await setOfficialNewsLike(id, userId, true, [])).toMatchObject({ likes: 1 });
	});

	it('tells everyone, visitors too, when the announced war starts, until its news is out', async () => {
		const startAt = async () => {
			const response = await server.inject({ method: 'GET', url: '/api/config' });
			expect(response.statusCode, response.body).toBe(200);
			return response.json<PublicGameConfig>().clanWarStartAt;
		};
		gameConfig.world.clanWarEnabled = true;
		expect(await startAt()).toBeNull();
		const season = await prisma.clanWarSeason.create({ data: { startAt: new Date(Date.now() + DAY) } });
		expect(await startAt()).toBe(season.startAt.toISOString());
		gameConfig.world.clanWarEnabled = false;
		expect(await startAt()).toBeNull();
		gameConfig.world.clanWarEnabled = true;
		// It is time, and the job has not passed yet.
		const started = new Date(Date.now() - 1);
		await prisma.clanWarSeason.updateMany({ data: { startAt: started } });
		expect(await startAt()).toBe(started.toISOString());
		await advanceClanWar();
		expect(await startAt()).toBeNull();
		// A server that was off for the whole truce does not announce it late.
		await prisma.news.deleteMany();
		await prisma.clanWarSeason.updateMany({ data: { startAt: new Date(Date.now() - 2 * DAY) } });
		expect(await startAt()).toBeNull();
	});
});
