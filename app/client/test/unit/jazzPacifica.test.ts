import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { jazzMonsters } from '../../jazzMonsters';
import type { Knot } from '../../src/fight/cocodrino/body';
import type { PixiRopeClass } from '../../src/fight/cocodrino/rope';
import { PacificaBody, PARTS } from '../../src/fight/pacifica/body';
import type { Move, MoveName } from '../../src/fight/pacifica/moves';
import { MOVES } from '../../src/fight/pacifica/moves';
import { installPacifica, keepPacificaOnTheGround } from '../../src/fight/pacifica/pacifica';
import pieces from '../../src/fight/pacifica/pieces.json';

const client = resolve(import.meta.dirname, '../..');
const moves = Object.keys(MOVES) as MoveName[];

/** What a drawing of the body puts, bends and hides. */
function drawn(body: PacificaBody) {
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
function play(body: PacificaBody, move: MoveName, each: (frame: number) => void = () => undefined) {
	body.change(move);
	for (let frame = 0; frame < MOVES[move].frames; frame += 2 / 3) {
		body.advance(frame, 1 / 60);
		each(frame);
	}
	return drawn(body);
}

function pluginOutput(file: string, code: string) {
	const plugin = jazzMonsters() as unknown as {
		configResolved(config: { root: string }): void;
		transform(this: object, code: string, id: string): { code: string };
	};
	plugin.configResolved({ root: client });
	return plugin.transform.call(
		{ addWatchFile: () => undefined, error: (message: string) => expect.unreachable(message) },
		code,
		resolve(client, `node_modules/@eternaltwin/dinorpg_animations/src/${file}`)
	).code;
}

describe('el cuerpo de la planta carnívora', () => {
	it('tiene el dibujo de cada una de sus piezas', () => {
		expect(PARTS.filter(([, piece]) => !(piece in pieces))).toEqual([]);
		expect(new Set(PARTS.map(([part]) => part)).size).toBe(PARTS.length);
	});

	it.each(moves)('coloca todas las piezas en cada instante de «%s», sin hundirse en el suelo', move => {
		const knots = new Map<string, number>();
		const body = new PacificaBody();
		play(body, move, frame => {
			const { put, bent, hidden } = drawn(body);
			expect([...Object.keys(put), ...Object.keys(bent), ...hidden].sort()).toEqual(PARTS.map(([part]) => part).sort());
			for (const [part, where] of Object.entries(put)) {
				expect(where.every(Number.isFinite), `${part} ${frame}`).toBe(true);
			}
			for (const [part, line] of Object.entries(bent)) {
				expect(line.flat().every(Number.isFinite), `${part} ${frame}`).toBe(true);
				// The front roots hold the ground a bit nearer.
				expect(Math.max(...line.map(([, y]) => y)), `${part} ${frame}`).toBeLessThan(5);
				// The rope is made once: its line always has the same knots.
				expect(line.length, `${part} ${frame}`).toBe(knots.get(part) ?? line.length);
				knots.set(part, line.length);
			}
		});
	});

	it('se mueve de forma continua al pasar de un movimiento a otro', () => {
		const body = new PacificaBody();
		const where = () => {
			const { put, bent } = drawn(body);
			return { flower: put.caliz!.slice(0, 2), stem: bent.tallo![13]!, leaf: bent.hoja_1!.at(-1)! };
		};
		let before = where();
		for (const move of ['run', 'bite', 'run', 'whip', 'stand', 'hit', 'big', 'walk', 'dead'] as const) {
			play(body, move, frame => {
				const now = where();
				for (const part of ['flower', 'stem', 'leaf'] as const) {
					const jump = Math.hypot(now[part][0]! - before[part][0]!, now[part][1]! - before[part][1]!);
					expect(jump, `${part} ${move} ${frame}`).toBeLessThan(20);
				}
				before = now;
			});
		}
	});

	it('se turna entre morder y azotar', () => {
		const body = new PacificaBody();
		expect(Array.from({ length: 4 }, () => body.nextAttack())).toEqual(['bite', 'whip', 'bite', 'whip']);
	});

	it('con los dos ataques llega al que tiene delante', () => {
		const reach = { bite: 0, whip: 0 };
		for (const move of ['bite', 'whip'] as const) {
			const body = new PacificaBody();
			const hit = (MOVES[move] as Move).hit!.frame;
			play(body, move, frame => {
				if (frame < hit || frame > hit + 1.5) return;
				const { put, bent } = drawn(body);
				reach[move] = Math.min(reach[move], move === 'bite' ? put.quijada_s![0]! - 21 : bent.liana!.at(-1)![0]);
			});
		}
		expect(reach.bite).toBeLessThan(-60);
		expect(reach.whip).toBeLessThan(-60);
	});

	it('la marca del latigazo se queda donde dio la punta', () => {
		const body = new PacificaBody();
		const marks: string[] = [];
		play(body, 'whip', () => {
			const { put } = drawn(body);
			const mark = Object.keys(put).find(part => part.startsWith('chasquido'));
			if (mark) marks.push(put[mark]!.slice(0, 2).join());
		});
		expect(marks.length).toBeGreaterThan(3);
		expect(new Set(marks).size).toBe(1);
	});

	it('al morir la flor cae al suelo y suelta tres pétalos', () => {
		const { put, hidden } = play(new PacificaBody(), 'dead');
		const alive = play(new PacificaBody(), 'stand');
		expect(alive.put.caliz![1]).toBeLessThan(-60);
		expect(put.caliz![1]).toBeGreaterThan(-14);
		// It never turns over.
		expect(Math.abs(put.caliz![2]!)).toBeLessThan(0.3);
		expect(Object.keys(put).filter(part => part.startsWith('suelto'))).toHaveLength(3);
		expect(Object.keys(alive.put).filter(part => part.startsWith('suelto'))).toHaveLength(0);
		expect(hidden).toContain('petalo_1');
	});

	it('la compilación la añade al paquete de animaciones y nunca contraataca', () => {
		expect(pluginOutput('smonster.js', "import { monsters, error } from './smonster/monsters.js';")).toMatch(
			/installPacifica\(smonster, monsters, \{.+\}, \{.*"tallo":\{"x":.+\}, JazzRope\);/u
		);
		const monsters = { singmu: {} } as unknown as Parameters<typeof installPacifica>[1];
		installPacifica(class {}, monsters, {}, {}, class {} as unknown as PixiRopeClass);
		expect(monsters.pacifica!.animations).toHaveProperty('attack');
		expect(monsters.pacifica!.animations).toHaveProperty('whip');
		expect(monsters.pacifica!.animations).not.toHaveProperty('counter');
	});
});

describe('la planta no se despega del suelo', () => {
	class Fighter {
		static readonly MovementType = { Run: 'run', Jump: 'jump' };
		moved: unknown;
		forward: boolean | undefined;
		constructor(readonly _animator: { _monsterInfos?: { name: string } }) {}
		moveTo(_x: number, _y: number, type?: unknown) {
			this.moved = type;
		}
		setSens(forward: boolean) {
			this.forward = forward;
		}
	}
	keepPacificaOnTheGround(Fighter);

	it.each([
		['pacifica', 'run', true],
		['wistiti', 'jump', false],
		[undefined, 'jump', false]
	])('%s vuelve a su sitio con «%s»', (name, moved, forward) => {
		const fighter = new Fighter(name ? { _monsterInfos: { name } } : {});
		fighter.moveTo(0, 0, 'jump');
		fighter.setSens(false);
		expect([fighter.moved, fighter.forward]).toEqual([moved, forward]);
	});

	it('la compilación lo pone en los luchadores del paquete', () => {
		expect(pluginOutput('fight/Fighter.js', 'export class Fighter extends Phys {}')).toContain(
			'keepPacificaOnTheGround(Fighter);'
		);
	});
});
