import { bioshaDrawings } from './bioshaDrawings';
import { BIOSHA_PARTS, bioshaAnimations, RAGE_PARTS } from './bioshaMovement';
import { bioshaRageDrawings } from './bioshaRageDrawings';

/**
 * Biosha, the boss of «Bioshas Atack», does not exist in the animation package. He is added
 * to its monsters when it loads, without changing the package: `new smonster({ type: 'biosha' })` draws him
 * on the pages and in the fights like any other. In his final phase he is another monster, with other drawings.
 */
export const BIOSHA_TYPE = 'biosha';
export const BIOSHA_RAGE_TYPE = 'biosha_rage';

const FORMS = {
	[BIOSHA_TYPE]: {
		drawings: bioshaDrawings as Record<string, Drawing>,
		parts: BIOSHA_PARTS.filter(([name]) => !RAGE_PARTS.includes(name)),
		scale: 0.8,
		width: 260
	},
	[BIOSHA_RAGE_TYPE]: {
		drawings: { ...bioshaDrawings, ...bioshaRageDrawings } as Record<string, Drawing>,
		parts: BIOSHA_PARTS,
		scale: 0.84,
		// Narrower than he is: the scene keeps this much ground under him, and his blades would not fit in it.
		width: 140
	}
};
type Drawing = (typeof bioshaDrawings)['head'];
const formOf = (type: string) => (Object.hasOwn(FORMS, type) ? FORMS[type as keyof typeof FORMS] : undefined);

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
		const form = formOf(type);
		if (!form) return init.call(this, type, pflag, scale);
		const parts = Object.fromEntries(
			form.parts
				.filter(([name]) => name !== 'shadow' || this._castShadow)
				.map(([name, drawing]) => [name, [{ ref: form.drawings[drawing] }]])
		);
		this._monsterInfos = {
			name: type,
			// The package measures its monsters in units of 29 × 39 pixels.
			width: (form.width * form.scale) / 29,
			height: (215 * form.scale) / 39,
			parts,
			animations: bioshaAnimations
		};
		this.setBodyTransforms([{ a: form.scale, d: form.scale }], []);
		this.loadAnimation({ parts, animation: bioshaAnimations.stand }, scale);
		this.setAnimations(bioshaAnimations);
		this.playAnim('stand');
		this.playing = pflag;
	};
	installed = true;
}
