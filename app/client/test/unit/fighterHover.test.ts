import { expect, it, vi } from 'vitest';
import { fighterHover } from '../../src/fight/fighterHover.js';

it('tracks changing HP on a scaled arena, prioritizes portraits and cleans up', () => {
	vi.useFakeTimers();
	const canvas = document.createElement('canvas');
	document.body.appendChild(canvas);
	canvas.width = 488;
	canvas.height = 300;
	canvas.getBoundingClientRect = () => new DOMRect(20, 40, 244, 150);
	const box = (edge: number) => ({
		worldVisible: true,
		getBounds: () => ({ contains: (x: number, y: number) => x <= edge && y === 20 })
	});
	const dino = { id: 1, isDino: true, _name: '<A>', _life: 55, _maxLife: 110, body: box(100) };
	const other = { ...dino, id: 2, _name: 'B', _slot: box(20), body: undefined };
	const stop = fighterHover(canvas, { _scene: { _fighters: [dino, other] } }, 'PV', new Map([[1, 'Moueffe']]));
	try {
		const select = (clientX: number) => {
			canvas.dispatchEvent(new MouseEvent('click', { clientX, clientY: 50 }));
			vi.advanceTimersByTime(100);
		};
		const tip = document.querySelector<HTMLElement>('[role=tooltip]')!;
		select(30);
		expect(tip.lastElementChild?.textContent).toBe('PV: 55/110');
		select(60);
		expect(tip.firstElementChild?.textContent).toBe('<A>');
		expect(tip.firstElementChild?.childElementCount).toBe(0);
		dino._life = 32;
		vi.advanceTimersByTime(200);
		expect(tip.lastElementChild?.textContent).toBe('Moueffe\nPV: 32/110');
		dino._life = 47;
		vi.advanceTimersByTime(200);
		expect(tip.lastElementChild?.textContent).toBe('Moueffe\nPV: 47/110');
		dino._life = 0;
		vi.advanceTimersByTime(200);
		expect(tip.lastElementChild?.textContent).toBe('Moueffe\nPV: 0/110');
		select(80);
		expect(tip.hidden).toBe(true);
		select(60);
		select(60);
		expect(tip.hidden).toBe(true);
		expect(vi.getTimerCount()).toBe(0);
	} finally {
		stop();
		canvas.remove();
		vi.useRealTimers();
	}
	expect(document.querySelector('[role=tooltip]')).toBeNull();
});
