import { expect, it, vi } from 'vitest';
import { fighterHover } from '../../src/fight/fighterHover.js';

it('tracks changing HP on a scaled arena, prioritizes portraits and cleans up', () => {
	vi.useFakeTimers();
	const canvas = document.createElement('canvas');
	canvas.width = 488;
	canvas.height = 300;
	canvas.getBoundingClientRect = () => new DOMRect(20, 40, 244, 150);
	const box = (edge: number) => ({
		worldVisible: true,
		getBounds: () => ({ contains: (x: number, y: number) => x <= edge && y === 20 })
	});
	const dino = { isDino: true, _name: '<A>', _life: 55, _maxLife: 110, body: box(100) };
	const other = { ...dino, _name: 'B', _slot: box(20), body: undefined };
	const stop = fighterHover(canvas, { _scene: { _fighters: [dino, other] } }, 'PV');
	try {
		const hover = (clientX: number) => {
			canvas.dispatchEvent(new MouseEvent('pointermove', { clientX, clientY: 50 }));
			vi.advanceTimersByTime(100);
		};
		const tip = document.querySelector<HTMLElement>('[role=tooltip]')!;
		hover(30);
		expect(tip.textContent).toBe('B · 55/110 PV');
		hover(60);
		expect(tip.textContent).toBe('<A> · 55/110 PV');
		expect(tip.childElementCount).toBe(0);
		dino._life = 0;
		vi.advanceTimersByTime(100);
		expect(tip.textContent).toBe('<A> · 0/110 PV');
		hover(80);
		expect(tip.hidden).toBe(true);
		canvas.dispatchEvent(new Event('pointerleave'));
		expect(vi.getTimerCount()).toBe(0);
	} finally {
		stop();
		vi.useRealTimers();
	}
	expect(document.querySelector('[role=tooltip]')).toBeNull();
});
