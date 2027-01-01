/** The image on a clan's home page, uploaded and read back the way the clan page does it. */
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
afterAll(() => server.close());
beforeEach(cleanDatabase);

const gif = (width: number, height: number, frames: number) =>
	sharp(Buffer.concat(Array.from({ length: frames }, (_, i) => Buffer.alloc(width * height * 3, i % 2 ? 255 : 0))), {
		raw: { width, height: height * frames, channels: 3, pageHeight: height }
	})
		.gif({ loop: 0, delay: Array(frames).fill(80) })
		.toBuffer();

async function clanOf(rights: ClanMemberRight[]) {
	const leader = await createTestUser();
	const member = await createTestUser();
	const clan = await prisma.clan.create({ data: { name: 'Clan de la portada', leaderId: leader.id } });
	await prisma.clanMember.create({ data: { clanId: clan.id, userId: member.id, rights } });
	const headers = { cookie: await createFixturePlayerSession(member.id) };
	const upload = (file: Buffer) => {
		const boundary = 'portada';
		const head = `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="a.gif"\r\nContent-Type: image/gif\r\n\r\n`;
		return server.inject({
			method: 'PUT',
			url: `/api/clan/${clan.id}/edit/home-image`,
			headers: { ...headers, 'content-type': `multipart/form-data; boundary=${boundary}` },
			payload: Buffer.concat([Buffer.from(head), file, Buffer.from(`\r\n--${boundary}--\r\n`)])
		});
	};
	return { shown: () => server.inject(`/api/clan/${clan.id}/home-image`), upload };
}

it('keeps an animated gif moving, and the previous image when a new one is refused', async () => {
	const { upload, shown } = await clanOf([ClanMemberRight.PAGE_MANAGE]);

	expect((await upload(await gif(60, 40, 4))).statusCode).toBe(200);
	const image = await shown();
	expect([image.statusCode, image.headers['content-type']]).toEqual([200, 'image/webp']);
	expect(await sharp(image.rawPayload).metadata()).toMatchObject({ format: 'webp', pages: 4, delay: [80, 80, 80, 80] });

	const refused = await upload(await gif(8, 8, 121));
	expect(refused.statusCode).toBe(400);
	expect(refused.body).toContain('clan.homeImage.animationTooBig');
	expect((await shown()).rawPayload.equals(image.rawPayload)).toBe(true);
});

it('only lets in who can manage the pages', async () => {
	const { upload, shown } = await clanOf([]);
	expect((await upload(await gif(60, 40, 2))).statusCode).toBe(400);
	expect((await shown()).statusCode).toBe(404);
});
