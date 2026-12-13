import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteClanPage, updateClanPage } from '../../src/Clan/Service/clanPage.service.js';

const mocks = vi.hoisted(() => ({
	memberHasRight: vi.fn(),
	findFirst: vi.fn(),
	update: vi.fn(),
	deleteMany: vi.fn()
}));

vi.mock('../../src/prisma.js', () => ({
	prisma: {
		clanPage: { findFirst: mocks.findFirst, update: mocks.update, deleteMany: mocks.deleteMany }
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
