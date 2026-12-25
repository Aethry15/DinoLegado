import type { Knot } from './body.ts';

const { sin, cos, atan2, hypot, min, max, abs, exp } = Math;

interface VertexBuffer {
	data: ArrayLike<number> & { [index: number]: number };
	update(): void;
}
interface RopeGeometry {
	getBuffer(name: string): VertexBuffer;
	updateVertices(): void;
}
/** What is used of `SimpleRope`, from the Pixi of the animation package. */
export interface PixiRope {
	autoUpdate: boolean;
	geometry: RopeGeometry;
}
export type PixiRopeClass = new (texture: unknown, points: { x: number; y: number }[]) => PixiRope;

/** Drawing that is bent: where its line starts and its size, in pixels of the fight. */
export interface Strip {
	x: number;
	y: number;
	w: number;
	h: number;
}

/**
 * A drawing bent along a line. Pixi's rope keeps the same width everywhere and crosses itself in a tight bend; here
 * the inner side of a bend is squeezed instead.
 */
export class BentDrawing {
	readonly rope: PixiRope;
	private line: readonly Knot[] = [];
	private thickness = 1;
	private size = 1;

	constructor(
		Rope: PixiRopeClass,
		texture: unknown,
		knots: number,
		private readonly strip: Strip
	) {
		this.rope = new Rope(
			texture,
			Array.from({ length: knots }, () => ({ x: 0, y: 0 }))
		);
		// The line only changes in `follow`, except when the texture ends loading.
		this.rope.autoUpdate = false;
		this.rope.geometry.updateVertices = () => this.place();
	}

	follow(line: readonly Knot[], thickness: number, size: number) {
		this.line = line;
		this.thickness = thickness;
		this.size = size;
		this.place();
	}

	private place() {
		const { line, size, strip } = this;
		if (!line.length) return;
		const { geometry } = this.rope;
		const vertices = geometry.getBuffer('aVertexPosition');
		const texture = geometry.getBuffer('aTextureCoord');
		const last = line.length - 1;
		const at = <T>(list: readonly T[], i: number) => list[max(0, min(last, i))]!;
		const angles = line.map((_, i) => {
			const [a, b] = [at(line, i - 1), at(line, i + 1)];
			return atan2(b[1] - a[1], b[0] - a[0]);
		});
		const bends = line.map((_, i) => {
			const [a, b] = [at(line, i - 1), at(line, i + 1)];
			const turn = at(angles, i + 1) - at(angles, i - 1);
			return atan2(sin(turn), cos(turn)) / (hypot(b[0] - a[0], b[1] - a[1]) * size || 1);
		});
		const top = -strip.y * size * this.thickness;
		const bottom = (strip.h - strip.y) * size * this.thickness;
		const sides = line.map((_, i) => {
			const bend = [1, 2, 3, 2, 1].reduce((sum, weight, k) => sum + at(bends, i + k - 2) * weight, 0) / 9;
			const radius = 0.9 / max(1e-6, abs(bend));
			const squeeze = (side: number) => {
				if (side * bend <= 0 || abs(side) <= radius * 0.6) return side;
				const inner = radius * 0.6 + radius * 0.4 * (1 - exp(-(abs(side) - radius * 0.6) / (radius * 0.4)));
				return side < 0 ? -inner : inner;
			};
			return [squeeze(top), squeeze(bottom)] as const;
		});
		const smooth = (i: number, side: 0 | 1) =>
			[1, 2, 3, 2, 1].reduce((sum, weight, k) => sum + at(sides, i + k - 2)[side] * weight, 0) / 9;

		line.forEach(([x, y, column], i) => {
			const [normalX, normalY] = [-sin(angles[i]!), cos(angles[i]!)];
			const u = (column + strip.x) / strip.w;
			([0, 1] as const).forEach(side => {
				const offset = smooth(i, side);
				const k = i * 4 + side * 2;
				vertices.data[k] = x * size + normalX * offset;
				vertices.data[k + 1] = y * size + normalY * offset;
				texture.data[k] = u;
				texture.data[k + 1] = side;
			});
		});
		vertices.update();
		texture.update();
	}
}
