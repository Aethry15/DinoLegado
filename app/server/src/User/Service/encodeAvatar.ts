import sharp from 'sharp';

const maxBytes = 150 * 1024;
const maxPixels = 16_000_000;

export async function encodeAvatar(input: Buffer): Promise<Buffer | null> {
	const metadata = await sharp(input, { limitInputPixels: maxPixels }).metadata();
	const animated = (metadata.format === 'gif' || metadata.format === 'webp') && (metadata.pages ?? 1) > 1;
	const frames = animated ? (metadata.pages ?? 1) : 1;
	if (frames > 120 || metadata.width * metadata.height * frames > maxPixels) return null;

	const options = animated
		? [
				[300, 70],
				[224, 65],
				[160, 55],
				[112, 45],
				[80, 35]
			]
		: [
				[300, 70],
				[300, 60],
				[300, 50],
				[300, 40],
				[300, 30],
				[300, 20]
			];
	for (const [size, quality] of options) {
		const output = await sharp(input, { animated, limitInputPixels: maxPixels, failOn: 'error' })
			.resize(size, size, {
				fit: 'cover',
				kernel: animated && size > Math.min(metadata.width, metadata.height) ? 'nearest' : 'lanczos3'
			})
			.webp({ quality, effort: 3 })
			.toBuffer();
		if (output.length <= maxBytes) return output;
	}
	return null;
}
