import { getItemMaxQuantity } from '../../Inventory/Service/getAllItemsData.service.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { prisma } from '../../prisma.js';

const box = Item.BOX_LEGENDARY;
export async function centenaryAvailable(userId: string) {
	const [row] = await prisma.$queryRaw<
		{ available: boolean }[]
	>`SELECT EXISTS (SELECT 1 FROM "HundredAccountsGift" WHERE "userId"=${userId}::uuid AND "claimedAt" IS NULL) AS available`;
	return row.available;
}

class InventoryFull extends Error {}
export async function claimCentenary(userId: string) {
	try {
		return await prisma.$transaction(async tx => {
			const claimed =
				await tx.$executeRaw`UPDATE "HundredAccountsGift" SET "claimedAt"=now() WHERE "userId"=${userId}::uuid AND "claimedAt" IS NULL`;
			if (!claimed) return { status: 'unavailable' };
			const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { shopKeeper: true } });
			for (const [itemId, quantity] of [
				[box, 1],
				[Item.POTION_IRMA, 100]
			] as const) {
				const limit = getItemMaxQuantity({ ...user, rewards: [] }, itemList[itemId]);
				const added =
					await tx.$executeRaw`INSERT INTO "user_items" ("userId","itemId",quantity) VALUES (${userId}::uuid,${itemId},${quantity})
 ON CONFLICT ("itemId","userId") DO UPDATE SET quantity="user_items".quantity+EXCLUDED.quantity
 WHERE "user_items".quantity + EXCLUDED.quantity <= ${limit}`;
				if (!added) throw new InventoryFull();
			}
			return { status: 'claimed' };
		});
	} catch (error) {
		if (error instanceof InventoryFull) return { status: 'full' };
		throw error;
	}
}
