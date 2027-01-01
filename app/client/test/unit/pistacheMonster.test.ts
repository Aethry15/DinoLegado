import { korgonType, WANDS, wandType } from '@dinorpg/core/models/wandDuel/wandDuel.js';
import { describe, expect, it } from 'vitest';

import { pistacheDrawings } from '../../src/utils/wandDuel/drawings/pistacheDrawings.js';
import { installWandDuel } from '../../src/utils/wandDuel/installWandDuel.js';
import {
	type Frame,
	type PartPlacement,
	PISTACHE_PARTS,
	pistacheAnimations
} from '../../src/utils/wandDuel/pistacheMovement.js';

class FakeMonster {
	_castShadow = true;
	_monsterInfos: { width: number; height: number } | undefined;
	playing = false;
	original: string[] = [];
	parts: string[] = [];
	empty: string[] = [];
	current = '';
	_body = {
		order: [] as unknown[],
		swapChildren(...parts: unknown[]) {
			this.order.push(...parts);
		},
		removeChild(part: unknown) {
			this.order.push(`without ${part}`);
		}
	};
	init(type: string) {
		this.original.push(type);
		if (type === 'kmask') this._monsterInfos = { width: 1, height: 1, animations: { stand: {} } } as never;
	}
	getPart(name: string) {
		return `${this.parts.includes(name) ? 'new' : 'old'} ${name}`;
	}
	loadAnimation({ parts }: { parts: Record<string, unknown[]> }) {
		this.parts = Object.keys(parts);
		this.empty = this.parts.filter(part => !parts[part].length);
	}
	setAnimations() {}
	playAnim(name: string) {
		this.current = name;
	}
}

const SCALE = 0.32;
/** The two ends of the sole of a foot, in fight units. */
const sole = ({ tx, ty, a, b, c, d }: PartPlacement) =>
	[-29, 18].map(x => ({ x: tx + (a * x + c * 13.5) * SCALE, y: ty + (b * x + d * 13.5) * SCALE }));
const lowest = (foot: PartPlacement) => Math.max(...sole(foot).map(({ y }) => y));
const turnOf = ({ a, b }: PartPlacement) => Math.atan2(b, a);
const FEET = ['nearFoot', 'farFoot'] as const;
/** The parts that are only shown on some frames: their jumps are not seen. */
const shown = (part?: PartPlacement) => part && part.alpha !== 0;

const all = Object.entries(pistacheAnimations);
const onGround = all.filter(([name]) => !['jump', 'fly', 'fall', 'jumpDown', 'air', 'dead'].includes(name));

