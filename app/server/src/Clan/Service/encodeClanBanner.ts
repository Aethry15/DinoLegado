import sharp from 'sharp';

const maxPixels = 16_000_000;
const maxFrames = 120;
const maxOutputBytes = 300 * 1024;

export async function encodeClanBanner(input: Buffer): Promise<Buffer | null> {
	if (!input.length || input.length > 1_000_000) return null;
	try {
		const meta = await sharp(input, { limitInputPixels: maxPixels, failOn: 'error' }).metadata();
		if (!['png', 'jpeg', 'webp', 'gif'].includes(meta.format)) return null;
		const frames = meta.pages ?? 1;
		if (frames > maxFrames || meta.width * meta.height * frames > maxPixels) return null;
		const animated = frames > 1 && (meta.format === 'gif' || meta.format === 'webp');
		for (const quality of [70, 55, 40, 25, 20]) {
			const output = await sharp(input, { animated, limitInputPixels: maxPixels, failOn: 'error' })
				.resize(448, 100, { fit: 'cover' })
				.webp({ quality, effort: 3 })
				.toBuffer();
			if (output.length <= maxOutputBytes) return output;
		}
	} catch {
		return null;
	}
	return null;
}
