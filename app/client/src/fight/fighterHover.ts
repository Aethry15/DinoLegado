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
		'position:fixed;pointer-events:none;z-index:10000;background:linear-gradient(125deg,rgba(95,43,20,.83),rgba(53,20,9,.72));color:#fff6df;border:1px solid #f4c36b;border-radius:7px;padding:7px 12px;font:bold 12px Verdana,sans-serif;text-shadow:0 1px 2px #321505;box-shadow:inset 0 0 0 2px #511b0866,0 2px 6px #30110055;max-width:75vw;overflow-wrap:anywhere';
	const title = document.createElement('div');
	title.style.cssText =
		'color:#ffe393;font-size:14px;line-height:1.25;padding-bottom:3px;margin-bottom:3px;border-bottom:1px solid #ffd58277;';
	const details = document.createElement('div');
	details.style.cssText = 'font-weight:normal;white-space:pre-line;line-height:1.45';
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
