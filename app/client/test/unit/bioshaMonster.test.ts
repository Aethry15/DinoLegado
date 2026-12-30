import { describe, expect, it } from 'vitest';

import { bioshaDrawings } from '../../src/utils/biosha/bioshaDrawings.js';
import { BIOSHA_PARTS, bioshaAnimations, pose, RAGE_PARTS } from '../../src/utils/biosha/bioshaMovement.js';
import { bioshaRageDrawings } from '../../src/utils/biosha/bioshaRageDrawings.js';
import { installBiosha } from '../../src/utils/biosha/installBiosha.js';

class FakeMonster {
	_castShadow = true;
	_monsterInfos: { width: number; height: number } | undefined;
	playing = false;
	original: string[] = [];
	parts: string[] = [];
	animations: object = {};
	current = '';
	init(type: string) {
		this.original.push(type);
	}
	setBodyTransforms() {}
	loadAnimation({ parts }: { parts: object }) {
		this.parts = Object.keys(parts);
	}
	setAnimations(animations: object) {
		this.animations = animations;
	}
	playAnim(name: string) {
		this.current = name;
	}
}

const all = Object.entries(bioshaAnimations);

describe('Biosha in the fights', () => {
	it('has every movement a fighter of the package can be asked for', () => {
		expect(Object.keys(bioshaAnimations)).toEqual(
			expect.arrayContaining([
				'stand',
				'walk',
				'run',
				'hit',
				'attack',
				'cast',
				'release',
				'dodge',
				'jump',
				'land',
				'dead'
			])
		);
	});

	it.each(all)('places every part in every frame of «%s»', (_name, animation) => {
		expect(animation.frames.length).toBeGreaterThan(1);
		for (const frame of animation.frames) {
			for (const [part] of BIOSHA_PARTS) {
				expect(Object.values(frame[part]).every(Number.isFinite), part).toBe(true);
			}
		}
		for (const at of Object.keys(animation.callbacks ?? {})) {
			expect(Number(at)).toBeLessThan(animation.frames.length);
		}
	});

	it('hits during his attack, and stops at the end of what is not a loop', () => {
		const calls = (name: string) => Object.values(bioshaAnimations[name].callbacks ?? {}).flat();
		expect(calls('attack').some(([name]) => name === 'hit')).toBe(true);
		for (const name of ['hit', 'attack', 'release', 'dead', 'land']) {
			expect(
				calls(name).some(([call]) => call === 'stop'),
				name
			).toBe(true);
		}
	});

	it('keeps his feet on the ground when his body goes down', () => {
		// The foot is at the end of the shin, 99 points below the knee.
		const foot = ({ nearFrontShin: shin }: ReturnType<typeof pose>) => shin.ty + 99 * shin.d;
		expect(foot(pose({ y: 20 }))).toBeCloseTo(foot(pose()), 0);
	});

	it('has a drawing for each part', () => {
		const calm: Record<string, { svg: string }> = bioshaDrawings;
		const rage: Record<string, { svg: string }> = { ...bioshaDrawings, ...bioshaRageDrawings };
		for (const [part, drawing] of BIOSHA_PARTS) {
			expect(rage[drawing].svg.length).toBeGreaterThan(50);
			if (!RAGE_PARTS.includes(part)) expect(calm[drawing].svg.length).toBeGreaterThan(50);
		}
	});

	it('joins the monsters of the package and leaves the others as they are', () => {
		installBiosha({ smonster: FakeMonster });
		const biosha = new FakeMonster();
		biosha.init('biosha');
		expect(biosha.original).toEqual([]);
		expect(biosha.parts).toEqual(BIOSHA_PARTS.map(([name]) => name).filter(name => !RAGE_PARTS.includes(name)));
		expect(biosha.current).toBe('stand');
		expect(biosha._monsterInfos!.width).toBeGreaterThan(5);

		// In his final phase he unfolds the blades of his back.
		const rage = new FakeMonster();
		rage.init('biosha_rage');
		expect(rage.original).toEqual([]);
		expect(rage.parts).toEqual(BIOSHA_PARTS.map(([name]) => name));

		const inFight = new FakeMonster();
		inFight._castShadow = false;
		inFight.init('biosha');
		expect(inFight.parts).not.toContain('shadow');

		const goupi = new FakeMonster();
		goupi.init('goupi');
		expect(goupi.original).toEqual(['goupi']);
		expect(goupi.parts).toEqual([]);
	});

	it('leaves a package without monsters as it is', () => {
		expect(() => installBiosha({})).not.toThrow();
	});
});