describe('Pistache in the fights', () => {
	it('has every movement a fighter of the package can be asked for', () => {
		expect(Object.keys(pistacheAnimations)).toEqual(
			expect.arrayContaining([
				'stand',
				'walk',
				'run',
				'hit',
				'attack',
				'big',
				'air',
				'special',
				'cast',
				'release',
				'dodge',
				'guard',
				'jump',
				'jumpDown',
				'fall',
				'land',
				'sleep',
				'dead'
			])
		);
	});

	it.each(all)('places every part in every frame of «%s»', (_name, animation) => {
		expect(animation.frames.length).toBeGreaterThan(1);
		for (const frame of animation.frames) {
			for (const [part] of PISTACHE_PARTS) {
				expect(Object.values(frame[part]).every(Number.isFinite), part).toBe(true);
			}
		}
		for (const at of Object.keys(animation.callbacks ?? {})) {
			expect(Number(at)).toBeLessThan(animation.frames.length);
		}
	});

	it.each(onGround)('never sinks his feet in «%s»', (_name, { frames }) => {
		for (const [index, frame] of frames.entries()) {
			for (const foot of FEET) expect(lowest(frame[foot]), `${foot} ${index}`).toBeLessThan(0.25);
		}
	});

	it('steps without sliding when he walks: the foot goes back as fast as the fight moves him', () => {
		const { frames } = pistacheAnimations.walk;
		for (const foot of FEET) {
			for (const [index, frame] of frames.entries()) {
				const next = frames[(index + 1) % frames.length][foot];
				const [toes, heel] = sole(frame[foot]);
				const [toesNext, heelNext] = sole(next);
				const flat = [toes, heel, toesNext, heelNext].every(({ y }) => y > -0.15);
				// 0.9 pixels a frame.
				if (flat) expect(toesNext.x - toes.x, `${foot} ${index}`).toBeCloseTo(0.75, 0);
			}
		}
	});

	it.each(all)('goes from each frame of «%s» to the next one without jumps', (_name, animation) => {
		const { frames, callbacks = {} } = animation;
		const again = Object.values(callbacks)
			.flat()
			.find(([call]) => call === 'gotoAndPlay')?.[1];
		const ends = Object.values(callbacks)
			.flat()
			.some(([call]) => call === 'stop');
		// A loop goes on from its last frame.
		const steps: [Frame, Frame][] = frames.slice(1).map((frame, index) => [frames[index], frame]);
		if (!ends) steps.push([frames[frames.length - 1], frames[Number(again ?? 0)]]);
		for (const [index, [from, to]] of steps.entries()) {
			for (const [part] of PISTACHE_PARTS) {
				if (!shown(from[part]) || !shown(to[part])) continue;
				const far = Math.hypot(to[part].tx - from[part].tx, to[part].ty - from[part].ty);
				expect(far, `${part} ${index}`).toBeLessThan(12);
				const turn = Math.abs(turnOf(to[part]) - turnOf(from[part]));
				// Only the wand is waved as fast as a whip.
				expect(Math.min(turn, 2 * Math.PI - turn), `${part} ${index}`).toBeLessThan(part === 'wand' ? 0.95 : 0.7);
			}
		}
	});

	it.each(
		all.filter(([, { callbacks = {} }]) =>
			Object.values(callbacks)
				.flat()
				.some(([call]) => call === 'stop')
		)
	)('ends «%s» standing, ready for the next one', (name, { frames }) => {
		if (name === 'dead') return;
		const last = frames[frames.length - 1];
		const [rest] = pistacheAnimations.stand.frames;
		for (const [part] of PISTACHE_PARTS) {
			if (!shown(last[part]) || !shown(rest[part])) continue;
			expect(Math.hypot(last[part].tx - rest[part].tx, last[part].ty - rest[part].ty), part).toBeLessThan(2.5);
		}
	});

	it('hits during his attack', () => {
		const calls = Object.values(pistacheAnimations.attack.callbacks ?? {}).flat();
		expect(calls.some(([name]) => name === 'hit')).toBe(true);
	});

	it('falls on his belly and stays there', () => {
		const { frames } = pistacheAnimations.dead;
		const last = frames[frames.length - 1];
		expect(last.back.alpha).toBe(1);
		expect(last.trunk.alpha).toBe(0);
		// The head is as low as the body.
		expect(last.skull.ty).toBeGreaterThan(-22);
	});

	it('has a drawing for each part, except for the wand of each one', () => {
		const drawings: Record<string, { svg: string }> = pistacheDrawings;
		for (const [part, drawing] of PISTACHE_PARTS) {
			if (part !== 'wand') expect(drawings[drawing].svg.length, part).toBeGreaterThan(50);
		}
	});

	it('joins the monsters of the package and leaves the others as they are', () => {
		installWandDuel({ smonster: FakeMonster });
		const pistache = new FakeMonster();
		pistache.init('pistache');
		expect(pistache.original).toEqual([]);
		expect(pistache.current).toBe('stand');
		expect(pistache.parts).toContain('trunk');
		expect(pistache.parts).toContain('shadow');
		// Waiting for the wand he has.
		expect(pistache.empty).toEqual(['wand']);

		const inFight = new FakeMonster();
		inFight._castShadow = false;
		inFight.init('pistache');
		expect(inFight.parts).not.toContain('shadow');

		const goupi = new FakeMonster();
		goupi.init('goupi');
		expect(goupi.original).toEqual(['goupi']);
		expect(goupi.parts).toEqual([]);
	});

	it('joins one wand per element, which is a single drawing', () => {
		expect(WANDS).toEqual(['fire', 'water', 'lightning', 'wood', 'air']);
		for (const wand of WANDS) {
			const drawn = new FakeMonster();
			drawn.init(wandType(wand));
			expect(drawn.original, wand).toEqual([]);
			expect(drawn.parts, wand).toEqual(['wand']);
			expect(drawn.empty, wand).toEqual([]);
		}
	});

	it('paints the mask of the Korgon of the game with the color of his element', () => {
		for (const wand of WANDS) {
			const korgon = new FakeMonster();
			korgon.init(korgonType(wand));
			expect(korgon.original, wand).toEqual(['kmask']);
			expect(korgon.parts, wand).toEqual(['mask']);
			// The new one takes the place of the black one, which goes away.
			expect(korgon._body.order, wand).toEqual(['old mask', 'new mask', 'without old mask']);
		}
	});

	it('leaves a package without monsters as it is', () => {
		expect(() => installWandDuel({})).not.toThrow();
	});
});
