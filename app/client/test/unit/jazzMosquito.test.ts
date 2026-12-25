import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { jazzMonsters } from '../../jazzMonsters';
import type { Knot } from '../../src/fight/cocodrino/body';
import type { PixiRopeClass } from '../../src/fight/cocodrino/rope';
import { MosquitoBody, PARTS } from '../../src/fight/mosquito/body';
import { installMosquito } from '../../src/fight/mosquito/mosquito';
import type { Move, MoveName } from '../../src/fight/mosquito/moves';
import { MOVES } from '../../src/fight/mosquito/moves';
import pieces from '../../src/fight/mosquito/pieces.json';

const client = resolve(import.meta.dirname, '../..');
const moves = Object.keys(MOVES) as MoveName[];
const BENT = ['abdomen', 'pata_1', 'pata_1o', 'pata_2', 'pata_2o', 'pata_3', 'pata_3o'];

/** What a drawing of the body puts, bends and hides. */
function drawn(body: MosquitoBody) {
	const put: Record<string, number[]> = {};
	const bent: Record<string, readonly Knot[]> = {};
	const thickness: Record<string, number> = {};
	const hidden: string[] = [];
	body.draw(
		(part, ...where) => (put[part] = where),
		(part, line, width) => {
			bent[part] = line;
			thickness[part] = width;
		},
		part => hidden.push(part)
	);
	return { put, bent, thickness, hidden };
}

/** Plays a whole move and gives back how it ends. */
function play(body: MosquitoBody, move: MoveName, each: (frame: number) => void = () => undefined) {
	body.change(move);
	for (let frame = 0; frame < MOVES[move].frames; frame += 2 / 3) {
		body.advance(frame, 1 / 60);
		each(frame);
	}
	return drawn(body);
}

describe('el cuerpo del mosquito', () => {
	it('tiene el dibujo de cada una de sus piezas', () => {
		expect(PARTS.filter(([, piece]) => !(piece in pieces))).toEqual([]);
		expect(new Set(PARTS.map(([part]) => part)).size).toBe(PARTS.length);
	});

	it.each(moves)('coloca todas las piezas en cada instante de «%s», sin hundirse en el suelo', move => {
		const body = new MosquitoBody();
		play(body, move, frame => {
			const { put, bent, hidden } = drawn(body);
			expect(Object.keys(bent).sort()).toEqual(BENT);
			expect(Object.keys(put).length + BENT.length + hidden.length).toBe(PARTS.length);
			for (const [part, where] of Object.entries(put)) {
				expect(where.every(Number.isFinite), `${part} ${frame}`).toBe(true);
			}
			for (const [part, line] of Object.entries(bent)) {
				expect(line.flat().every(Number.isFinite), `${part} ${frame}`).toBe(true);
				expect(Math.max(...line.map(([, y]) => y)), `${part} ${frame}`).toBeLessThan(2);
			}
		});
	});

	it('se mueve de forma continua al pasar de un movimiento a otro', () => {
		const body = new MosquitoBody();
		const where = () => {
			const { put, bent } = drawn(body);
			return { head: put.cabeza!.slice(0, 2), belly: bent.abdomen!.at(-1)! };
		};
		let before = where();
		for (const move of ['run', 'attack', 'stand', 'hit', 'big', 'walk', 'dead'] as const) {
			play(body, move, frame => {
				const now = where();
				for (const part of ['head', 'belly'] as const) {
					const jump = Math.hypot(now[part][0]! - before[part][0]!, now[part][1]! - before[part][1]!);
					expect(jump, `${part} ${move} ${frame}`).toBeLessThan(18);
				}
				before = now;
			});
		}
	});

	it('se le hincha el vientre con lo que bebe al picar', () => {
		const body = new MosquitoBody();
		const hungry = play(body, 'stand').thickness.abdomen!;
		const full = play(body, 'attack').thickness.abdomen!;
		expect(full).toBeGreaterThan(hungry * 1.4);
	});

	it('la marca de la picadura se queda donde entró la trompa', () => {
		const body = new MosquitoBody();
		const marks: string[] = [];
		play(body, 'attack', () => {
			const { put } = drawn(body);
			const mark = Object.keys(put).find(part => part.startsWith('punzada'));
			if (mark) marks.push(put[mark]!.slice(0, 2).join());
		});
		expect(marks.length).toBeGreaterThan(3);
		expect(new Set(marks).size).toBe(1);
	});

	it('al morir cae al suelo sobre la panza, con las alas quietas y los ojos apagados', () => {
		const { put, hidden } = play(new MosquitoBody(), 'dead');
		const flying = play(new MosquitoBody(), 'stand');
		expect(flying.put.torax![1]).toBeLessThan(-40);
		expect(put.torax![1]).toBeGreaterThan(-12);
		// It never turns over.
		expect(Math.abs(put.torax![2]!)).toBeLessThan(0.2);
		expect(Object.keys(put).filter(part => part.startsWith('ojo'))).toEqual(['ojo_vencido']);
		expect(hidden).toContain('ala_a_e');
		expect((MOVES.dead as Move).crash).toBeDefined();
	});

	it('la compilación lo añade al paquete de animaciones y nunca contraataca', () => {
		const plugin = jazzMonsters() as unknown as {
			configResolved(config: { root: string }): void;
			transform(this: object, code: string, id: string): { code: string };
		};
		plugin.configResolved({ root: client });
		const { code } = plugin.transform.call(
			{ addWatchFile: () => undefined, error: (message: string) => expect.unreachable(message) },
			"import { monsters, error } from './smonster/monsters.js';",
			resolve(client, 'node_modules/@eternaltwin/dinorpg_animations/src/smonster.js')
		);
		expect(code).toMatch(/installMosquito\(smonster, monsters, \{.+\}, \{.*"abdomen":\{"x":.+\}, JazzRope\);/u);

		const monsters = { singmu: {} } as unknown as Parameters<typeof installMosquito>[1];
		installMosquito(class {}, monsters, {}, {}, class {} as unknown as PixiRopeClass);
		expect(monsters.mosquito!.animations).toHaveProperty('attack');
		expect(monsters.mosquito!.animations).not.toHaveProperty('counter');
	});
});
