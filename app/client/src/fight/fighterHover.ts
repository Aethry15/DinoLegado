interface Target {
	worldVisible: boolean;
	getBounds(): { contains(x: number, y: number): boolean };
}

interface Dino {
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

export function fighterHover(canvas: HTMLCanvasElement, replay: Replay, unit: string) {
	const tip = document.createElement('div');
	tip.setAttribute('role', 'tooltip');
	tip.style.cssText =
		'position:fixed;pointer-events:none;z-index:10000;background:#57230ef5;color:#fff2cc;border:1px solid #ffce68;border-radius:5px;padding:5px 10px;font:bold 13px Verdana;box-shadow:0 2px 6px #30110066;max-width:75vw;overflow-wrap:anywhere';
	tip.hidden = true;
	document.body.appendChild(tip);
	let timer: number | undefined;
	let x = 0;
	let y = 0;

	function refresh() {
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
		if (!dino) {
			tip.hidden = true;
			return;
		}
		const text = dino._name + ' · ' + dino._life + '/' + dino._maxLife + ' ' + unit;
		if (tip.textContent !== text) tip.textContent = text;
		tip.hidden = false;
		tip.style.left = Math.max(4, Math.min(x + 10, window.innerWidth - tip.offsetWidth - 6)) + 'px';
		tip.style.top = (y > tip.offsetHeight + 14 ? y - tip.offsetHeight - 12 : y + 12) + 'px';
	}

	function hide() {
		window.clearInterval(timer);
		timer = undefined;
		tip.hidden = true;
	}

	function move(event: PointerEvent) {
		x = event.clientX;
		y = event.clientY;
		if (timer === undefined) {
			refresh();
			timer = window.setInterval(refresh, 100);
		}
	}

	canvas.addEventListener('pointermove', move);
	canvas.addEventListener('pointerdown', move);
	canvas.addEventListener('pointerleave', hide);
	canvas.addEventListener('pointercancel', hide);
	window.addEventListener('blur', hide);
	return () => {
		hide();
		tip.remove();
		canvas.removeEventListener('pointermove', move);
		canvas.removeEventListener('pointerdown', move);
		canvas.removeEventListener('pointerleave', hide);
		canvas.removeEventListener('pointercancel', hide);
		window.removeEventListener('blur', hide);
	};
}
