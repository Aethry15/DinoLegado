import { parseClanDocument } from '@dinorpg/core/models/clan/pageDocument.js';
import sharp from 'sharp';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { FastifyReply, FastifyRequest } from 'fastify';

import { prisma } from '../../prisma.js';
import { isMember } from '../Controller/isMember.controller.js';
import { memberHasRight } from '../Controller/memberHasRight.controller.js';
import {
	clanIdParamSchema,
	createClanPageSchema,
	pageIdParamSchema,
	updateClanPageSchema
} from '../Schema/clan.schema.js';

// Images stay in the permission-checked page document, with no public asset URL.
export async function validateGuidePhotos(content: string) {
	const blocks = parseClanDocument(content);
	if (!blocks) return;
	for (const block of blocks)
		for (const { photo } of block.runs) {
			if (!photo) continue;
			try {
				const input = Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64');
				const image = sharp(input, { limitInputPixels: 1440000, failOn: 'warning' });
				const meta = await image.metadata();
				if (
					!['webp', 'jpeg'].includes(meta.format) ||
					!photo.startsWith('data:image/' + meta.format + ';') ||
					(meta.pages ?? 1) !== 1 ||
					meta.width > 1200 ||
					meta.height > 1200
				)
					throw new Error();
				await image.raw().toBuffer();
			} catch {
				throw new ExpectedError('Invalid guide image');
			}
		}
}

export async function getClanPage(req: FastifyRequest, reply: FastifyReply) {
	const params = pageIdParamSchema.parse(req.params);
	const page = await prisma.clanPage.findUnique({
		where: { id: params.pageId },
		select: {
			id: true,
			home: true,
			public: true,
			name: true,
			content: true,
			clanId: true
		}
	});
	if (!page) {
		throw new ExpectedError('Page not found');
	}
	if (!page.public) {
		if (!(await isMember(req.user.id, page.clanId))) {
			throw new ExpectedError('Access denied');
		}
	}
	reply.header('Cache-Control', 'private, no-store');
	return reply.send(page);
}

export async function createClanPage(req: FastifyRequest, reply: FastifyReply) {
	const body = createClanPageSchema.parse(req.body);

	if (!(await memberHasRight(req.user.id, body.clanId, ClanMemberRight.PAGE_MANAGE))) {
		throw new ExpectedError('Permission denied');
	}
	await validateGuidePhotos(body.content);
	const newPage = await prisma.clanPage.create({
		data: {
			name: body.name,
			home: false,
			content: body.content,
			public: body.isPublic,
			clanId: body.clanId
		}
	});
	return reply.send(newPage);
}

const clanPageParamsSchema = clanIdParamSchema.merge(pageIdParamSchema);

/**
 * Loads a page only if it belongs to the given clan, so that a member with
 * PAGE_MANAGE in one clan cannot reach the pages of another clan.
 */
async function findClanOwnedPage(clanId: number, pageId: number) {
	const page = await prisma.clanPage.findFirst({
		where: { id: pageId, clanId: clanId },
		select: { id: true, home: true }
	});
	if (!page) {
		throw new ExpectedError('Page not found');
	}
	return page;
}

export async function updateClanPage(req: FastifyRequest, reply: FastifyReply) {
	const { clanId, pageId } = clanPageParamsSchema.parse(req.params);
	const body = updateClanPageSchema.parse(req.body);

	if (!(await memberHasRight(req.user.id, clanId, ClanMemberRight.PAGE_MANAGE))) {
		throw new ExpectedError('Permission denied');
	}
	await findClanOwnedPage(clanId, pageId);

	await validateGuidePhotos(body.content);
	const updatedPage = await prisma.clanPage.update({
		where: { id: pageId, clanId: clanId },
		data: {
			name: body.name,
			content: body.content,
			public: body.isPublic
		}
	});
	return reply.send(updatedPage);
}

export async function deleteClanPage(req: FastifyRequest, reply: FastifyReply) {
	const { clanId, pageId } = clanPageParamsSchema.parse(req.params);

	if (!(await memberHasRight(req.user.id, clanId, ClanMemberRight.PAGE_MANAGE))) {
		throw new ExpectedError('Permission denied');
	}
	const page = await findClanOwnedPage(clanId, pageId);
	if (page.home) {
		throw new ExpectedError('Cannot delete home page');
	}

	await prisma.clanPage.deleteMany({
		where: { id: pageId, clanId: clanId, home: false }
	});
	return reply.send({ success: true });
}

export async function getClanPages(req: FastifyRequest, reply: FastifyReply) {
	const { clanId } = clanIdParamSchema.parse(req.params);

	const isUserMember = await isMember(req.user.id, clanId);

	const pages = await prisma.clanPage.findMany({
		select: { id: true, clanId: true, public: true, home: true, name: true },
		where: {
			clanId: clanId,
			...(isUserMember ? {} : { public: true })
		},
		orderBy: {
			id: 'asc'
		}
	});

	return reply.send(pages);
}
