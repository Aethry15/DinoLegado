interface Target {
	worldVisible: boolean;
	getBounds(): { contains(x: number, y: number): boolean };
}

interface Dino {
	id: number;
	isDino: boolean;
	_name: string;
	_life: number;
	_maxLife: number;
	_slot?: Target;
	body?: Target;
}

interface Replay {
	_scene?: { _fighters?: Dino[] };
}

export function fighterHover(
	canvas: HTMLCanvasElement,
	replay: Replay,
	unit: string,
	breeds: ReadonlyMap<number, string>
) {
	const tip = document.createElement('div');
	tip.setAttribute('role', 'tooltip');
	tip.style.cssText =
		'position:fixed;pointer-events:none;z-index:10000;background:rgba(42,17,5,.51);color:#fff9e8;border:1px solid #ffd98777;border-radius:4px;padding:3px 6px;font:10px Verdana,sans-serif;text-shadow:0 1px 2px #1f0b00,0 0 2px #1f0b00;max-width:min(135px,50vw);overflow-wrap:anywhere';
	const title = document.createElement('div');
	title.style.cssText = 'color:#ffe394;font:bold 11px/1.2 Verdana,sans-serif;';
	const details = document.createElement('div');
	details.style.cssText = 'font-weight:normal;white-space:pre-line;line-height:1.2';
	tip.append(title, details);
	tip.hidden = true;
	document.body.appendChild(tip);
	let timer: number | undefined;
	let x = 0;
	let y = 0;

	let selected: Dino | undefined;
	function refresh() {
		const dino = selected;
		if (!dino) return;
		const race = breeds.get(dino.id);
		const text = (race ? race + '\n' : '') + unit + ': ' + dino._life + '/' + dino._maxLife;
		if (!tip.hidden && title.textContent === dino._name && details.textContent === text) return;
		if (title.textContent !== dino._name) title.textContent = dino._name;
		if (details.textContent !== text) details.textContent = text;
		tip.hidden = false;
		tip.style.left = Math.max(4, Math.min(x + 10, window.innerWidth - tip.offsetWidth - 6)) + 'px';
		tip.style.top = (y > tip.offsetHeight + 22 ? y - tip.offsetHeight - 20 : y + 12) + 'px';
	}

	function hide() {
		window.clearInterval(timer);
		timer = undefined;
		selected = undefined;
		tip.hidden = true;
	}

	function select(event: MouseEvent) {
		const previous = selected;
		hide();
		if (event.target !== canvas) return;
		x = event.clientX;
		y = event.clientY;
		const rect = canvas.getBoundingClientRect();
		const px = ((x - rect.left) * canvas.width) / rect.width;
		const py = ((y - rect.top) * canvas.height) / rect.height;
		const team = replay._scene?._fighters;
		const hit = (target?: Target) => target?.worldVisible && target.getBounds().contains(px, py);
		const dino =
			team?.find(d => d.isDino && hit(d._slot)) ??
			team
				?.slice()
				.reverse()
				.find(d => d.isDino && hit(d.body));
		if (!dino || previous === dino) return;
		selected = dino;
		refresh();
		timer = window.setInterval(refresh, 150);
	}

	document.addEventListener('click', select, true);
	window.addEventListener('blur', hide);
	window.addEventListener('scroll', hide, true);
	window.addEventListener('resize', hide);
	return () => {
		hide();
		tip.remove();
		document.removeEventListener('click', select, true);
		window.removeEventListener('blur', hide);
		window.removeEventListener('scroll', hide, true);
		window.removeEventListener('resize', hide);
	};
}
