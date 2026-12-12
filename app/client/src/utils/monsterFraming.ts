/**
 * Monsters whose original drawing is cut on purpose: in the Flash fight, that edge was out of sight
 * behind the frame of the scene. The animation package places them a few pixels further left than the
 * original, so the cut showed as an empty strip between the monster and the frame (the back of the
 * ultimate Grizorg, `grizo3`). They are moved back where the cut is hidden, without changing the
 * package itself: the extra shift is added when the package builds the monster.
 *
 * The shift is in the monster's own drawing units, before its scale (×2.181 for `grizo3`).
 */
export const MONSTER_FRAMING_SHIFT: Readonly<Record<string, { tx: number }>> = {
	grizo3: { tx: 8 }
};

interface MonsterOwner {
	init(type: string, pflag?: boolean, scale?: number): void;
	setBodyTransforms(transforms: object[], dParts: number[]): void;
}

let installed = false;

export function installMonsterFraming(animations: { smonster?: { prototype: object } }): void {
	if (installed) return;
	// A package without it (a stand-in in tests, which may even throw on a missing export) is left as it is.
	let owner: MonsterOwner | undefined;
	try {
		owner = animations.smonster?.prototype as MonsterOwner | undefined;
	} catch {
		return;
	}
	if (!owner || typeof owner.init !== 'function' || typeof owner.setBodyTransforms !== 'function') return;
	const init = owner.init;
	owner.init = function (this: MonsterOwner, type: string, pflag?: boolean, scale?: number) {
		init.call(this, type, pflag, scale);
		const shift = MONSTER_FRAMING_SHIFT[type];
		if (shift) this.setBodyTransforms([shift], []);
	};
	installed = true;
}
