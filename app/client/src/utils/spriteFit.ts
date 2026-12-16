/** Where the drawing of a small Dinoz sits in its frame, as shares of the frame (0 to 1). */
export type SpriteBox = { centerX: number; bottom: number };

/** Pixels at least this opaque count as the Dinoz; its soft shadow on the ground does not. */
const SOLID_ALPHA = 200;

/**
 * Measures the drawing in the first frame of a loaded sprite image (a still image, or the strip of
 * an animation's frames side by side). Each race is drawn with its own margins in the frame, so
 * placing the frames alone leaves some Dinoz off the centre of their square, or floating above it.
 * Returns null when the image cannot be read or holds nothing solid.
 */
export function measureSprite(image: HTMLImageElement, frameWidth: number, frameHeight: number): SpriteBox | null {
	const height = image.naturalHeight;
	if (!height || !frameHeight) return null;
	const width = Math.min(image.naturalWidth, Math.round((height * frameWidth) / frameHeight));
	if (!width) return null;
	try {
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		if (!context) return null;
		context.drawImage(image, 0, 0);
		const pixels = context.getImageData(0, 0, width, height).data;
		let left = width;
		let right = -1;
		let bottom = -1;
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				if (pixels[(y * width + x) * 4 + 3] < SOLID_ALPHA) continue;
				if (x < left) left = x;
				if (x > right) right = x;
				bottom = y;
			}
		}
		if (right < 0) return null;
		return { centerX: (left + right + 1) / 2 / width, bottom: (bottom + 1) / height };
	} catch {
		return null;
	}
}
