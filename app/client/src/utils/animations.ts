import { installClanEggPalettes } from './clanEggPalettes';
import { installMonsterFraming } from './monsterFraming';

type Animations = typeof import('@eternaltwin/dinorpg_animations');

let pending: Promise<Animations> | undefined;

/**
 * The animation package weighs about 33 MB once bundled. Importing it on demand keeps it
 * out of the startup bundle: the page paints first and the sprites appear when the chunk arrives.
 * Never import '@eternaltwin/dinorpg_animations' statically, only its types.
 */
export function loadAnimations(): Promise<Animations> {
	if (!pending) {
		const attempt = import('@eternaltwin/dinorpg_animations').then(animations => {
			// The Dinoz of ranks S, SS and SSS wear palettes the package does not have.
			installClanEggPalettes(animations as unknown as { sdino: { prototype: object } });
			// Monsters drawn cut on one side are moved so that the cut stays behind the frame.
			installMonsterFraming(animations as unknown as { smonster: { prototype: object } });
			return animations;
		});
		pending = attempt;
		// A failed download is not kept, so the next sprite tries again.
		attempt.catch(() => {
			if (pending === attempt) pending = undefined;
		});
	}
	return pending;
}
