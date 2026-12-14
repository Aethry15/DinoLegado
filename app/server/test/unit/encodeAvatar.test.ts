import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { encodeAvatar } from '../../src/User/Service/encodeAvatar.js';

function gif(frames: number) {
	return sharp(Buffer.concat(Array.from({ length: frames }, (_, i) => Buffer.alloc(32 * 16 * 3, i % 2 ? 255 : 0))), {
		raw: { width: 32, height: 16 * frames, channels: 3, pageHeight: 16 }
	})
		.gif({ loop: 0, delay: Array.from({ length: frames }, (_, i) => (i % 2 ? 90 : 70)) })
		.toBuffer();
}

describe('encodeAvatar', () => {
	it('keeps animation, duration and square frames in WebP', async () => {
		const output = await encodeAvatar(await gif(2));
		expect(output).not.toBeNull();
		expect(output!.length).toBeLessThanOrEqual(150 * 1024);
		const image = sharp(output!, { animated: true });
		expect(await image.metadata()).toMatchObject({
			format: 'webp',
			pages: 2,
			loop: 0,
			delay: [70, 90],
			width: 300,
			pageHeight: 300
		});
		const pixels = await image.removeAlpha().raw().toBuffer();
		expect(pixels[0]).toBeLessThan(10);
		expect(pixels[300 * 300 * 3]).toBeGreaterThan(245);
	});

	it('keeps a static PNG square', async () => {
		const input = await sharp({ create: { width: 40, height: 20, channels: 4, background: '#0000' } })
			.png()
			.toBuffer();
		expect(await sharp((await encodeAvatar(input))!).metadata()).toMatchObject({
			format: 'webp',
			width: 300,
			height: 300,
			hasAlpha: true
		});
	});

	it('rejects excessive frame counts', async () => {
		expect(await encodeAvatar(await gif(121))).toBeNull();
	});
});
