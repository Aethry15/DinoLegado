// Efectos del taller. Los PV mostrados se calculan a partir del instante consultado.
function bolt(x, y, dir, tones, strength = 1) {
	group(x, y, 0, strength, () => {
		g.scale(dir, 1);
		path('M-37 -2L-12 -5L-21 -9L3 -6Q14 0 3 6L-24 8L-11 4Z', tones[4], tones[2], 0.9);
		path('M-22 0L2 -4L6 0L1 4Z', tones[6]);
		ellipse(1, 0, 3, 3, '#fffbea');
	});
}
function sparkle(x, y, r, t, color) {
	group(x, y, t, r, () => path('M0 -1L.23 -.23L.86 0L.23 .23L0 1L-.23 .23L-.86 0L-.23 -.23Z', color));
}
function aftermath(p, u) {
	if (u >= 0 && u < 0.85) {
		for (let i = 0; i < 4; i++) {
			const q = clamp((u - i * 0.035) / 0.7);
			if (q === 0 || q === 1) continue;
			const x = 167 - (17 + i * 10) * q + 5 * sin(q * 9 + i);
			const y = 211 - 14 * p.s - (25 + i * 8) * sin(pi * q) + 10 * q;
			group(x, y, 2 * i + q * 4, 1 - q * q, () => {
				path('M-6 2Q-5 -4 8 -3Q5 0 4 0L6 0Q2 4 -6 2', plume('#ffc249'), plume('#a84a1a'), 0.85);
				path('M-8 3L4 -1', 'transparent', plume('#ffe27d'), 0.75);
			});
		}
	}
	if (p.defeated && u > 0.89) {
		const q = clamp((u - 0.89) / 1.23);
		group(p.x + 6 * sin(8 * q), p.y - 9 - 79 * q, 0.15 * sin(tau * q), 1, () => {
			g.globalAlpha = 0.84 * sin(pi * q);
			path('M0 -8Q10 -8 6 2Q1 10 7 18Q-12 8 -7 -3Q-5 -8 0 -8', '#fffef1', '#acddff', 1);
			for (const x of [-2.5, 2.5]) ellipse(x, -1, 1, 1.8, '#665578');
		});
	}
}
// El polvo queda detrás del movimiento, también al regresar al puesto.
function trail(p, t) {
	if (!p.rush) return;
	group(p.x, p.shadowY, 0, p.s, () => {
		g.scale(Math.sign(p.rush), 1);
		for (let j = 0; j < 4; j++) {
			const age = (t * 5 + j / 4) % 1;
			g.globalAlpha = 0.62 * Math.abs(p.rush) * (1 - age);
			ellipse(-10 - 28 * age, -1 - (3 + j) * age, 1.6 + 2 * age, 1 + age, j % 2 ? '#fff2c5' : '#d49953');
		}
	});
}
function effects(p, t) {
	const u = p.impact,
		tones = activePlumage.tones;
	if (p.dust >= 0 && p.dust < 0.39) {
		const a = p.dust / 0.39;
		for (const dir of [-1, 1])
			for (let i = 0; i < 3; i++) {
				group(p.x + dir * (8 + (i + 1) * a * 8), 211 - i * 2 - 5 * sin(a * pi), 0, 1, () => {
					g.globalAlpha = (1 - a) * 0.54;
					ellipse(0, 0, 4 + 4 * a, 2 + 3 * a, '#ffebc2', '#a26440', 0.7);
				});
			}
	}
	if (p.condition && p.intensity > 0) {
		for (let i = 0; i < 3; i++) {
			const phase = (t + i / 3) % 1;
			g.save();
			if (p.condition === 'sleep') {
				g.globalAlpha = p.intensity * sin(pi * phase);
				g.font = 'bold ' + (7 + phase * 7) + 'px Georgia';
				g.fillStyle = '#fffbd8';
				g.strokeStyle = '#53384c';
				g.lineWidth = 2;
				const x = p.x + 6 + phase * 13,
					y = p.y - p.s * 14 - 26 * phase;
				g.strokeText('Z', x, y);
				g.fillText('Z', x, y);
			} else {
				g.globalAlpha = p.intensity;
				const x = p.x + 14 * cos(phase * tau),
					y = p.y - p.s * 15 + 3 * sin(phase * tau);
				ellipse(x, y, 3, 3, '#9654cf', '#633975', 0.8);
				ellipse(x - 1, y - 1, 1, 1, '#ffe1ff');
			}
			g.restore();
		}
	}
	if (p.charge > 0) {
		for (let i = 0; i < 7; i++) {
			const a = t * 5 + (tau * i) / 7;
			sparkle(p.x + cos(a) * 22 * p.s, p.y + sin(a) * 19 * p.s, 4 * p.charge, a, tones[6]);
		}
		group(p.x + 22 * p.s, p.y - 4, 0, p.charge, () => {
			ellipse(0, 0, 8 + sin(15 * t), 8 + sin(15 * t), tones[4], tones[1], 1);
			ellipse(0, 0, 6, 6, tones[6]);
			sparkle(0, 0, 9, t * 3, '#fff');
		});
	}
	if (p.projectile > 0 && p.projectile < 1) {
		const q = p.projectile,
			x = 167 + 21 * p.s;
		bolt(x + (p.hitX - x) * q, p.y + (p.hitY - p.y) * q - 9 * sin(pi * q), 1, tones);
	}
	if (p.dealt > 0) flash(u, p.hitX, p.hitY, p.power);
	if (!p.incoming) return;
	const targetY = 211 - 14 * p.s;
	const contact = 166 + (p.block ? 17 : 6) * p.s;
	if (u >= -0.4 && (u < 0 || (p.evade && u < 0.32))) {
		const q = (u + 0.4) / 0.4;
		bolt(
			299 + (contact - 299) * q,
			targetY - 5 * sin(q * pi),
			-1,
			plumages[2].tones,
			p.evade ? 1 - E(u, 0.16, 0.32) : 1
		);
	}
	if (p.block && p.brace > 0) {
		group(contact, targetY, 0, p.brace, () => {
			path('M-8 -22Q13 0 -8 22Q4 0 -8 -22', '#baf4ffbf', '#ffffff', 1.4);
			if (u >= 0 && u < 0.26)
				for (let j = -1; j < 2; j++) sparkle(4 + 65 * u, j * 75 * u, 6 * (1 - u / 0.26), 2 * u, '#fff');
		});
	}
	if (p.taken > 0) {
		flash(u, contact, targetY, p.power);
		aftermath(p, u);
	}
}
