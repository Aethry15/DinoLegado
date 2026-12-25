import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { jazzMonsters } from '../../jazzMonsters';
import type { Knot } from '../../src/fight/cocodrino/body';
import { CocodrinoBody, PARTS } from '../../src/fight/cocodrino/body';
import { installCocodrino } from '../../src/fight/cocodrino/cocodrino';
import type { Move, MoveName } from '../../src/fight/cocodrino/moves';
import { MOVES } from '../../src/fight/cocodrino/moves';
import pieces from '../../src/fight/cocodrino/pieces.json';
import type { PixiRopeClass } from '../../src/fight/cocodrino/rope';
import { BentDrawing } from '../../src/fight/cocodrino/rope';

const client = resolve(import.meta.dirname, '../..');
const moves = Object.keys(MOVES) as MoveName[];
const LIMBS = ['cuerpo', 'delantera', 'delantera_o', 'trasera', 'trasera_o'];

/** What a drawing of the body puts, bends and hides. */
function drawn(body: CocodrinoBody) {
	const put: Record<string, number[]> = {};
	const bent: Record<string, readonly Knot[]> = {};
	const hidden: string[] = [];
	body.draw(
		(part, ...where) => (put[part] = where),
		(part, line) => (bent[part] = line),
		part => hidden.push(part)
	);
	return { put, bent, hidden };
}

/** Plays a whole move and gives back how it ends. */
function play(body: CocodrinoBody, move: MoveName, each: (frame: number) => void = () => undefined) {
	body.change(move);
	for (let frame = 0; frame < MOVES[move].frames; frame += 2 / 3) {
		body.advance(frame, 1 / 60);
		each(frame);
	}
	return drawn(body);
}

/** Pixi's rope, with the buffers of its geometry. */
function fakeRope() {
	const buffers: Record<string, { data: Float32Array; update(): void }> = {};
	const Rope = class {
		autoUpdate = true;
		geometry;
		constructor(_texture: unknown, points: object[]) {
			for (const name of ['aVertexPosition', 'aTextureCoord']) {
				buffers[name] = { data: new Float32Array(points.length * 4), update: () => undefined };
			}
			this.geometry = { getBuffer: (name: string) => buffers[name]!, updateVertices: () => undefined };
		}
	} as PixiRopeClass;
	return { Rope, buffers };
}

describe('el cuerpo del Cocodrino', () => {
	it('tiene el dibujo de cada una de sus piezas', () => {
		expect(PARTS.filter(([, piece]) => !(piece in pieces))).toEqual([]);
		expect(new Set(PARTS.map(([part]) => part)).size).toBe(PARTS.length);
	});

	it.each(moves)('coloca todas las piezas en cada instante de «%s», sin hundirse en el suelo', move => {
		const body = new CocodrinoBody();
		play(body, move, frame => {
			const { put, bent, hidden } = drawn(body);
			expect(Object.keys(bent).sort()).toEqual(LIMBS);
			expect(Object.keys(put).length + LIMBS.length + hidden.length).toBe(PARTS.length);
			for (const [part, where] of Object.entries(put)) {
				expect(where.every(Number.isFinite), `${part} ${frame}`).toBe(true);
				if (part.startsWith('pie')) expect(where[1], `${part} ${frame}`).toBeLessThan(1);
			}
			for (const [part, line] of Object.entries(bent)) {
				expect(line.flat().every(Number.isFinite), `${part} ${frame}`).toBe(true);
				expect(Math.max(...line.map(([, y]) => y)), `${part} ${frame}`).toBeLessThan(2);
			}
		});
	});

	it('se mueve de forma continua al pasar de un movimiento a otro', () => {
		const body = new CocodrinoBody();
		const where = () => {
			const { put, bent } = drawn(body);
			return { head: put.craneo!.slice(0, 2), tail: bent.cuerpo!.at(-1)! };
		};
		let before = where();
		for (const move of ['run', 'attack', 'stand', 'hit', 'big', 'walk', 'dead'] as const) {
			play(body, move, frame => {
				const now = where();
				for (const part of ['head', 'tail'] as const) {
					const jump = Math.hypot(now[part][0]! - before[part][0]!, now[part][1]! - before[part][1]!);
					expect(jump, `${part} ${move} ${frame}`).toBeLessThan(7);
				}
				before = now;
			});
		}
	});

	it('al morir se desploma sobre la panza, con los ojos apagados y el nenúfar en el suelo', () => {
		const { put, bent } = play(new CocodrinoBody(), 'dead');
		const standing = play(new CocodrinoBody(), 'stand');
		// The skull never turns over: it ends lower and level.
		expect(put.craneo![1]).toBeGreaterThan(standing.put.craneo![1]! + 8);
		expect(Math.abs(put.craneo![2]!)).toBeLessThan(0.3);
		expect(Object.keys(put).filter(part => part.startsWith('ojo'))).toEqual(['ojo_vencido']);
		expect(put.nenufar![1]).toBeCloseTo(1);
		expect(bent.cuerpo!.at(-1)![1]).toBeGreaterThan(-9);
		expect((MOVES.dead as Move).crash).toBeDefined();
	});

	it('la malla sigue la línea y se aprieta por dentro de un doblez sin cruzarse', () => {
		const { Rope, buffers } = fakeRope();
		const line = Array.from({ length: 21 }, (_, i): Knot => {
			const angle = (Math.PI * i) / 20;
			return [6 * Math.sin(angle), -6 * Math.cos(angle), i];
		});
		new BentDrawing(Rope, {}, line.length, { x: 0, y: 10, w: 20, h: 20 }).follow(line, 1, 2);
		const { data } = buffers.aVertexPosition!;
		// The radius of the bend is 12 px and the drawing 20 px at each side: the inner one stays before the centre.
		const reach = (i: number, side: number) => Math.hypot(data[i * 4 + side * 2]!, data[i * 4 + side * 2 + 1]!);
		expect(reach(10, 0)).toBeCloseTo(32, 0);
		expect(reach(10, 1)).toBeGreaterThan(0.5);
		expect(reach(10, 1)).toBeLessThan(12);
		expect(buffers.aTextureCoord!.data[10 * 4]).toBeCloseTo(0.5);
	});

	it('la compilación lo añade al paquete de animaciones junto al Wistiti', () => {
		const plugin = jazzMonsters() as unknown as {
			configResolved(config: { root: string }): void;
			transform(this: object, code: string, id: string): { code: string };
		};
		plugin.configResolved({ root: client });
		const context = { addWatchFile: () => undefined, error: (message: string) => expect.unreachable(message) };
		const { code } = plugin.transform.call(
			context,
			"import { monsters, error } from './smonster/monsters.js';",
			resolve(client, 'node_modules/@eternaltwin/dinorpg_animations/src/smonster.js')
		);
		expect(code).toContain('installWistiti(smonster, monsters, {');
		expect(code).toMatch(/installCocodrino\(smonster, monsters, \{.+\}, \{"cuerpo":\{"x":.+\}, JazzRope\);/u);

		const monsters = { singmu: {} } as unknown as Parameters<typeof installCocodrino>[1];
		installCocodrino(class {}, monsters, {}, {}, fakeRope().Rope);
		expect(monsters.cocodrino!.animations).not.toHaveProperty('counter');
	});
});
