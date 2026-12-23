/** What the monsters drawn at every instant share: curves between poses and parts that follow with some delay. */
export const radians = (degrees: number) => (degrees * Math.PI) / 180;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

export type PoseKey<Pose> = [frame: number, pose: Partial<Pose>];

/**
 * Smooth curve through the keys that never goes past them (Fritsch–Carlson).
 * What no key says stays as in `rest`; with a `period`, the end joins the start.
 */
export function poseCurve<Pose extends { [K in keyof Pose]: number }>(
	rest: Readonly<Pose>,
	keys: PoseKey<Pose>[],
	period?: number
): (frame: number) => Pose {
	const curves = (Object.keys(rest) as (keyof Pose)[]).flatMap(key => {
		let points = keys.flatMap(([frame, pose]): (readonly [number, number])[] =>
			pose[key] === undefined ? [] : [[frame, pose[key] as number]]
		);
		if (!points.length) return [];
		if (period !== undefined) {
			const shifted = (by: number) => points.map(([frame, value]) => [frame + by, value] as const);
			points = [...shifted(-period), ...points, ...shifted(period)];
		}
		const steps: number[] = [];
		const slopes: number[] = [];
		for (let i = 0; i < points.length - 1; i++) {
			steps[i] = points[i + 1]![0] - points[i]![0];
			slopes[i] = (points[i + 1]![1] - points[i]![1]) / steps[i]!;
		}
		const tangents = points.map((_, i) => {
			if (i === 0 || i === points.length - 1) return 0;
			const [before, after] = [slopes[i - 1]!, slopes[i]!];
			if (before * after <= 0) return 0;
			const [h0, h1] = [steps[i - 1]!, steps[i]!];
			return (3 * (h0 + h1)) / ((2 * h1 + h0) / before + (h1 + 2 * h0) / after);
		});
		return [{ key, points, steps, tangents }];
	});
	return frame => {
		const pose: Record<keyof Pose, number> = { ...rest };
		for (const { key, points, steps, tangents } of curves) {
			const last = points.length - 1;
			if (frame <= points[0]![0]) {
				pose[key] = points[0]![1];
				continue;
			}
			if (frame >= points[last]![0]) {
				pose[key] = points[last]![1];
				continue;
			}
			let i = 0;
			while (frame > points[i + 1]![0]) i++;
			const step = steps[i]!;
			const t = (frame - points[i]![0]) / step;
			const t2 = t * t;
			const t3 = t2 * t;
			pose[key] =
				(2 * t3 - 3 * t2 + 1) * points[i]![1] +
				(t3 - 2 * t2 + t) * step * tangents[i]! +
				(3 * t2 - 2 * t3) * points[i + 1]![1] +
				(t3 - t2) * step * tangents[i + 1]!;
		}
		return pose as Pose;
	};
}

export class Spring {
	value: number | undefined;
	speed = 0;
	constructor(
		private readonly stiffness: number,
		private readonly damping: number
	) {}
	step(goal: number, dt: number): number {
		const value = this.value ?? goal;
		const { stiffness: w, damping: z } = this;
		this.speed += (w * w * (goal - value) - 2 * z * w * this.speed) * dt;
		return (this.value = value + this.speed * dt);
	}
}
