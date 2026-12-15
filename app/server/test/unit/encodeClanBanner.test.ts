import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { encodeClanBanner } from '../../src/Clan/Service/encodeClanBanner.js';

function gif(frames: number) {
	return sharp(Buffer.concat(Array.from({ length: frames }, (_, i) => Buffer.alloc(32 * 16 * 3, i % 2 ? 255 : 0))), {
		raw: { width: 32, height: 16 * frames, channels: 3, pageHeight: 16 }
	})
		.gif({ loop: 0, delay: Array.from({ length: frames }, (_, i) => (i % 2 ? 90 : 70)) })
		.toBuffer();
}

describe('clan banner', () => {
	it('keeps distinct frames, timing and loop on the displayed banner', async () => {
		const output = await encodeClanBanner(await gif(2));
		expect(output!.length).toBeLessThanOrEqual(300 * 1024);
		const image = sharp(output!, { animated: true });
		expect(await image.metadata()).toMatchObject({
			format: 'webp',
			pages: 2,
			loop: 0,
			delay: [70, 90],
			width: 448,
			pageHeight: 100
		});
		const pixels = await image.removeAlpha().raw().toBuffer();
		expect(pixels[0]).toBeLessThan(10);
		expect(pixels[448 * 100 * 3]).toBeGreaterThan(245);
	});
	it.each(['png', 'jpeg', 'webp'] as const)('keeps %s banners at 448 by 100', async format => {
		const input = await sharp({ create: { width: 64, height: 32, channels: 3, background: 'red' } })
			.toFormat(format)
			.toBuffer();
		const output = await encodeClanBanner(input);
		expect(await sharp(output!).metadata()).toMatchObject({ format: 'webp', width: 448, height: 100 });
	});
	it('rejects invalid, oversized or excessive animations', async () => {
		expect(await encodeClanBanner(Buffer.from('GIF89a'))).toBeNull();
		expect(await encodeClanBanner(Buffer.alloc(1_000_001))).toBeNull();
		expect(await encodeClanBanner(await gif(121))).toBeNull();
	});
});
