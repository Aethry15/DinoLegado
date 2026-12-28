import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import sharp from 'sharp';
import { encodeClanContent, validClanContent } from '@dinorpg/core/models/clan/pageDocument.js';
import { isMember } from '../../src/Clan/Controller/isMember.controller.js';
import {
	getClanPage,
	validateGuidePhotos,
	deleteClanPage,
	updateClanPage
} from '../../src/Clan/Service/clanPage.service.js';

const mocks = vi.hoisted(() => ({
	memberHasRight: vi.fn(),
	findUnique: vi.fn(),
	findFirst: vi.fn(),
	update: vi.fn(),
	deleteMany: vi.fn()
}));

vi.mock('../../src/prisma.js', () => ({
	prisma: {
		clanPage: {
			findUnique: mocks.findUnique,
			findFirst: mocks.findFirst,
			update: mocks.update,
			deleteMany: mocks.deleteMany
		}
	}
}));
vi.mock('../../src/Clan/Controller/memberHasRight.controller.js', () => ({
	memberHasRight: mocks.memberHasRight
}));
vi.mock('../../src/Clan/Controller/isMember.controller.js', () => ({ isMember: vi.fn() }));

type UpdateRequest = Parameters<typeof updateClanPage>[0];
type DeleteRequest = Parameters<typeof deleteClanPage>[0];

const body = { name: 'Reglas', content: 'Texto', isPublic: true };

function updateRequest(params: Record<string, string>) {
	return { user: { id: 'manager' }, params, body } as unknown as UpdateRequest;
}

function deleteRequest(params: Record<string, string>) {
	return { user: { id: 'manager' }, params } as unknown as DeleteRequest;
}

function reply() {
	return { send: vi.fn((value: unknown) => value) } as unknown as Parameters<typeof updateClanPage>[1];
}

describe('clan pages can only be managed inside their own clan', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.memberHasRight.mockResolvedValue(true);
	});

	it('updates a page of the clan without moving it to another clan', async () => {
		mocks.findFirst.mockResolvedValue({ id: 7, home: false });
		mocks.update.mockResolvedValue({ id: 7, clanId: 2, ...body });

		await updateClanPage(updateRequest({ clanId: '2', pageId: '7' }), reply());

		expect(mocks.memberHasRight).toHaveBeenCalledWith('manager', 2, ClanMemberRight.PAGE_MANAGE);
		expect(mocks.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 7, clanId: 2 } }));
		expect(mocks.update).toHaveBeenCalledWith({
			where: { id: 7, clanId: 2 },
			data: { name: body.name, content: body.content, public: body.isPublic }
		});
	});

	it('refuses to update a page that belongs to another clan', async () => {
		mocks.findFirst.mockResolvedValue(null);

		await expect(updateClanPage(updateRequest({ clanId: '2', pageId: '99' }), reply())).rejects.toThrow(
			'Page not found'
		);
		expect(mocks.update).not.toHaveBeenCalled();
	});

	it('refuses to update without PAGE_MANAGE before looking at the page', async () => {
		mocks.memberHasRight.mockResolvedValue(false);

		await expect(updateClanPage(updateRequest({ clanId: '2', pageId: '7' }), reply())).rejects.toThrow(
			'Permission denied'
		);
		expect(mocks.findFirst).not.toHaveBeenCalled();
		expect(mocks.update).not.toHaveBeenCalled();
	});

	it('rejects invalid route parameters', async () => {
		await expect(updateClanPage(updateRequest({ clanId: '2', pageId: 'NaN' }), reply())).rejects.toThrow();
		await expect(deleteClanPage(deleteRequest({ clanId: '-1', pageId: '7' }), reply())).rejects.toThrow();
		expect(mocks.memberHasRight).not.toHaveBeenCalled();
		expect(mocks.update).not.toHaveBeenCalled();
		expect(mocks.deleteMany).not.toHaveBeenCalled();
	});

	it('deletes a secondary page of the clan', async () => {
		mocks.findFirst.mockResolvedValue({ id: 7, home: false });
		mocks.deleteMany.mockResolvedValue({ count: 1 });

		await deleteClanPage(deleteRequest({ clanId: '2', pageId: '7' }), reply());

		expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { id: 7, clanId: 2, home: false } });
	});

	it('refuses to delete a page that belongs to another clan', async () => {
		mocks.findFirst.mockResolvedValue(null);

		await expect(deleteClanPage(deleteRequest({ clanId: '2', pageId: '99' }), reply())).rejects.toThrow(
			'Page not found'
		);
		expect(mocks.deleteMany).not.toHaveBeenCalled();
	});

	it('refuses to delete the home page', async () => {
		mocks.findFirst.mockResolvedValue({ id: 3, home: true });

		await expect(deleteClanPage(deleteRequest({ clanId: '2', pageId: '3' }), reply())).rejects.toThrow(
			'Cannot delete home page'
		);
		expect(mocks.deleteMany).not.toHaveBeenCalled();
	});
});

describe('illustrated guides', () => {
	const guide = (photo: string, n = 1) =>
		encodeClanContent([
			{ runs: [{ text: '', icon: '3:fire' }, ...Array.from({ length: n }, () => ({ text: '', photo }))] }
		]);
	it('allows ten images, rejects eleven, foreign URLs and malformed images', async () => {
		const data = await sharp({ create: { width: 60, height: 50, channels: 3, background: 'red' } })
			.webp()
			.toBuffer();
		const photo = 'data:image/webp;base64,' + data.toString('base64');
		expect(validClanContent(guide(photo, 10))).toBe(true);
		await expect(validateGuidePhotos(guide(photo, 10))).resolves.toBeUndefined();
		expect(validClanContent(guide(photo, 11))).toBe(false);
		expect(validClanContent(guide('https://example.org/x'))).toBe(false);
		expect(validClanContent(guide('data:image/svg+xml;base64,AA=='))).toBe(false);
		await expect(validateGuidePhotos(guide('data:image/webp;base64,AA=='))).rejects.toThrow();
	});
	it('denies a non-member access to private images', async () => {
		mocks.findUnique.mockResolvedValue({
			id: 1,
			clanId: 1,
			public: false,
			content: guide('data:image/jpeg;base64,AA==')
		});
		vi.mocked(isMember).mockResolvedValue(false);
		const res = reply();
		await expect(getClanPage(deleteRequest({ pageId: '1' }), res)).rejects.toThrow('Access denied');
		expect(res.send).not.toHaveBeenCalled();
	});
});
