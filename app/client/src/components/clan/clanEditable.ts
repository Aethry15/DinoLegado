import { clanLink, type ClanBlock, type ClanRun } from '@dinorpg/core/models/clan/pageDocument.js';
type Marks = Omit<ClanRun, 'text'>;
function hex(color: string) {
	if (/^#[a-f\d]{6}$/i.test(color)) return color;
	const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
	return rgb
		? '#' +
				rgb
					.slice(1)
					.map(n => Number(n).toString(16).padStart(2, '0'))
					.join('')
		: null;
}
// Read only the small set of marks produced by the toolbar. Never serialize browser HTML.
export function extractBlocks(root: HTMLElement) {
	const blocks: ClanBlock[] = [];
	let current: ClanBlock | undefined;
	function start(center: boolean) {
		current = center ? { center: true, runs: [] } : { runs: [] };
		blocks.push(current);
		return current;
	}
	function walk(node: Node, marks: Marks, center: boolean) {
		if (node.nodeType === Node.TEXT_NODE) {
			const lines = (node.textContent ?? '').split(/\r\n?|\n/);
			lines.forEach((text, i) => {
				if (i) start(center);
				if (text) (current ?? start(center)).runs.push({ text, ...marks });
			});
			return;
		}
		if (!(node instanceof HTMLElement)) return;
		const tag = node.tagName;
		if (node instanceof HTMLImageElement) {
			const icon = node.dataset.clanIcon;
			if (icon) (current ?? start(center)).runs.push({ text: '', icon });
			else if (node.hasAttribute('data-clan-photo'))
				(current ?? start(center)).runs.push({ text: '', photo: node.src });
			return;
		}
		if (tag === 'BR') {
			if (!current || node.nextSibling) start(center);
			return;
		}
		if (!['DIV', 'P', 'B', 'STRONG', 'I', 'EM', 'U', 'FONT', 'SPAN', 'A'].includes(tag)) return;
		const block = tag === 'DIV' || tag === 'P';
		const next = { ...marks };
		if (block) {
			center = (node.style.textAlign || node.getAttribute('align')) === 'center';
			if (!node.firstElementChild?.matches('div,p') || node.firstChild !== node.firstElementChild) start(center);
			else current = undefined;
		}
		if (tag === 'B' || tag === 'STRONG' || node.style.fontWeight === 'bold' || Number(node.style.fontWeight) >= 600)
			next.b = true;
		if (tag === 'I' || tag === 'EM' || node.style.fontStyle === 'italic') next.i = true;
		if (tag === 'U' || node.style.textDecoration.includes('underline')) next.u = true;
		const color = hex(node.style.color || node.getAttribute('color') || '');
		if (color) next.color = color;
		const href = tag === 'A' && clanLink(node.getAttribute('href'));
		if (href) next.href = href;
		node.childNodes.forEach(child => walk(child, next, center));
		if (block) current = undefined;
	}
	root.childNodes.forEach(child => walk(child, {}, root.style.textAlign === 'center'));
	return blocks.length ? blocks : [{ runs: [] }];
}
