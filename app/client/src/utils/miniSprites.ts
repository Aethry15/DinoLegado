import { loadAnimations } from './animations';

export type MiniSpriteOptions = {
	display: string;
	width: number;
	height: number;
	flip: boolean;
	scale: number;
	/** Only the first frame: one drawing instead of one per frame of the animation. */
	still: boolean;
};

const MAX_SPRITES = 400;
const sprites = new Map<string, Promise<string[]>>();

/**
 * The frames of a small Dinoz, as image sources. Drawing them is slow (each frame is rendered and
 * encoded on its own), so they are kept: the same Dinoz shown again, or on another page, is immediate.
 */
export function miniSprite(options: MiniSpriteOptions): Promise<string[]> {
	const { display, width, height, flip, scale, still } = options;
	const key = [display, width, height, flip, scale, still].join('|');
	const known = sprites.get(key);
	if (known) {
		// Last used, last dropped.
		sprites.delete(key);
		sprites.set(key, known);
		return known;
	}
	const sprite = loadAnimations().then(
		animations =>
			new Promise<string[]>(resolve => {
				const dinoz = new animations.sdino({
					data: display,
					flip: flip ? 0 : 1,
					pflag: true,
					...(scale === 1 ? {} : { scale })
				});
				if (still) dinoz.toRawImage((frame: string) => resolve([frame]), width, height);
				else dinoz.toRawAnimation((frames: string[]) => resolve(frames), width, height);
			})
	);
	sprites.set(key, sprite);
	// A failed drawing is not kept, so the next one tries again.
	sprite.catch(() => {
		if (sprites.get(key) === sprite) sprites.delete(key);
	});
	if (sprites.size > MAX_SPRITES) sprites.delete(sprites.keys().next().value as string);
	return sprite;
}
