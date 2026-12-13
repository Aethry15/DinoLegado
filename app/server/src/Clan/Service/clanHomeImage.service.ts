import {
	CLAN_HOME_IMAGE_MAX_BYTES,
	CLAN_HOME_IMAGE_MAX_HEIGHT,
	CLAN_HOME_IMAGE_MAX_WIDTH
} from '@dinorpg/core/models/clan/constants.js';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { FastifyReply, FastifyRequest } from 'fastify';
import sharp from 'sharp';

import { prisma } from '../../prisma.js';
import { memberHasRight } from '../Controller/memberHasRight.controller.js';
import { clanIdParamSchema } from '../Schema/clan.schema.js';

const MAX_INPUT_PIXELS = 16_000_000;

/** The real type of an upload, read from its first bytes; the name and type the browser sends are not trusted. */
export function detectClanImageType(input: Buffer): 'png' | 'jpeg' | 'webp' | 'gif' | null {
	if (input.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
	if (input.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpeg';
	if (input.toString('ascii', 0, 4) === 'RIFF' && input.toString('ascii', 8, 12) === 'WEBP') return 'webp';
	const gif = input.toString('ascii', 0, 6);
	if (gif === 'GIF87a' || gif === 'GIF89a') return 'gif';
	return null;
}

/**
 * Turns an upload into the WebP the clan page shows, or null when it is not a usable png, jpg, webp or gif.
 * Only the first frame of an animation is kept, and the picture is scaled down to fit the page.
 */
export async function normalizeClanHomeImage(input: Buffer): Promise<Buffer | null> {
	if (input.length === 0 || input.length > CLAN_HOME_IMAGE_MAX_BYTES) return null;
	const type = detectClanImageType(input);
	if (!type) return null;

	try {
		const image = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error', pages: 1 });
		const metadata = await image.metadata();
		// sharp must read the same format as the signature: a png renamed to gif, or a file that only starts like one, is refused.
		if (metadata.format !== type || !metadata.width || !metadata.height) return null;
		if (metadata.width * metadata.height > MAX_INPUT_PIXELS) return null;

		const output = await image
			.rotate()
			.resize({
				width: CLAN_HOME_IMAGE_MAX_WIDTH,
				height: CLAN_HOME_IMAGE_MAX_HEIGHT,
				fit: 'inside',
				withoutEnlargement: true
			})
			.webp({ quality: 80 })
			.toBuffer();
		return output.length <= CLAN_HOME_IMAGE_MAX_BYTES ? output : null;
	} catch {
		return null;
	}
}

export async function getClanHomeImage(req: FastifyRequest, reply: FastifyReply) {
	const { clanId } = clanIdParamSchema.parse(req.params);
	const clan = await prisma.clan.findUnique({ where: { id: clanId }, select: { homeImage: true } });
	if (!clan?.homeImage) {
		return reply.status(404).send({ error: 'Image not found' });
	}
	return reply
		.type('image/webp')
		.header('X-Content-Type-Options', 'nosniff')
		.header('Content-Security-Policy', "default-src 'none'")
		.header('Cache-Control', 'public, max-age=86400')
		.send(Buffer.from(clan.homeImage));
}

export async function updateClanHomeImage(req: FastifyRequest, reply: FastifyReply) {
	const { clanId } = clanIdParamSchema.parse(req.params);
	if (!(await memberHasRight(req.user.id, clanId, ClanMemberRight.PAGE_MANAGE))) {
		throw new ExpectedError('Permission denied');
	}
	if (!req.isMultipart()) {
		throw new ExpectedError('clan.homeImage.invalid');
	}

	const part = await req.file({ limits: { files: 1, parts: 1, fileSize: CLAN_HOME_IMAGE_MAX_BYTES } });
	if (!part) {
		throw new ExpectedError('clan.homeImage.invalid');
	}
	let input: Buffer;
	try {
		input = await part.toBuffer();
	} catch {
		// @fastify/multipart throws once the file goes past the size limit.
		throw new ExpectedError('clan.homeImage.tooLarge');
	}
	if (part.file.truncated) {
		throw new ExpectedError('clan.homeImage.tooLarge');
	}

	const image = await normalizeClanHomeImage(input);
	if (!image) {
		throw new ExpectedError('clan.homeImage.invalid');
	}

	const updated = await prisma.clan.update({
		where: { id: clanId },
		data: { homeImage: new Uint8Array(image), homeImageUpdatedAt: new Date() },
		select: { homeImageUpdatedAt: true }
	});
	return reply.send({ homeImageUpdatedAt: updated.homeImageUpdatedAt });
}

export async function deleteClanHomeImage(req: FastifyRequest, reply: FastifyReply) {
	const { clanId } = clanIdParamSchema.parse(req.params);
	if (!(await memberHasRight(req.user.id, clanId, ClanMemberRight.PAGE_MANAGE))) {
		throw new ExpectedError('Permission denied');
	}
	await prisma.clan.update({
		where: { id: clanId },
		data: { homeImage: null, homeImageUpdatedAt: null }
	});
	return reply.send({ homeImageUpdatedAt: null });
}
