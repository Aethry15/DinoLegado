import type { Wand } from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { air, AIR_LIGHTS } from './magic/air';
import { band, between, fill, glow, type Ink, ink, Motes, type Point, sway, WHITE, within } from './magic/brush';
import { fire, FIRE_LIGHTS } from './magic/fire';
import { lightning, LIGHTNING_LIGHTS } from './magic/lightning';
import { flash, type Flight, gleam, type Magic, shot } from './magic/magic';
import { ray, RAY_LIGHTS } from './magic/ray';
import { water, WATER_LIGHTS } from './magic/water';
import { wood, WOOD_LIGHTS } from './magic/wood';

export type Spell = Wand | 'korgon';

/** Body, light and heart of each magic. */
export const LIGHTS: Record<Spell, readonly [Ink, Ink, Ink]> = {
	fire: FIRE_LIGHTS,
	water: WATER_LIGHTS,
	lightning: LIGHTNING_LIGHTS,
	wood: WOOD_LIGHTS,
	air: AIR_LIGHTS,
	korgon: RAY_LIGHTS
};

/** The light that gathers at the tip of a wand until the spell leaves. */
export function gather(spell: Spell, tip: () => Point, lasts: number, size: number): Magic {
	const [body, light, heart] = LIGHTS[spell];
	let time = 0;
	return {
		move: frames => (time += frames) < lasts,
		paint(brush) {
			const at = tip();
			const ready = time / lasts;
			const beat = 1 + 0.12 * sway(time * 1.1);
			glow(brush, at, (10 + 22 * ready) * size * beat, light, 0.35 + 0.45 * ready);
			// Threads of light that come from around, each one in its turn.
			for (let i = 0; i < 10; i++) {
				const age = (ready * 1.9 + i * 0.37) % 1;
				const far = (u: number) => 27 * size * (1 - Math.min(1, age + u * 0.3)) ** 1.25 + 1.5;
				const turn = (u: number) => i * 2.4 + 2.1 * (age + u * 0.3);
				const beads = Array.from({ length: 7 }, (_, n) => {
					const u = n / 6;
					return {
						x: at.x + Math.cos(turn(u)) * far(u),
						y: at.y + Math.sin(turn(u)) * far(u) * 0.9,
						half: 1.1 * size * u * (1 - u * 0.25)
					};
				});
				const alpha = Math.min(1, age * 4) * Math.min(1, ready * 5);
				band(brush, beads, 1.9);
				fill(brush, ink(body, 0.5 * alpha));
				band(brush, beads);
				fill(brush, ink(i % 2 ? heart : light, alpha));
			}
			glow(brush, at, (4 + 8.5 * ready) * size * beat, heart, 1);
			glow(brush, at, (2 + 5.5 * ready) * size * beat, WHITE, 1);
		}
	};
}

/** The blink of the wand when the spell leaves. */
export function release(spell: Spell, at: Point, size: number): Magic {
	const [, light, heart] = LIGHTS[spell];
	const motes = new Motes();
	motes.add(flash(light), at, { life: 7, size: 32 * size });
	motes.add(gleam(heart, 7), at, { life: 6, size: 26 * size, turn: between(0, 1) });
	return {
		move(frames) {
			motes.move(frames);
			return motes.any;
		},
		paint: front => motes.paint(front)
	};
}

/** Frames from the wand to a target that is that far: what is light is there at once. */
export const travel = (spell: Spell, way: number) =>
	spell === 'lightning' ? 3 : spell === 'korgon' ? 4 : within(8, way / 19, 17);

export const SPELLS: Record<Spell, (flight: Flight) => Magic> = {
	fire: shot(fire),
	water: shot(water),
	wood: shot(wood),
	air: shot(air),
	lightning,
	korgon: ray
};
