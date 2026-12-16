import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import { describe, expect, it } from 'vitest';

import { placeList } from '../../src/constants/place.js';

/** Tamaño del cuadro del mapa en la ficha del Dino (WorldMap.vue: 250 px de alto). */
const VIEW = { width: 300, height: 250 };
const ICON = 17;

const mapImage = (zone: string) => resolve(__dirname, `../../src/assets/map/map/${zone}.webp`);

/** Ancho y alto de una imagen .webp leyendo su cabecera. */
function webpSize(zone: string): [number, number] {
	const data = readFileSync(mapImage(zone));
	const at = data.indexOf('VP8');
	const kind = data.subarray(at, at + 4).toString();
	if (kind === 'VP8X') return [1 + data.readUIntLE(at + 12, 3), 1 + data.readUIntLE(at + 15, 3)];
	if (kind === 'VP8 ') return [data.readUInt16LE(at + 14) & 0x3fff, data.readUInt16LE(at + 16) & 0x3fff];
	const bits = data.readUInt32LE(at + 9);
	return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

/** Misma cuenta que WorldMap.vue (centerPos + parallax): ¿hay un punto del cuadro donde el mouse quede sobre el vecino? */
function reachableWithMouse(
	from: { posLeft: number; posTop: number; xFactor: number; yFactor: number },
	to: { posLeft: number; posTop: number },
	[width, height]: [number, number]
): boolean {
	const maxLeft = width - VIEW.width;
	const maxTop = height - VIEW.height;
	const left = Math.min(Math.max(from.posLeft - VIEW.width / 2, 0), maxLeft);
	const top = Math.min(Math.max(from.posTop - VIEW.height / 2, 0), maxTop);
	for (let mouseX = 0; mouseX <= VIEW.width; mouseX += 2) {
		for (let mouseY = 0; mouseY <= VIEW.height; mouseY += 2) {
			let x = Math.floor(-(VIEW.width / 2 - mouseX) / from.xFactor);
			let y = Math.floor(-(VIEW.height / 2 - mouseY) / from.yFactor);
			if (top + y < 0) y = -top;
			else if (top + y > maxTop) y = 0;
			if (left + x < 0) x = -left;
			else if (left + x > maxLeft) x = 0;
			const iconX = to.posLeft - left - x;
			const iconY = to.posTop - top - y;
			if (mouseX >= iconX && mouseX <= iconX + ICON && mouseY >= iconY && mouseY <= iconY + ICON) return true;
		}
	}
	return false;
}

describe('mapa del Dino con el mouse', () => {
	it('desde cada lugar se puede llevar el mouse hasta cada destino vecino del mismo mapa', () => {
		const unreachable: string[] = [];
		let checked = 0;
		for (const place of placeList) {
			const server = (placeListv2 as Record<number, { moves: Array<{ target: number }> } | undefined>)[place.placeId];
			if (!server) continue;
			// Zonas sin imagen propia (se dibujan con otra), fuera de esta comprobación.
			if (!existsSync(mapImage(String(place.map)))) continue;
			const size = webpSize(String(place.map));
			for (const move of server.moves) {
				const target = placeList.find(other => other.placeId === move.target);
				if (!target || target.map !== place.map) continue;
				checked++;
				if (!reachableWithMouse(place, target, size)) unreachable.push(`${place.name} -> ${target.name}`);
			}
		}
		expect(checked).toBeGreaterThan(100);
		expect(unreachable).toEqual([]);
	});
});
