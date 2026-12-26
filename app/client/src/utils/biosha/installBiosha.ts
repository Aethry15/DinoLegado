import { bioshaDrawings } from './bioshaDrawings';
import { BIOSHA_PARTS, bioshaAnimations } from './bioshaMovement';

/**
 * Biosha, the boss of «The Avengers, Bioshasday», does not exist in the animation package. He is added
 * to its monsters when it loads, without changing the package: `new smonster({ type: 'biosha' })` draws him
 * on the pages and in the fights like any other.
 */
export const BIOSHA_TYPE = 'biosha';

const SCALE = 0.8;
/** The package measures its monsters in units of 29 × 39 pixels. */
const WIDTH = (260 * SCALE) / 29;
const HEIGHT = (215 * SCALE) / 39;

interface MonsterOwner {
	_castShadow?: boolean;
	_monsterInfos?: object;
	playing?: boolean;
	init(type: string, pflag?: boolean, scale?: number): void;
	setBodyTransforms(transforms: object[], dParts: number[]): void;
	loadAnimation(details: { parts: object; animation: object }, scale?: number): unknown;
	setAnimations(animations: object): void;
	playAnim(name: string): void;
}

const NEEDED = ['init', 'setBodyTransforms', 'loadAnimation', 'setAnimations', 'playAnim'] as const;

let installed = false;

export function installBiosha(animations: { smonster?: { prototype: object } }): void {
	if (installed) return;
	// A package without monsters (a stand-in in tests, which may even throw on a missing export) is left as it is.
	let owner: MonsterOwner | undefined;
	try {
		owner = animations.smonster?.prototype as MonsterOwner | undefined;
	} catch {
		return;
	}
	if (!owner || NEEDED.some(name => typeof owner[name] !== 'function')) return;

	const init = owner.init;
	owner.init = function (this: MonsterOwner, type: string, pflag = false, scale = 1) {
		if (type !== BIOSHA_TYPE) return init.call(this, type, pflag, scale);
		const parts = Object.fromEntries(
			BIOSHA_PARTS.filter(([name]) => name !== 'shadow' || this._castShadow).map(([name, drawing]) => [
				name,
				[{ ref: bioshaDrawings[drawing] }]
			])
		);
		this._monsterInfos = { name: BIOSHA_TYPE, width: WIDTH, height: HEIGHT, parts, animations: bioshaAnimations };
		this.setBodyTransforms([{ a: SCALE, d: SCALE }], []);
		this.loadAnimation({ parts, animation: bioshaAnimations.stand }, scale);
		this.setAnimations(bioshaAnimations);
		this.playAnim('stand');
		this.playing = pflag;
	};
	installed = true;
}
