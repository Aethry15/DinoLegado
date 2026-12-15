/** Where the content sits inside its view: its top left corner, in pixels, and its size. */
export type PanZoomState = { x: number; y: number; scale: number };

/**
 * Keeps the content over the view: it never leaves a gap at an edge, and it is centred along a side
 * where it is smaller than the view. `above` is what sticks out of its top edge and must be reachable.
 */
export function clampPan(
	state: PanZoomState,
	view: { width: number; height: number },
	content: number,
	above = 0
): PanZoomState {
	const size = content * state.scale;
	const clamp = (offset: number, room: number, most: number) =>
		size <= room ? (room - size) / 2 : Math.min(most, Math.max(room - size, offset));
	return {
		scale: state.scale,
		x: clamp(state.x, view.width, 0),
		y: clamp(state.y, view.height, above * state.scale)
	};
}

/** Changes the scale and keeps the point of the content under (`atX`, `atY`) where it is. */
export function zoomAt(state: PanZoomState, scale: number, atX: number, atY: number): PanZoomState {
	const ratio = scale / state.scale;
	return { scale, x: atX - (atX - state.x) * ratio, y: atY - (atY - state.y) * ratio };
}

/** A finger that moves less than this is a tap. */
const TAP_PX = 8;
const MAX_SCALE = 1.8;

export type PanZoom = {
	/** Brings a point of the content (in its own pixels) to the middle of the view. */
	centre(x: number, y: number): void;
	destroy(): void;
};

/**
 * Moves a square content freely inside its view, like a map: one finger drags it in any direction, two
 * fingers bring it closer or further. It only changes the content's transform, so nothing is redrawn.
 */
export function panZoom(view: HTMLElement, content: HTMLElement, startScale: number, above = 0): PanZoom {
	const size = content.offsetWidth;
	const minScale = () => Math.min(1, view.clientWidth / size);
	const pointers = new Map<number, { x: number; y: number }>();
	let state: PanZoomState = { x: 0, y: 0, scale: Math.max(minScale(), startScale) };
	let travelled = 0;

	const apply = (next: PanZoomState) => {
		state = clampPan(next, { width: view.clientWidth, height: view.clientHeight }, size, above);
		content.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
	};
	const gesture = () => {
		const [a, b] = [...pointers.values()];
		if (!b) return { x: a.x, y: a.y, gap: 0 };
		return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
	};
	const down = (event: PointerEvent) => {
		if (pointers.size === 0) travelled = 0;
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
	};
	const move = (event: PointerEvent) => {
		if (!pointers.has(event.pointerId)) return;
		const before = gesture();
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		const after = gesture();
		travelled += Math.hypot(after.x - before.x, after.y - before.y) + Math.abs(after.gap - before.gap);
		if (travelled < TAP_PX) return;
		// The drag goes on even if the finger leaves the view.
		if (!view.hasPointerCapture(event.pointerId)) view.setPointerCapture(event.pointerId);
		const box = view.getBoundingClientRect();
		let next = { ...state, x: state.x + after.x - before.x, y: state.y + after.y - before.y };
		if (before.gap > 0 && after.gap > 0) {
			const scale = Math.min(MAX_SCALE, Math.max(minScale(), (state.scale * after.gap) / before.gap));
			next = zoomAt(next, scale, after.x - box.left, after.y - box.top);
		}
		apply(next);
	};
	const up = (event: PointerEvent) => void pointers.delete(event.pointerId);
	// Letting go after a drag must not select or move the Dinoz under the finger.
	const click = (event: MouseEvent) => {
		if (travelled < TAP_PX) return;
		travelled = 0;
		event.stopPropagation();
		event.preventDefault();
	};

	view.addEventListener('pointerdown', down);
	view.addEventListener('pointermove', move);
	view.addEventListener('pointerup', up);
	view.addEventListener('pointercancel', up);
	view.addEventListener('click', click, true);
	apply(state);
	return {
		centre(x, y) {
			apply({ ...state, x: view.clientWidth / 2 - x * state.scale, y: view.clientHeight / 2 - y * state.scale });
		},
		destroy() {
			view.removeEventListener('pointerdown', down);
			view.removeEventListener('pointermove', move);
			view.removeEventListener('pointerup', up);
			view.removeEventListener('pointercancel', up);
			view.removeEventListener('click', click, true);
			content.style.transform = '';
		}
	};
}
