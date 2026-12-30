import { describe, expect, it, vi } from 'vitest';

import { BINARY_FX, drawBinaryVolley, type Drawing, VIRUS_FX } from '../../src/utils/biosha/binaryVolley';

/** The few things of PixiJS the volley uses. */
class Container {
	x = 0;
	y = 0;
	alpha = 1;
	rotation = 0;
	scale = {
		x: 1,
		y: 1,
		set(x: number, y = x) {
			this.x = x;
			this.y = y;
		}
	};
	children: Container[] = [];
	addChild(...children: Container[]) {
		this.children.push(...children);
	}
	removeChild(child: Container) {
		this.children.splice(this.children.indexOf(child), 1);
	}
}
class Graphics extends Container {
	shapes: string[] = [];
	lineStyle() {
		return this;
	}
	drawEllipse() {
		this.shapes.push('0');
		return this;
	}
	moveTo() {
		this.shapes.push('1');
		return this;
	}
	lineTo() {
		return this;
	}
}
const drawing = { Container, Graphics } as unknown as Drawing;

function fightWith(side: number, fx = BINARY_FX) {
	const acorn = new Container();
	const flown: number[] = [];
	const projectile = { _root: new Container(), setCoefficient: (coef: number) => void flown.push(coef) };
	projectile._root.scale.x = side;
	projectile._root.addChild(acorn);
	const volley = { _fx: fx, createProjectile: () => projectile };
	const history = { skill: vi.fn(() => ({ getSkill: () => volley })) };
	return { fight: { _history: history }, acorn, flown, projectile, volley, history };
}

describe('the binary volley of Biosha', () => {
	it.each([1, -1])('throws the letter B in zeros and ones, read well from the side %i', side => {
		const { fight, acorn, flown, projectile, volley } = fightWith(side);
		drawBinaryVolley(fight, drawing);
		const state = fight._history.skill({ details: { fx: BINARY_FX } } as never);
		state.getSkill().createProjectile();
		expect(volley._fx).toBe('gland');
		expect(projectile._root.children).not.toContain(acorn);
		const digits = projectile._root.children[0].children as Graphics[];
		expect(digits.map(digit => digit.shapes[0]).join('')).toBe('01000010');
		expect(digits.every(digit => digit.scale.x * side > 0 && digit.scale.y > 0)).toBe(true);
		projectile.setCoefficient(0.5);
		expect(new Set(digits.map(digit => digit.y)).size).toBeGreaterThan(4);
		expect(flown).toEqual([0.5]);
	});

	it('throws small spiders that run and jump in the final phase', () => {
		const { fight, acorn, flown, projectile, volley } = fightWith(-1, VIRUS_FX);
		drawBinaryVolley(fight, drawing);
		fight._history
			.skill({ details: { fx: VIRUS_FX } } as never)
			.getSkill()
			.createProjectile();
		expect(volley._fx).toBe('gland');
		expect(projectile._root.children).not.toContain(acorn);
		const spiders = projectile._root.children[0].children;
		expect(spiders).toHaveLength(3);
		const before = spiders.map(spider => spider.y);
		projectile.setCoefficient(0.4);
		expect(spiders.map(spider => spider.y)).not.toEqual(before);
		expect(spiders[0].children.some(leg => leg.rotation !== 0)).toBe(true);
		expect(flown).toEqual([0.4]);
	});

	it('leaves every other skill, and a fight it does not know, as they are', () => {
		const { fight, acorn, projectile, volley } = fightWith(1);
		drawBinaryVolley(fight, drawing);
		fight._history
			.skill({ details: { fx: 'gland' } } as never)
			.getSkill()
			.createProjectile();
		expect(projectile._root.children).toEqual([acorn]);
		expect(volley._fx).toBe(BINARY_FX);
		expect(() => drawBinaryVolley({}, drawing)).not.toThrow();
		expect(() => drawBinaryVolley(fight, {})).not.toThrow();
	});
});
