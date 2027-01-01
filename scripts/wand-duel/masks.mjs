// The mask of the masked Korgon of the animation package, painted in the color of each element.
import { WANDS } from './wands.mjs';

const MASK =
	'M3.35 -0.05 Q4.15 0.85 5.1 1.15 L6.45 1.55 Q7.15 1.75 7.15 2.1 L6.55 3.05 Q5.85 3.75 5.05 3.8 L-1.15 3.25 -3.0 1.8 -4.25 1.3 -5.75 1.1 -6.6 0.8 Q-7.15 0.1 -7.15 -1.15 -7.15 -3.3 -5.8 -3.7 L-4.85 -3.85 Q-3.9 -4.0 -3.2 -3.2 -2.15 -2.2 -1.5 -2.2 L-0.75 -2.35 0.2 -2.4 Q0.75 -2.45 1.85 -1.4 L3.35 -0.05Z';
// Below this line it is in the shade of the brow, as the other drawings of the Korgon.
const SHADE =
	'M-7.15 -1.15 Q-6.4 -0.5 -4.9 -0.35 L-2.6 0.1 Q-1.2 0.7 -0.2 1.6 L4.2 2.6 7.15 2.1 6.55 3.05 Q5.85 3.75 5.05 3.8 L-1.15 3.25 -3.0 1.8 -4.25 1.3 -5.75 1.1 -6.6 0.8 Q-7.15 0.1 -7.15 -1.15Z';
const LIGHT = 'M-6.1 -2.7 Q-5.4 -3.3 -4.4 -3.1 M0.1 -1.75 Q0.8 -1.6 1.5 -0.9';

const COLORS = {
	fire: ['#E3301C', '#A8140F', '#FF8A5C', '#4A0705'],
	water: ['#2F8BE8', '#1A57AE', '#9AD4FF', '#0A2350'],
	lightning: ['#FFD21F', '#D9920B', '#FFF6B0', '#5E3703'],
	wood: ['#4FA82A', '#2C6D17', '#B4E37A', '#12340A'],
	air: ['#CFC8F4', '#9A8FD2', '#F4F1FF', '#453D78']
};

export const MASKS = Object.fromEntries(
	Object.keys(WANDS).map(element => {
		const [base, shade, light, line] = COLORS[element];
		return [
			element,
			{
				offset: { x: 8.15, y: 4.85 },
				svg:
					`<svg xmlns="http://www.w3.org/2000/svg" width="16.3px" height="9.65px" viewBox="-8.15 -4.85 16.3 9.65">` +
					`<path d="${MASK}" fill="${base}"/><path d="${SHADE}" fill="${shade}"/>` +
					`<path d="${LIGHT}" fill="none" stroke="${light}" stroke-width=".55" stroke-linecap="round"/>` +
					`<path d="${MASK}" fill="none" stroke="${line}" stroke-width=".4" stroke-linejoin="round"/></svg>`
			}
		];
	})
);
