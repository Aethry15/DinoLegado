import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { describe, expect, it } from 'vitest';

import { dojoChampion } from '../../dojoChampion';
import { resolveFightingPlace } from '../../src/fight/transpileFight';
import { LivingBody, PARTS } from '../../src/fight/wistiti/body';
import type { MoveName } from '../../src/fight/wistiti/moves';
import { MOVES } from '../../src/fight/wistiti/moves';
import pieces from '../../src/fight/wistiti/pieces.json';
import { installWistiti } from '../../src/fight/wistiti/wistiti';

const client = resolve(import.meta.dirname, '../..');
const island = Object.values(placeListv2).filter(place => place.map === MapZone.JAZZ && !('gotoPlaceId' in place));

/** Size of a lossy WebP, from its first frame. */
function sizeOf(file: string) {
	const data = readFileSync(file);
	const start = data.indexOf(Buffer.from([0x9d, 0x01, 0x2a]));
	return [data.readUInt16LE(start + 3) & 0x3fff, data.readUInt16LE(start + 5) & 0x3fff];
}

describe('combates en la Isla de Jazz', () => {
	it('cada lugar pelea en su propio escenario, del tamaño que espera el juego', () => {
		expect(island).toHaveLength(8);
		for (const place of island) {
			expect(resolveFightingPlace(place.placeId)?.bg).toBe(place.name);
			const file = resolve(client, `src/assets/background/jazz/${place.name}.webp`);
			expect(existsSync(file), place.name).toBe(true);
			expect(sizeOf(file), place.name).toEqual([420, 320]);
		}
	});

	it('la compilación añade los ocho escenarios al paquete de animaciones', () => {
		const plugin = dojoChampion() as unknown as {
			configResolved(config: { root: string }): void;
			transform(this: object, code: string, id: string): { code: string };
		};
		plugin.configResolved({ root: client });
		const id = resolve(client, 'node_modules/@eternaltwin/dinorpg_animations/src/gfx/backgrounds.js');
		const context = { addWatchFile: () => undefined, error: (message: string) => expect.unreachable(message) };
		const { code } = plugin.transform.call(context, "export const ref = { dojo_champion: { png: 'x' } };", id);
		for (const place of island) expect(code).toContain(`\n${place.name}: {"webp":"`);
	});
});

const moves = Object.keys(MOVES) as MoveName[];

describe('el cuerpo del Wistiti', () => {
	it('tiene el dibujo de cada una de sus piezas', () => {
		expect(PARTS.filter(([, piece]) => !(piece in pieces))).toEqual([]);
		expect(new Set(PARTS.map(([part]) => part)).size).toBe(PARTS.length);
	});

	it.each(moves)('coloca todas las piezas en cada instante de «%s», sin hundirse en el suelo', move => {
		const body = new LivingBody();
		body.change(move);
		for (let frame = 0; frame < MOVES[move].frames; frame += 0.5) {
			body.advance(frame, 1 / 60);
			const placed = new Set<string>();
			body.draw(
				(part, x, y, ...rest) => {
					placed.add(part);
					expect([x, y, ...rest].every(Number.isFinite), `${part} ${frame}`).toBe(true);
					if (/^(pie|puno|cola)/u.test(part)) expect(y, `${part} ${frame}`).toBeLessThan(1);
				},
				part => placed.add(part)
			);
			expect(placed.size).toBe(PARTS.length);
		}
	});

	it('se mueve de forma continua al pasar de un movimiento a otro', () => {
		const body = new LivingBody();
		const head = () => {
			let at = [0, 0];
			body.draw(
				(part, x, y) => {
					if (part === 'mechon') at = [x, y];
				},
				() => undefined
			);
			return at;
		};
		for (const move of ['run', 'attack', 'stand', 'walk', 'stand'] as const) {
			let before = head();
			body.change(move);
			for (let frame = 0; frame < MOVES[move].frames; frame++) {
				body.advance(frame, 1 / 30);
				const now = head();
				// One frame of its fastest punch moves the head about 5 px.
				expect(Math.hypot(now[0]! - before[0]!, now[1]! - before[1]!), `${move} ${frame}`).toBeLessThan(9);
				before = now;
			}
		}
	});

	it('contraataca con el gancho si acaba de recibir un golpe', () => {
		const part = () => ({ visible: true, position: { set() {} }, scale: { set() {} } });
		class Sprite {
			playing = true;
			_time = 0;
			_tickRate = 1000 / 40;
			_currentAnim = '';
			_monsterInfos: unknown;
			_body = {
				_parts: Object.fromEntries(PARTS.map(([name]) => [name, part()])),
				_scale: 1,
				_playing: false,
				_currentIdx: 0,
				getCurrentIdx: () => 0
			};
			playAnim(name: string) {
				this._currentAnim = `wistiti_${name}`;
			}
			update(_elapsed: number) {}
		}
		const monsters = { singmu: {} } as unknown as Parameters<typeof installWistiti>[1];
		installWistiti(Sprite, monsters, {});
		const sprite = new Sprite();
		sprite._monsterInfos = monsters.wistiti;
		sprite.playAnim('attack');
		expect(sprite._currentAnim).toBe('wistiti_attack');
		sprite.playAnim('hit');
		sprite.update(100);
		sprite.playAnim('attack');
		expect(sprite._currentAnim).toBe('wistiti_counter');
		sprite.playAnim('stand');
		for (let i = 0; i < 30; i++) sprite.update(50);
		sprite.playAnim('attack');
		expect(sprite._currentAnim).toBe('wistiti_attack');

		const other = new Sprite();
		other._monsterInfos = {};
		other.playAnim('hit');
		other.playAnim('attack');
		expect(other._currentAnim).toBe('wistiti_attack');
	});
});
