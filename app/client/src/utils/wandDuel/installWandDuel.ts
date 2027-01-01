import { korgonType, PISTACHE_LOOK, WANDS, wandType } from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { maskDrawings } from './drawings/maskDrawings';
import { pistacheDrawings } from './drawings/pistacheDrawings';
import { wandDrawings } from './drawings/wandDrawings';
import { PISTACHE_PARTS, pistacheAnimations } from './pistacheMovement';

interface Drawing {
	offset: { x: number; y: number };
	svg: string;
}
interface Monster {
	/** In units of the drawing: the package measures its monsters in units of 29 × 39 pixels. */
	size: [width: number, height: number];
	parts: readonly (readonly [part: string, drawing?: Drawing])[];
	animations: { stand: object };
}
interface Body {
	swapChildren(one: unknown, other: unknown): void;
	removeChild(part: unknown): void;
}
interface MonsterOwner {
	_castShadow?: boolean;
	_monsterInfos?: object;
	_body?: Body;
	playing?: boolean;
	init(type: string, pflag?: boolean, scale?: number): void;
	getPart(name: string): unknown;
	loadAnimation(details: { parts: object; animation: object }, scale?: number): unknown;
	setAnimations(animations: object): void;
	playAnim(name: string): void;
}

const pistache: Record<string, Drawing> = pistacheDrawings;
const MONSTERS: Record<string, Monster> = {
	[PISTACHE_LOOK]: {
		size: [32, 56],
		// His wand is an empty part, for the one he has.
		parts: PISTACHE_PARTS.map(([part, drawing]) => [part, pistache[drawing]]),
		animations: pistacheAnimations
	},
	...Object.fromEntries(
		WANDS.map(wand => [
			wandType(wand),
			{
				size: [16, 36],
				parts: [['wand', wandDrawings[wand]]],
				animations: { stand: { id: wandType(wand), frames: [{ wand: {} }] } }
			} satisfies Monster
		])
	)
};
const MASKS: Record<string, Drawing> = Object.fromEntries(WANDS.map(wand => [korgonType(wand), maskDrawings[wand]]));

const NEEDED = ['init', 'getPart', 'loadAnimation', 'setAnimations', 'playAnim'] as const;

let installed = false;

/**
 * Pistache, the look of whoever is hit by the green rays of the Korgons. The animation package only has his
 * portrait, so he is added to its monsters when it loads, without changing the package. So are the wands, which are
 * not fighters but are drawn like one, and the Korgons that wear the mask of an element.
 */
export function installWandDuel(animations: { smonster?: { prototype: object } }): void {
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
		if (MASKS[type]) {
			// The masked Korgon of the game, with his mask painted in the color of his element.
			init.call(this, 'kmask', pflag, scale);
			const black = this.getPart('mask');
			const { stand } = (this._monsterInfos as Monster | undefined)?.animations ?? {};
			if (!black || !stand || !this._body) return;
			this.loadAnimation({ parts: { mask: [{ ref: MASKS[type] }] }, animation: stand }, scale);
			this._body.swapChildren(black, this.getPart('mask'));
			this._body.removeChild(black);
			this.playAnim('stand');
			this.playing = pflag;
			return;
		}
		const monster = MONSTERS[type];
		if (!monster) return init.call(this, type, pflag, scale);
		const parts = Object.fromEntries(
			monster.parts
				.filter(([part]) => part !== 'shadow' || this._castShadow)
				.map(([part, drawing]) => [part, drawing ? [{ ref: drawing }] : []])
		);
		this._monsterInfos = {
			name: type,
			width: monster.size[0] / 29,
			height: monster.size[1] / 39,
			parts,
			animations: monster.animations
		};
		this.loadAnimation({ parts, animation: monster.animations.stand }, scale);
		this.setAnimations(monster.animations);
		this.playAnim('stand');
		this.playing = pflag;
	};
	installed = true;
}
