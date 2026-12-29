import sharp from 'sharp';
import { expect, it } from 'vitest';
import { normalizeNewsImage } from '../../src/News/Service/officialNewsImage.service.js';
it('keeps CDC covers wide without changing thumbnails', async () => {
	const image = await sharp({ create: { width: 2072, height: 1040, channels: 3, background: 'red' } })
		.png()
		.toBuffer();
	for (const [cover, width, height] of [
		[true, 1036, 520],
		[false, 240, 120]
	] as const) {
		const output = await normalizeNewsImage(image, cover);
		expect(output).toBeTruthy();
		expect(await sharp(output!).metadata()).toMatchObject({ width, height, format: 'webp' });
	}
	expect(await normalizeNewsImage(Buffer.from('invalid'), true)).toBeNull();
});
