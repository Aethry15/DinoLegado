import { randomInt } from 'node:crypto';

import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';

import { prisma } from '../../prisma.js';

export function pickItinerantPlace(current: number, draw: (max: number) => number = randomInt) {
	const destinations = Object.values(placeListv2).filter(p => p.itinerant === true);
	if (!destinations.length) throw new Error('No itinerant merchant destinations');
	const here = destinations.find(p => p.placeId === current);
	if (!here) return destinations[draw(destinations.length)];
	const others = destinations.filter(p => p.placeId !== current);
	if (!others.length || draw(100) === 0) return here;
	return others[draw(others.length)];
}

export async function itinerantMerchantMoveJob(log: { info: (message: string) => void }, now = new Date()) {
	if (now.getUTCDay() !== 1) return;
	const week = now.toISOString().slice(0, 10);
	const result = await prisma.$transaction(async tx => {
		// The marker and the destination commit together. Concurrent retries cannot reroll the draw.
		const key = 'itinerant-last-monday';
		await tx.secret.createMany({ data: [{ key, value: '' }], skipDuplicates: true });
		const claim = await tx.secret.updateMany({ where: { key, value: { lt: week } }, data: { value: week } });
		if (!claim.count) return;
		const current = await tx.secret.findUniqueOrThrow({ where: { key: 'itinerant' } });
		const place = pickItinerantPlace(Number(current.value));
		await tx.secret.update({ where: { key: 'itinerant' }, data: { value: String(place.placeId) } });
		return { from: current.value, to: place.placeId };
	});
	if (result) log.info(`[itinerant] ${week} #${result.from} -> #${result.to}`);
}
